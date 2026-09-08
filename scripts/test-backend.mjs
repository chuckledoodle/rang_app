#!/usr/bin/env node
// End-to-end test of the Edge Functions against a running local Supabase.
// Usage: supabase start && node scripts/test-backend.mjs
// No dependencies; uses fetch against the local API.

import { execSync } from "node:child_process";

const status = execSync("supabase status -o env", { encoding: "utf8" });
const env = Object.fromEntries(
  status.split("\n").filter((l) => l.includes("=")).map((l) => {
    const [k, ...rest] = l.split("=");
    return [k.trim(), rest.join("=").trim().replace(/^"|"$/g, "")];
  }),
);
const API = env.API_URL;
const ANON = env.ANON_KEY ?? env.PUBLISHABLE_KEY;
if (!API || !ANON) throw new Error("Could not read API_URL / ANON_KEY from supabase status");

const MESSAGE = "That didn't match. Check the number and code.";
let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "ok" : "FAIL"} - ${name}${ok || !detail ? "" : `\n      ${detail}`}`);
  if (!ok) failures++;
}

async function anonymousUser() {
  const res = await fetch(`${API}/auth/v1/signup`, {
    method: "POST",
    headers: { apikey: ANON, "content-type": "application/json" },
    body: JSON.stringify({ data: {} }),
  });
  const data = await res.json();
  if (!data.access_token) throw new Error(`anonymous sign-in failed: ${JSON.stringify(data)}`);
  return { id: data.user.id, token: data.access_token };
}

async function fn(user, name, body = {}) {
  const res = await fetch(`${API}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${user.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function rest(user, path, init = {}) {
  const res = await fetch(`${API}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${user.token}`,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

const rpc = (user, name, args) => rest(user, `rpc/${name}`, { method: "POST", body: JSON.stringify(args) });

const PHONE = "+1 (555) 555-0199";
const PHONE_E164 = "+15555550199";

// ---------------------------------------------------------------------------

const alice = await anonymousUser();
const bob = await anonymousUser();
const carol = await anonymousUser();

// Unauthenticated calls are rejected
{
  const res = await fetch(`${API}/functions/v1/create-group`, {
    method: "POST",
    headers: { apikey: ANON, "content-type": "application/json" },
    body: JSON.stringify({ name: "x", phone: PHONE }),
  });
  check("create-group without a token is rejected", res.status === 401, `status ${res.status}`);
}

// Alice starts a group
const created = await fn(alice, "create-group", { name: "Grandma Jo", phone: PHONE });
check("create-group succeeds", created.status === 200, JSON.stringify(created.body));
const groupId = created.body.group_id;
const code = created.body.invite_code;
check("invite code is 6 digits", /^[0-9]{6}$/.test(code ?? ""), String(code));

{
  const bad = await fn(alice, "create-group", { name: "Grandma Jo", phone: "555-0199" });
  check("create-group rejects a number without a country code", bad.status === 400, JSON.stringify(bad.body));
}

// Bob joins with the wrong number, then the right one
{
  const wrong = await fn(bob, "join-group", { phone: "+15555550100", code });
  check("join with wrong number fails with the one message", wrong.status === 400 && wrong.body.error === MESSAGE, JSON.stringify(wrong.body));
  const wrongCode = await fn(bob, "join-group", { phone: PHONE, code: "000000" });
  check("join with wrong code fails with the same message", wrongCode.status === 400 && wrongCode.body.error === MESSAGE, JSON.stringify(wrongCode.body));
  const ok = await fn(bob, "join-group", { phone: "+1 555 555 0199", code });
  check("join with the right number and code succeeds", ok.status === 200 && ok.body.group_id === groupId, JSON.stringify(ok.body));
  const again = await fn(bob, "join-group", { phone: PHONE, code });
  check("joining again is a no-op success", again.status === 200 && again.body.group_id === groupId, JSON.stringify(again.body));
}

// What Bob can see
{
  const mine = await rest(bob, "my_groups?select=*");
  const g = mine.body?.[0];
  check("bob sees the group in my_groups", mine.status === 200 && g?.id === groupId, JSON.stringify(mine.body));
  check("bob sees the number to dial", g?.phone_e164 === PHONE_E164, String(g?.phone_e164));
  check("bob is not the creator", g?.is_creator === false, String(g?.is_creator));
  check("no calls yet", g?.last_call_at === null, String(g?.last_call_at));

  const code = await rest(bob, `groups?select=invite_code&id=eq.${groupId}`);
  check("bob cannot read the invite code", code.status >= 400, `status ${code.status}`);
  const calls = await rest(bob, "calls?select=*");
  check("bob cannot read calls", calls.status >= 400, `status ${calls.status}`);
  const bobCode = await rpc(bob, "get_invite_code", { gid: groupId });
  check("bob gets nothing from get_invite_code", Array.isArray(bobCode.body) && bobCode.body.length === 0, JSON.stringify(bobCode.body));

  const members = await rpc(bob, "group_members", { gid: groupId });
  check("member list has two entries", members.body?.length === 2, JSON.stringify(members.body));
}

// Alice's creator-only view
{
  const mine = await rest(alice, "my_groups?select=is_creator");
  check("alice is the creator", mine.body?.[0]?.is_creator === true, JSON.stringify(mine.body));
  const c = await rpc(alice, "get_invite_code", { gid: groupId });
  check("alice reads the invite code", c.body?.[0]?.invite_code === code && c.body?.[0]?.rotated === false, JSON.stringify(c.body));
}

// Names and cadence via plain table updates
{
  const p = await rest(bob, `profiles?id=eq.${bob.id}`, { method: "PATCH", body: JSON.stringify({ display_name: "Bob" }) });
  check("bob sets his name", p.status === 204, `status ${p.status}`);
  const m = await rest(bob, `memberships?group_id=eq.${groupId}`, { method: "PATCH", body: JSON.stringify({ cadence_days: 7 }) });
  check("bob sets his cadence", m.status === 204, `status ${m.status}`);
  const other = await rest(bob, `profiles?id=eq.${alice.id}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ display_name: "Mallory" }) });
  check("bob cannot rename alice", Array.isArray(other.body) && other.body.length === 0, JSON.stringify(other.body));
}

// Recording a call moves last_call_at for everyone, and nothing says who
{
  const r = await rpc(bob, "record_call", { gid: groupId });
  check("bob records a call", r.status === 200, JSON.stringify(r.body));
  const mine = await rest(alice, "my_groups?select=last_call_at");
  check("alice sees last_call_at move", typeof mine.body?.[0]?.last_call_at === "string", JSON.stringify(mine.body));
}

// Creator can update the group; others cannot
{
  const denied = await fn(bob, "update-group", { group_id: groupId, name: "Nope" });
  check("bob cannot update the group", denied.status === 403, JSON.stringify(denied.body));
  const ok = await fn(alice, "update-group", { group_id: groupId, name: "Grandma Josephine", phone: "+15555550198" });
  check("alice updates name and number", ok.status === 200, JSON.stringify(ok.body));
  const mine = await rest(bob, "my_groups?select=name,phone_e164");
  check("bob sees the new name and number", mine.body?.[0]?.name === "Grandma Josephine" && mine.body?.[0]?.phone_e164 === "+15555550198", JSON.stringify(mine.body));
  const oldNumber = await fn(carol, "join-group", { phone: PHONE, code });
  check("old number no longer joins", oldNumber.status === 400, JSON.stringify(oldNumber.body));
}

// Rate limit: 5 attempts per device per hour
{
  const dave = await anonymousUser();
  let last;
  for (let i = 0; i < 5; i++) last = await fn(dave, "join-group", { phone: "+15555550100", code: "111111" });
  const blocked = await fn(dave, "join-group", { phone: "+15555550198", code });
  check("sixth attempt in an hour is refused even with correct details", blocked.status === 400 && blocked.body.error === MESSAGE, JSON.stringify(blocked.body));
}

// Creator removes a member; member leaves
{
  const joined = await fn(carol, "join-group", { phone: "+15555550198", code });
  check("carol joins", joined.status === 200, JSON.stringify(joined.body));
  const denied = await fn(bob, "leave-group", { group_id: groupId, user_id: carol.id });
  check("bob cannot remove carol", denied.status === 403, JSON.stringify(denied.body));
  const removed = await fn(alice, "leave-group", { group_id: groupId, user_id: carol.id });
  check("alice removes carol", removed.status === 200, JSON.stringify(removed.body));
  const carolView = await rest(carol, "my_groups?select=id");
  check("carol no longer sees the group", Array.isArray(carolView.body) && carolView.body.length === 0, JSON.stringify(carolView.body));
}

// Creator deletes their account: role passes to Bob, silently
{
  const del = await fn(alice, "delete-account");
  check("alice deletes her account", del.status === 200, JSON.stringify(del.body));
  // Her JWT stays valid until it expires (JWTs are stateless), but every row
  // is gone and Edge Functions re-check the user with the auth server.
  const gone = await rest(alice, "my_groups?select=id");
  check("alice's token sees nothing", Array.isArray(gone.body) && gone.body.length === 0, JSON.stringify(gone.body));
  const fnGone = await fn(alice, "leave-group", { group_id: groupId });
  check("alice's token is refused by Edge Functions", fnGone.status === 401, `status ${fnGone.status}`);
  const mine = await rest(bob, "my_groups?select=is_creator,creator_notice_pending");
  check("bob is now the creator with a pending notice", mine.body?.[0]?.is_creator === true && mine.body?.[0]?.creator_notice_pending === true, JSON.stringify(mine.body));
  const members = await rpc(bob, "group_members", { gid: groupId });
  check("member list is just bob", members.body?.length === 1 && members.body[0].display_name === "Bob", JSON.stringify(members.body));
}

// Last member leaves: group is gone
{
  const left = await fn(bob, "leave-group", { group_id: groupId });
  check("bob leaves", left.status === 200, JSON.stringify(left.body));
  const rejoin = await fn(carol, "join-group", { phone: "+15555550198", code });
  check("the code no longer works once the group is gone", rejoin.status === 400, JSON.stringify(rejoin.body));
}

// The reminder job: wrong secret refused, right secret runs (dry run, no pushes)
{
  const bad = await fetch(`${API}/functions/v1/send-reminders`, {
    method: "POST",
    headers: { apikey: ANON, "content-type": "application/json", "x-job-secret": "nope" },
    body: "{}",
  });
  check("reminder job refuses a wrong secret", bad.status === 401, `status ${bad.status}`);
  const ok = await fetch(`${API}/functions/v1/send-reminders`, {
    method: "POST",
    headers: { apikey: ANON, "content-type": "application/json", "x-job-secret": "local-dev-job-secret" },
    body: JSON.stringify({ dry_run: true }),
  });
  const result = await ok.json().catch(() => ({}));
  check("reminder job runs with the right secret", ok.status === 200 && typeof result.due === "number", JSON.stringify(result));
}

console.log(failures === 0 ? "\nAll backend checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
