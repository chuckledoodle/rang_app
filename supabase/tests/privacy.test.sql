-- pgTAP tests for the privacy rules in the schema. Run with `supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

-- ---------------------------------------------------------------------------
-- Fixtures: three anonymous users, one group with A (creator) and B.
-- ---------------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, is_anonymous, created_at, updated_at)
values
  ('aaaaaaaa-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', true, now(), now()),
  ('bbbbbbbb-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', true, now(), now()),
  ('cccccccc-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', true, now(), now());

update public.profiles set display_name = 'Alice' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
update public.profiles set display_name = 'bob' where id = 'bbbbbbbb-0000-0000-0000-000000000002';

insert into public.groups (id, name, phone_e164, phone_hash, invite_code, creator_id)
values ('11111111-1111-1111-1111-111111111111', 'Grandma Jo', '+15555550100', 'hash', '123456', 'aaaaaaaa-0000-0000-0000-000000000001');

insert into public.memberships (group_id, user_id, joined_at) values
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', now() - interval '2 days'),
  ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000002', now() - interval '1 day');

create or replace function test_as(uid uuid) returns void language plpgsql as $$
begin
  execute format('set local role authenticated');
  execute format('set local request.jwt.claims = %L', json_build_object('sub', uid, 'role', 'authenticated')::text);
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

select is(
  (select count(*) from public.profiles where id in ('aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002','cccccccc-0000-0000-0000-000000000003')),
  3::bigint, 'a profile is created for every auth user');

select test_as('bbbbbbbb-0000-0000-0000-000000000002');
select is((select count(*) from public.profiles), 1::bigint, 'a user sees only their own profile');
reset role;

-- ---------------------------------------------------------------------------
-- Groups: members see safe columns only
-- ---------------------------------------------------------------------------

select test_as('bbbbbbbb-0000-0000-0000-000000000002');
select is((select count(*) from public.groups), 1::bigint, 'member sees their group');
select is((select name from public.groups limit 1), 'Grandma Jo', 'member can read the name');
select is((select phone_e164 from public.groups limit 1), '+15555550100', 'member can read the number to dial');
select throws_like('select invite_code from public.groups', '%permission denied%', 'member cannot read the invite code');
select throws_like('select creator_id from public.groups', '%permission denied%', 'member cannot read who the creator is');
select throws_like('select phone_hash from public.groups', '%permission denied%', 'member cannot read the phone hash');
select throws_like('update public.groups set name = ''x''', '%permission denied%', 'member cannot update the group directly');
reset role;

select test_as('cccccccc-0000-0000-0000-000000000003');
select is((select count(*) from public.groups), 0::bigint, 'non-member sees no groups');
select is((select count(*) from public.my_groups), 0::bigint, 'non-member sees nothing in my_groups');
select is((select count(*) from public.group_members('11111111-1111-1111-1111-111111111111')), 0::bigint, 'non-member gets an empty member list');
reset role;

-- ---------------------------------------------------------------------------
-- Calls: never readable, only recordable
-- ---------------------------------------------------------------------------

select test_as('bbbbbbbb-0000-0000-0000-000000000002');
select throws_like('select * from public.calls', '%permission denied%', 'calls are not readable');
select throws_like('insert into public.calls (group_id, user_id) values (''11111111-1111-1111-1111-111111111111'', ''bbbbbbbb-0000-0000-0000-000000000002'')', '%permission denied%', 'calls are not directly insertable');
select is((select last_call_at from public.my_groups), null, 'no calls yet');
select isnt((select public.record_call('11111111-1111-1111-1111-111111111111')), null, 'member can record a call');
select isnt((select last_call_at from public.my_groups), null, 'last_call_at moves after a confirmed call');
reset role;

select test_as('cccccccc-0000-0000-0000-000000000003');
select throws_ok('select public.record_call(''11111111-1111-1111-1111-111111111111'')', '42501', 'not a member', 'non-member cannot record a call');
reset role;

-- ---------------------------------------------------------------------------
-- Memberships: own rows only, limited columns
-- ---------------------------------------------------------------------------

select test_as('bbbbbbbb-0000-0000-0000-000000000002');
select is((select count(*) from public.memberships), 1::bigint, 'member sees only their own membership');
select throws_like('update public.memberships set joined_at = now()', '%permission denied%', 'joined_at is not updatable');
select lives_ok('update public.memberships set cadence_days = 7, photo_version = 1', 'member can set own cadence and photo version');
select results_eq(
  'select display_name, photo_version from public.group_members(''11111111-1111-1111-1111-111111111111'')',
  $$values ('Alice', 0), ('bob', 1)$$,
  'member list has names and photo versions, ordered by name');
reset role;

-- ---------------------------------------------------------------------------
-- Photos: members can write their own object only, and read the group's
-- ---------------------------------------------------------------------------

select test_as('bbbbbbbb-0000-0000-0000-000000000002');
select lives_ok(
  $$insert into storage.objects (bucket_id, name, owner) values ('photos', '11111111-1111-1111-1111-111111111111/bbbbbbbb-0000-0000-0000-000000000002.jpg', 'bbbbbbbb-0000-0000-0000-000000000002')$$,
  'member can upload their own photo');
select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner) values ('photos', '11111111-1111-1111-1111-111111111111/aaaaaaaa-0000-0000-0000-000000000001.jpg', 'bbbbbbbb-0000-0000-0000-000000000002')$$,
  '42501', null, 'member cannot write someone else''s photo');
reset role;
select test_as('cccccccc-0000-0000-0000-000000000003');
select is((select count(*) from storage.objects where bucket_id = 'photos'), 0::bigint, 'non-member cannot see the group''s photos');
reset role;

-- ---------------------------------------------------------------------------
-- Creator-only things
-- ---------------------------------------------------------------------------

select test_as('bbbbbbbb-0000-0000-0000-000000000002');
select is((select is_creator from public.my_groups), false, 'non-creator sees is_creator = false');
select is((select count(*) from public.get_invite_code('11111111-1111-1111-1111-111111111111')), 0::bigint, 'non-creator cannot read the invite code');
select throws_ok('select public.regenerate_invite_code(''11111111-1111-1111-1111-111111111111'')', '42501', 'not the creator', 'non-creator cannot regenerate the code');
reset role;

select test_as('aaaaaaaa-0000-0000-0000-000000000001');
select is((select is_creator from public.my_groups), true, 'creator sees is_creator = true');
select results_eq(
  'select invite_code, rotated from public.get_invite_code(''11111111-1111-1111-1111-111111111111'')',
  $$values ('123456', false)$$,
  'creator reads the code, not rotated');
select matches((select public.regenerate_invite_code('11111111-1111-1111-1111-111111111111')), '^[0-9]{6}$', 'creator can regenerate a 6-digit code');
reset role;

-- ---------------------------------------------------------------------------
-- Automatic rotation after 50 failures, and the creator's one-time notice
-- ---------------------------------------------------------------------------

select public.note_failed_join('11111111-1111-1111-1111-111111111111') from generate_series(1, 49);
select is((select code_rotated_at from public.groups where id = '11111111-1111-1111-1111-111111111111'), null, '49 failures: no rotation yet');
select public.note_failed_join('11111111-1111-1111-1111-111111111111');
select isnt((select code_rotated_at from public.groups where id = '11111111-1111-1111-1111-111111111111'), null, '50th failure rotates the code');

select test_as('aaaaaaaa-0000-0000-0000-000000000001');
select is((select rotated from public.get_invite_code('11111111-1111-1111-1111-111111111111')), true, 'creator is told the code rotated');
select public.mark_invite_code_seen('11111111-1111-1111-1111-111111111111');
select is((select rotated from public.get_invite_code('11111111-1111-1111-1111-111111111111')), false, 'notice clears once seen');
reset role;

-- ---------------------------------------------------------------------------
-- Creator handoff and empty-group deletion
-- ---------------------------------------------------------------------------

delete from public.memberships where group_id = '11111111-1111-1111-1111-111111111111' and user_id = 'aaaaaaaa-0000-0000-0000-000000000001';

select test_as('bbbbbbbb-0000-0000-0000-000000000002');
select results_eq(
  'select is_creator, creator_notice_pending from public.my_groups',
  $$values (true, true)$$,
  'creator role passes to the longest-standing member, with a pending notice');
select public.mark_creator_notice_seen('11111111-1111-1111-1111-111111111111');
select is((select creator_notice_pending from public.my_groups), false, 'creator notice clears once seen');
reset role;

delete from public.memberships where group_id = '11111111-1111-1111-1111-111111111111' and user_id = 'bbbbbbbb-0000-0000-0000-000000000002';
select is((select count(*) from public.groups where id = '11111111-1111-1111-1111-111111111111'), 0::bigint, 'group is deleted when the last member leaves');

select * from finish();
rollback;
