-- pgTAP tests for the reminder schedule. Run with `supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Fixture: Ann (New York, reminders at 18:00) joined Grandma Jo's group on
-- 2026-09-01 at 15:00 UTC with a 7-day cadence and one registered device.

insert into auth.users (id, instance_id, aud, role, is_anonymous, created_at, updated_at)
values ('aaaaaaaa-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', true, now(), now());

update public.profiles
  set display_name = 'Ann', timezone = 'America/New_York', reminder_time = '18:00'
  where id = 'aaaaaaaa-0000-0000-0000-000000000001';

insert into public.groups (id, name, phone_e164, phone_hash, invite_code, creator_id)
values ('11111111-1111-1111-1111-111111111111', 'Grandma Jo', '+15555550100', 'hash', '123456', 'aaaaaaaa-0000-0000-0000-000000000001');

insert into public.memberships (group_id, user_id, cadence_days, joined_at)
values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 7, '2026-09-01 15:00:00+00');

insert into public.devices (expo_push_token, user_id)
values ('ExponentPushToken[ann]', 'aaaaaaaa-0000-0000-0000-000000000001');

create or replace function due_count(at_ts timestamptz) returns bigint language sql as $$
  select count(*) from public.due_reminders(at_ts);
$$;

-- Day 7 boundary is 2026-09-08 15:00 UTC = 11:00 New York.
select is(due_count('2026-09-07 22:00:00+00'), 0::bigint, 'not due before the cadence has elapsed');
select is(due_count('2026-09-08 21:00:00+00'), 0::bigint, 'due day, but before 6 pm New York (17:00)');
select is(due_count('2026-09-08 22:00:00+00'), 1::bigint, 'due at the 6 pm New York tick');
select is(due_count('2026-09-08 23:00:00+00'), 1::bigint, 'still due an hour later if nothing was sent');

-- Sent at 22:00 UTC.
select public.mark_reminded('[{"user_id":"aaaaaaaa-0000-0000-0000-000000000001","group_id":"11111111-1111-1111-1111-111111111111"}]'::jsonb, '2026-09-08 22:00:00+00');
select is(due_count('2026-09-08 23:00:00+00'), 0::bigint, 'not sent twice in the same period');
select is(due_count('2026-09-12 22:00:00+00'), 0::bigint, 'nothing in between: no daily nagging');
select is(due_count('2026-09-15 22:00:00+00'), 1::bigint, 'due again at 2N days (day 14)');

-- A confirmed call on day 10 resets the clock; next due is day 17 (2026-09-18).
insert into public.calls (group_id, user_id, called_at)
values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', '2026-09-11 16:00:00+00');
select is(due_count('2026-09-15 22:00:00+00'), 0::bigint, 'a confirmed call resets the clock');
select is(due_count('2026-09-18 22:00:00+00'), 1::bigint, 'due 7 days after the call');

-- A boundary that lands after today's preferred time waits for tomorrow.
update public.memberships set joined_at = '2026-09-01 23:30:00+00', last_reminded_at = null
  where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
delete from public.calls where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
-- Boundary: 2026-09-08 23:30 UTC = 19:30 New York, after 18:00.
select is(due_count('2026-09-09 00:00:00+00'), 0::bigint, 'boundary after today''s time: not tonight');
select is(due_count('2026-09-09 22:00:00+00'), 1::bigint, 'delivered at the next day''s preferred time');

-- Off means off.
update public.memberships set cadence_days = null where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
select is(due_count('2026-09-09 22:00:00+00'), 0::bigint, 'cadence off: never due');

select * from finish();
rollback;
