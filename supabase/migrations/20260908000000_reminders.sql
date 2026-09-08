-- Reminders.
--
-- A reminder is personal: it is due when the days since *my* last confirmed
-- call in a group (or since I joined, if none) reach my cadence for that
-- group, and again at 2N, 3N… until I confirm a call. It is delivered at the
-- first hourly tick at or after my preferred time of day, in my timezone. A
-- period that becomes due after today's preferred time waits for tomorrow's.
-- Nothing here is ever shown to anyone else.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------------------
-- Keep profiles.timezone valid so the due query can never fail on it.
-- ---------------------------------------------------------------------------

create or replace function public.validate_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  begin
    perform now() at time zone new.timezone;
  exception when others then
    new.timezone := 'UTC';
  end;
  return new;
end;
$$;

create trigger profiles_validate_timezone
  before insert or update of timezone on public.profiles
  for each row execute function public.validate_timezone();

-- ---------------------------------------------------------------------------
-- Who is due right now. Service role only; called by the send-reminders job.
-- ---------------------------------------------------------------------------

create or replace function public.due_reminders(now_ts timestamptz default now())
returns table (
  user_id uuid,
  group_id uuid,
  group_name text,
  expo_push_token text
)
language sql
stable
security definer
set search_path = ''
as $$
  with anchors as (
    select m.group_id,
           m.user_id,
           m.cadence_days,
           m.last_reminded_at,
           greatest(
             m.joined_at,
             coalesce(
               (select max(c.called_at) from public.calls c
                 where c.group_id = m.group_id and c.user_id = m.user_id),
               m.joined_at
             )
           ) as anchor
    from public.memberships m
    where m.cadence_days is not null
  ),
  periods as (
    select a.*,
           p.reminder_time,
           p.timezone,
           floor(extract(epoch from (now_ts - a.anchor)) / 86400 / a.cadence_days)::integer as k
    from anchors a
    join public.profiles p on p.id = a.user_id
  ),
  targets as (
    select pr.*,
           pr.anchor + (pr.k * pr.cadence_days) * interval '1 day' as boundary,
           ((now_ts at time zone pr.timezone)::date + pr.reminder_time) at time zone pr.timezone as today_target
    from periods pr
    where pr.k >= 1
  )
  select t.user_id, t.group_id, g.name, d.expo_push_token
  from targets t
  join public.groups g on g.id = t.group_id
  join public.devices d on d.user_id = t.user_id
  where now_ts >= t.today_target
    and t.boundary <= t.today_target
    and (t.last_reminded_at is null or t.last_reminded_at < t.boundary)
  order by t.user_id, t.group_id;
$$;

create or replace function public.mark_reminded(pairs jsonb, at_ts timestamptz default now())
returns void
language sql
security definer
set search_path = ''
as $$
  update public.memberships m
    set last_reminded_at = at_ts
  from jsonb_to_recordset(pairs) as p(user_id uuid, group_id uuid)
  where m.user_id = p.user_id and m.group_id = p.group_id;
$$;

-- Housekeeping run by the same job.
create or replace function public.prune_join_attempts()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.join_attempts where created_at < now() - interval '7 days';
$$;

revoke execute on function public.due_reminders(timestamptz) from public, anon, authenticated;
revoke execute on function public.mark_reminded(jsonb, timestamptz) from public, anon, authenticated;
revoke execute on function public.prune_join_attempts() from public, anon, authenticated;
grant execute on function public.due_reminders(timestamptz) to service_role;
grant execute on function public.mark_reminded(jsonb, timestamptz) to service_role;
grant execute on function public.prune_join_attempts() to service_role;

-- ---------------------------------------------------------------------------
-- Hourly job. The function URL and the shared secret live in Vault so this
-- migration is the same everywhere:
--   select vault.create_secret('https://<ref>.supabase.co/functions/v1/send-reminders', 'reminder_job_url');
--   select vault.create_secret('<long random string>', 'reminder_job_secret');
-- (supabase/seed.sql does this for the local stack.)
-- ---------------------------------------------------------------------------

select cron.schedule(
  'rang-send-reminders',
  '0 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_job_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-job-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_job_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
