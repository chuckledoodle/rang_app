#!/usr/bin/env node
// End-to-end test of the PocketBase backend against a running local server.
// Usage: pocketbase/serve.sh &  then  node scripts/test-backend.mjs
// No dependencies; uses fetch against the REST API and Rang's routes.

const PB = process.env.PB_URL ?? "http://127.0.0.1:8090";
const JOB_SECRET = process.env.RANG_JOB_SECRET ?? "local-dev-job-secret";
const MESSAGE = "That didn't match. Check the number and code.";

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "ok" : "FAIL"} - ${name}${ok || !detail ? "" : `\n      ${detail}`}`);
  if (!ok) failures++;
}

const rand = () => Math.random().toString(36).slice(2, 12);

/** First launch: a user with a synthetic email and a random password. */
async function anonymousUser() {
  const email = `${rand()}${rand()}@anon.rang.invalid`;
  const password = `${rand()}${rand()}${rand()}`;
  const created = await fetch(`${PB}/api/collections/users/records`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, passwordConfirm: password }),
  });
  if (!created.ok) throw new Error(`create user failed: ${await created.text()}`);
  const auth = await fetch(`${PB}/api/collections/users/auth-with-password`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identity: email, password }),
  });
  const data = await auth.json();
  if (!data.token) throw new Error(`auth failed: ${JSON.stringify(data)}`);
  return { id: data.record.id, token: data.token, email, password };
}

async function call(user, method, path, body) {
  const res = await fetch(`${PB}${path}`, {
    method,
    headers: {
      ...(user ? { Authorization: user.token } : {}),
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

const PHONE = "+1 (555) 555-0199";
const PHONE_E164 = "+15555550199";

const alice = await anonymousUser();
const bob = await anonymousUser();
const carol = await anonymousUser();

{
  const res = await call(null, "POST", "/api/rang/groups", { name: "x", phone: PHONE });
  check("create group without a token is rejected", res.status === 401, `status ${res.status}`);
  const me = await call(alice, "GET", "/api/rang/me");
  check("me works for a fresh user", me.status === 200 && me.body.user.reminder_time === "18:00", JSON.stringify(me.body));
  check("fresh user is not apple linked", me.body?.user?.apple_linked === false);
}

const created = await call(alice, "POST", "/api/rang/groups", { name: "Grandma Jo", phone: PHONE });
check("create group succeeds", created.status === 200, JSON.stringify(created.body));
const groupId = created.body?.group_id;
const code = created.body?.invite_code;
check("invite code is 6 digits", /^[0-9]{6}$/.test(code ?? ""), String(code));
{
  const bad = await call(alice, "POST", "/api/rang/groups", { name: "Grandma Jo", phone: "555-0199" });
  check("create group rejects a number without a country code", bad.status === 400, JSON.stringify(bad.body));
}

// Hidden fields never leak through the records API
{
  const g = await call(alice, "GET", `/api/collections/groups/records/${groupId}`);
  check("member can read the group through the records API", g.status === 200 && g.body.name === "Grandma Jo", JSON.stringify(g.body));
  check("invite code, creator and phone hash are absent", !("invite_code" in (g.body ?? {})) && !("creator" in (g.body ?? {})) && !("phone_hash" in (g.body ?? {})), JSON.stringify(g.body));
  const asBob = await call(bob, "GET", `/api/collections/groups/records/${groupId}`);
  check("non-member cannot read the group", asBob.status === 404 || asBob.status === 403, `status ${asBob.status}`);
  const calls = await call(alice, "GET", "/api/collections/calls/records");
  check("calls are not readable", calls.status === 403 || calls.status === 400, `status ${calls.status}`);
  const direct = await call(alice, "PATCH", `/api/collections/groups/records/${groupId}`, { name: "Nope" });
  check("groups cannot be updated directly", direct.status >= 400, `status ${direct.status}`);
}

// Bob joins
{
  const wrong = await call(bob, "POST", "/api/rang/join", { phone: "+15555550100", code });
  check("join with wrong number fails with the one message", wrong.status === 400 && wrong.body.message === MESSAGE, JSON.stringify(wrong.body));
  const wrongCode = await call(bob, "POST", "/api/rang/join", { phone: PHONE, code: "000000" });
  check("join with wrong code fails with the same message", wrongCode.status === 400 && wrongCode.body.message === MESSAGE, JSON.stringify(wrongCode.body));
  const ok = await call(bob, "POST", "/api/rang/join", { phone: "+1 555 555 0199", code });
  check("join with the right number and code succeeds", ok.status === 200 && ok.body.group_id === groupId, JSON.stringify(ok.body));
  const again = await call(bob, "POST", "/api/rang/join", { phone: PHONE, code });
  check("joining again says so", again.status === 409 && again.body.message === "You're already in that group.", JSON.stringify(again.body));
}

// What Bob sees
{
  const me = await call(bob, "GET", "/api/rang/me");
  const g = me.body?.groups?.[0];
  check("bob sees the group in me", g?.id === groupId, JSON.stringify(me.body));
  check("bob sees the number to dial", g?.phone_e164 === PHONE_E164, String(g?.phone_e164));
  check("bob is not the creator", g?.is_creator === false);
  check("no calls yet", g?.last_call_at === null);
  check("setup not complete until the app says so", g?.setup_complete === false);
  check("member list has two entries", g?.members?.length === 2, JSON.stringify(g?.members));
  const inv = await call(bob, "GET", `/api/rang/groups/${groupId}/invite`);
  check("bob cannot read the invite code", inv.status === 403, `status ${inv.status}`);
  const mems = await call(bob, "GET", "/api/collections/memberships/records");
  check("bob lists only his own membership", mems.status === 200 && mems.body.items.length === 1 && mems.body.items[0].user === bob.id, JSON.stringify(mems.body?.items));
  check("reminder state is hidden from him", !("last_reminded_at" in (mems.body?.items?.[0] ?? {})));
}

// Alice's creator-only view
{
  const me = await call(alice, "GET", "/api/rang/me");
  check("alice is the creator", me.body?.groups?.[0]?.is_creator === true);
  const inv = await call(alice, "GET", `/api/rang/groups/${groupId}/invite`);
  check("alice reads the invite code", inv.body?.invite_code === code && inv.body?.rotated === false, JSON.stringify(inv.body));
}

// Names and cadence via the records API
{
  const p = await call(bob, "PATCH", `/api/collections/users/records/${bob.id}`, { name: "Bob" });
  check("bob sets his name", p.status === 200, JSON.stringify(p.body));
  const mems = await call(bob, "GET", "/api/collections/memberships/records");
  const mid = mems.body.items[0].id;
  const m = await call(bob, "PATCH", `/api/collections/memberships/records/${mid}`, { cadence_days: 7, setup_complete: true });
  check("bob sets his cadence and marks setup complete", m.status === 200 && m.body.cadence_days === 7 && m.body.setup_complete === true, JSON.stringify(m.body));
  const sneaky = await call(bob, "PATCH", `/api/collections/memberships/records/${mid}`, { creator_notice_pending: true });
  check("bob cannot set other membership fields", sneaky.status >= 400, `status ${sneaky.status}`);
  const other = await call(bob, "PATCH", `/api/collections/users/records/${alice.id}`, { name: "Mallory" });
  check("bob cannot rename alice", other.status >= 400, `status ${other.status}`);
  const me = await call(alice, "GET", "/api/rang/me");
  check("alice sees bob's name in the member list", me.body?.groups?.[0]?.members?.some((x) => x.name === "Bob"), JSON.stringify(me.body?.groups?.[0]?.members));
}

// Recording a call moves last_call_at for everyone, and nothing says who
{
  const r = await call(bob, "POST", "/api/rang/calls", { group_id: groupId });
  check("bob records a call", r.status === 200 && typeof r.body.called_at === "string", JSON.stringify(r.body));
  const again = await call(bob, "POST", "/api/rang/calls", { group_id: groupId });
  check("a second tap right after counts as the same call", again.status === 200 && again.body.duplicate === true && again.body.called_at === r.body.called_at, JSON.stringify(again.body));
  const me = await call(alice, "GET", "/api/rang/me");
  check("alice sees last_call_at move", typeof me.body?.groups?.[0]?.last_call_at === "string", JSON.stringify(me.body?.groups?.[0]));
  const asCarol = await call(carol, "POST", "/api/rang/calls", { group_id: groupId });
  check("non-member cannot record a call", asCarol.status === 403, `status ${asCarol.status}`);
}

// Creator can update the group; others cannot
{
  const denied = await call(bob, "PATCH", `/api/rang/groups/${groupId}`, { name: "Nope" });
  check("bob cannot update the group", denied.status === 403, JSON.stringify(denied.body));
  const ok = await call(alice, "PATCH", `/api/rang/groups/${groupId}`, { name: "Grandma Josephine", phone: "+15555550198" });
  check("alice updates name and number", ok.status === 200, JSON.stringify(ok.body));
  const me = await call(bob, "GET", "/api/rang/me");
  check("bob sees the new name and number", me.body?.groups?.[0]?.name === "Grandma Josephine" && me.body?.groups?.[0]?.phone_e164 === "+15555550198", JSON.stringify(me.body?.groups?.[0]));
  const oldNumber = await call(carol, "POST", "/api/rang/join", { phone: PHONE, code });
  check("old number no longer joins", oldNumber.status === 400, JSON.stringify(oldNumber.body));
}

// Rate limit: 5 attempts per device per hour
{
  const dave = await anonymousUser();
  for (let i = 0; i < 5; i++) await call(dave, "POST", "/api/rang/join", { phone: "+15555550100", code: "111111" });
  const blocked = await call(dave, "POST", "/api/rang/join", { phone: "+15555550198", code });
  check("sixth attempt in an hour is refused even with correct details", blocked.status === 400 && blocked.body.message === MESSAGE, JSON.stringify(blocked.body));
}

// Invite code regeneration
{
  const denied = await call(bob, "POST", `/api/rang/groups/${groupId}/invite/regenerate`);
  check("bob cannot regenerate the code", denied.status === 403);
  const r = await call(alice, "POST", `/api/rang/groups/${groupId}/invite/regenerate`);
  check("alice regenerates a 6-digit code", /^[0-9]{6}$/.test(r.body?.invite_code ?? "") && r.body.invite_code !== code, JSON.stringify(r.body));
}
const code2 = (await call(alice, "GET", `/api/rang/groups/${groupId}/invite`)).body.invite_code;

// Creator removes a member; non-creator cannot
{
  const joined = await call(carol, "POST", "/api/rang/join", { phone: "+15555550198", code: code2 });
  check("carol joins with the new code", joined.status === 200, JSON.stringify(joined.body));
  const denied = await call(bob, "POST", "/api/rang/leave", { group_id: groupId, user_id: carol.id });
  check("bob cannot remove carol", denied.status === 403, JSON.stringify(denied.body));
  const removed = await call(alice, "POST", "/api/rang/leave", { group_id: groupId, user_id: carol.id });
  check("alice removes carol", removed.status === 200, JSON.stringify(removed.body));
  const carolView = await call(carol, "GET", "/api/rang/me");
  check("carol no longer sees the group", carolView.body?.groups?.length === 0, JSON.stringify(carolView.body?.groups));
}

// Creator deletes their account: role passes to Bob, silently
{
  const del = await call(alice, "DELETE", "/api/rang/account");
  check("alice deletes her account", del.status === 200, JSON.stringify(del.body));
  const gone = await call(alice, "GET", "/api/rang/me");
  check("alice's token is refused afterwards", gone.status === 401 || gone.status === 403 || gone.status === 404, `status ${gone.status}`);
  const me = await call(bob, "GET", "/api/rang/me");
  const g = me.body?.groups?.[0];
  check("bob is now the creator with a pending notice", g?.is_creator === true && g?.creator_notice_pending === true, JSON.stringify(g));
  check("member list is just bob", g?.members?.length === 1 && g.members[0].name === "Bob", JSON.stringify(g?.members));
  const seen = await call(bob, "POST", `/api/rang/groups/${groupId}/creator-notice-seen`);
  const after = await call(bob, "GET", "/api/rang/me");
  check("creator notice clears once seen", seen.status === 200 && after.body?.groups?.[0]?.creator_notice_pending === false);
}

// Reminder job
{
  const bad = await fetch(`${PB}/api/rang/reminders/run`, { method: "POST", headers: { "x-job-secret": "nope", "content-type": "application/json" }, body: "{}" });
  check("reminder job refuses a wrong secret", bad.status === 401, `status ${bad.status}`);
  const ok = await fetch(`${PB}/api/rang/reminders/run`, { method: "POST", headers: { "x-job-secret": JOB_SECRET, "content-type": "application/json" }, body: JSON.stringify({ dry_run: true }) });
  const result = await ok.json().catch(() => ({}));
  check("reminder job runs with the right secret", ok.status === 200 && typeof result.due === "number", JSON.stringify(result));
}

// Last member leaves: group is gone
{
  const left = await call(bob, "POST", "/api/rang/leave", { group_id: groupId });
  check("bob leaves", left.status === 200, JSON.stringify(left.body));
  const rejoin = await call(carol, "POST", "/api/rang/join", { phone: "+15555550198", code: code2 });
  check("the code no longer works once the group is gone", rejoin.status === 400, JSON.stringify(rejoin.body));
}

console.log(failures === 0 ? "\nAll backend checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
