-- Rang: core schema.
--
-- Privacy rules this file enforces, in order of importance:
--   1. Nobody can read who made a call. `calls` has no grants at all; the only
--      thing members can read is `groups.last_call_at`.
--   2. Nobody can tell who the creator is. `groups.creator_id` is never
--      granted; a member learns only whether *they* are the creator.
--   3. Nobody can see another member's cadence, join date, or reminder state.
--      `memberships` is readable only for one's own rows; the member list
--      comes from `group_members()` which returns names and photo versions.
--   4. Invite codes and phone hashes are never readable through the API.
--      The creator gets the code through `get_invite_code()`.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  -- Account-wide preferred reminder time, in the user's local time.
  reminder_time time not null default '18:00',
  timezone text not null default 'UTC',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  -- The loved one's number, E.164. Members need it to place the call.
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  -- HMAC of phone_e164 with a server-side secret; used only to match joins.
  phone_hash text not null,
  invite_code text not null unique check (invite_code ~ '^[0-9]{6}$'),
  creator_id uuid references auth.users (id) on delete set null,
  -- Group-wide "Last call" timestamp. The only call information members see.
  last_call_at timestamptz,
  failed_joins_since_rotation integer not null default 0,
  -- Set when the code was rotated automatically after too many failures.
  code_rotated_at timestamptz,
  code_rotation_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create index groups_phone_hash_idx on public.groups (phone_hash);

create table public.memberships (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Reminder cadence in days. null means off.
  cadence_days integer check (cadence_days is null or cadence_days between 1 and 365),
  -- 0 means no photo. Incremented by the client after each upload.
  photo_version integer not null default 0 check (photo_version >= 0),
  joined_at timestamptz not null default now(),
  last_reminded_at timestamptz,
  -- True until the new creator has been told, once, that the role passed to them.
  creator_notice_pending boolean not null default false,
  primary key (group_id, user_id)
);

create index memberships_user_id_idx on public.memberships (user_id);

-- Who called, and when. Never readable by clients.
create table public.calls (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  called_at timestamptz not null default now()
);

create index calls_group_user_idx on public.calls (group_id, user_id, called_at desc);

create table public.devices (
  expo_push_token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  updated_at timestamptz not null default now()
);

create index devices_user_id_idx on public.devices (user_id);

-- Every join attempt, for rate limiting. Never readable by clients.
create table public.join_attempts (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  ip text,
  group_id uuid references public.groups (id) on delete cascade,
  succeeded boolean not null,
  created_at timestamptz not null default now()
);

create index join_attempts_user_idx on public.join_attempts (user_id, created_at desc);
create index join_attempts_group_idx on public.join_attempts (group_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Storage bucket for member photos. Object path: <group_id>/<user_id>.jpg
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------

create or replace function public.is_member(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships
    where group_id = gid and user_id = auth.uid()
  );
$$;

create or replace function public.is_group_creator(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.groups
    where id = gid and creator_id = auth.uid()
  );
$$;

-- Group id from a photo object path, or null if the path is not shaped right.
create or replace function public.photo_group_id(object_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when (storage.foldername(object_name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then ((storage.foldername(object_name))[1])::uuid
  end;
$$;

-- Random 6-digit code, unique across groups. Uses pgcrypto's CSPRNG.
create or replace function public.generate_invite_code()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  candidate text;
begin
  loop
    candidate := lpad(
      ((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text,
      6, '0'
    );
    exit when not exists (select 1 from public.groups where invite_code = candidate);
  end loop;
  return candidate;
end;
$$;


-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger devices_set_updated_at
  before update on public.devices
  for each row execute function public.set_updated_at();

-- When a membership goes away: delete the group if it is now empty, otherwise
-- pass the creator role to the longest-standing remaining member if the
-- creator is the one who left.
create or replace function public.handle_membership_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.groups%rowtype;
  successor uuid;
begin
  select * into g from public.groups where id = old.group_id;
  if not found then
    return old; -- group itself is being deleted; cascade in progress
  end if;

  if not exists (select 1 from public.memberships where group_id = old.group_id) then
    delete from public.groups where id = old.group_id;
    return old;
  end if;

  if g.creator_id is null or g.creator_id = old.user_id then
    select user_id into successor
    from public.memberships
    where group_id = old.group_id
    order by joined_at asc, user_id asc
    limit 1;

    update public.groups set creator_id = successor where id = old.group_id;
    update public.memberships
      set creator_notice_pending = true
      where group_id = old.group_id and user_id = successor;
  end if;

  return old;
end;
$$;

create trigger on_membership_deleted
  after delete on public.memberships
  for each row execute function public.handle_membership_deleted();

-- ---------------------------------------------------------------------------
-- RPCs callable by members
-- ---------------------------------------------------------------------------

-- Record a confirmed conversation. The only thing that moves "Last call".
create or replace function public.record_call(gid uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  ts timestamptz := now();
begin
  if not public.is_member(gid) then
    raise exception 'not a member' using errcode = '42501';
  end if;
  insert into public.calls (group_id, user_id, called_at) values (gid, auth.uid(), ts);
  update public.groups set last_call_at = greatest(coalesce(last_call_at, ts), ts) where id = gid;
  return ts;
end;
$$;

-- Names and photo versions of everyone in a group, for the member list and
-- the slideshow. Ordered by name so the order implies nothing.
create or replace function public.group_members(gid uuid)
returns table (user_id uuid, display_name text, photo_version integer)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, p.display_name, m.photo_version
  from public.memberships m
  join public.profiles p on p.id = m.user_id
  where m.group_id = gid and public.is_member(gid)
  order by lower(p.display_name), m.user_id;
$$;

-- Creator only. Returns the code and whether it was auto-rotated since the
-- creator last saw it.
create or replace function public.get_invite_code(gid uuid)
returns table (invite_code text, rotated boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select g.invite_code,
         g.code_rotated_at is not null
           and (g.code_rotation_seen_at is null or g.code_rotation_seen_at < g.code_rotated_at)
  from public.groups g
  where g.id = gid and public.is_group_creator(gid);
$$;

create or replace function public.mark_invite_code_seen(gid uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.groups set code_rotation_seen_at = now()
  where id = gid and public.is_group_creator(gid);
$$;

-- Creator only. Manual regeneration; no notice is queued.
create or replace function public.regenerate_invite_code(gid uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  code text;
begin
  if not public.is_group_creator(gid) then
    raise exception 'not the creator' using errcode = '42501';
  end if;
  code := public.generate_invite_code();
  update public.groups
    set invite_code = code,
        failed_joins_since_rotation = 0,
        code_rotated_at = null,
        code_rotation_seen_at = null
    where id = gid;
  return code;
end;
$$;

create or replace function public.mark_creator_notice_seen(gid uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.memberships set creator_notice_pending = false
  where group_id = gid and user_id = auth.uid();
$$;

-- Service role only. Counts a failed join against a group and silently
-- rotates the code once failures since the last rotation reach the limit.
create or replace function public.note_failed_join(gid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  failures integer;
begin
  update public.groups
    set failed_joins_since_rotation = failed_joins_since_rotation + 1
    where id = gid
    returning failed_joins_since_rotation into failures;

  if failures >= 50 then
    update public.groups
      set invite_code = public.generate_invite_code(),
          failed_joins_since_rotation = 0,
          code_rotated_at = now()
      where id = gid;
  end if;
end;
$$;


-- ---------------------------------------------------------------------------
-- View: everything the client needs about the groups the caller belongs to
-- ---------------------------------------------------------------------------

create view public.my_groups
with (security_invoker = true)
as
  select g.id,
         g.name,
         g.phone_e164,
         g.last_call_at,
         m.cadence_days,
         m.photo_version,
         m.creator_notice_pending,
         public.is_group_creator(g.id) as is_creator
  from public.groups g
  join public.memberships m on m.group_id = g.id and m.user_id = auth.uid();

-- ---------------------------------------------------------------------------
-- Grants and row-level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.memberships enable row level security;
alter table public.calls enable row level security;
alter table public.devices enable row level security;
alter table public.join_attempts enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

-- Edge Functions use the service role for every write.
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- RPCs members may call. Each one checks auth.uid() itself.
grant execute on function
  public.is_member(uuid),
  public.is_group_creator(uuid),
  public.photo_group_id(text),
  public.record_call(uuid),
  public.group_members(uuid),
  public.get_invite_code(uuid),
  public.mark_invite_code_seen(uuid),
  public.regenerate_invite_code(uuid),
  public.mark_creator_notice_seen(uuid)
  to authenticated;

-- profiles: own row only
grant select on public.profiles to authenticated;
grant update (display_name, reminder_time, timezone) on public.profiles to authenticated;

create policy profiles_select_own on public.profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- groups: members read the safe columns. No writes; those go through Edge Functions.
-- Column-level, so clients must name columns (or use my_groups); select * is denied.
grant select (id, name, phone_e164, last_call_at, created_at) on public.groups to authenticated;

create policy groups_select_member on public.groups
  for select to authenticated using (public.is_member(id));

-- memberships: own rows only. Deletes go through Edge Functions (photo cleanup).
grant select on public.memberships to authenticated;
grant update (cadence_days, photo_version) on public.memberships to authenticated;

create policy memberships_select_own on public.memberships
  for select to authenticated using (user_id = auth.uid());
create policy memberships_update_own on public.memberships
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- devices: own rows
grant select, insert, update, delete on public.devices to authenticated;

create policy devices_select_own on public.devices
  for select to authenticated using (user_id = auth.uid());
create policy devices_insert_own on public.devices
  for insert to authenticated with check (user_id = auth.uid());
create policy devices_update_own on public.devices
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy devices_delete_own on public.devices
  for delete to authenticated using (user_id = auth.uid());

-- calls and join_attempts: no grants, no policies. Service role only.

grant select on public.my_groups to authenticated;

-- ---------------------------------------------------------------------------
-- Storage policies for the photos bucket
-- ---------------------------------------------------------------------------

create policy photos_select_member on storage.objects
  for select to authenticated
  using (
    bucket_id = 'photos'
    and public.is_member(public.photo_group_id(name))
  );

create policy photos_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'photos'
    and public.is_member(public.photo_group_id(name))
    and storage.filename(name) = auth.uid()::text || '.jpg'
  );

create policy photos_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id = 'photos'
    and public.is_member(public.photo_group_id(name))
    and storage.filename(name) = auth.uid()::text || '.jpg'
  );

create policy photos_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'photos'
    and public.is_member(public.photo_group_id(name))
    and storage.filename(name) = auth.uid()::text || '.jpg'
  );
