/// <reference path="../pb_data/types.d.ts" />
//
// Rang's API. Every route that touches groups, memberships, calls or invite
// codes lives here so the client never writes those collections directly.
// Each handler runs in its own VM, so helpers are required inside.
//
// Environment:
//   RANG_PHONE_HASH_SECRET   keyed hash for join matching (required)
//   RANG_JOB_SECRET          shared secret for POST /api/rang/reminders/run

// ---------------------------------------------------------------------------
// Helpers loaded inside each handler via require(`${__hooks}/rang_server.js`)
// ---------------------------------------------------------------------------

// GET /api/rang/me — everything the app needs on launch and refresh.
routerAdd(
  "GET",
  "/api/rang/me",
  (e) => {
    const s = require(`${__hooks}/rang_server.js`);
    return e.json(200, s.me(e.auth));
  },
  $apis.requireAuth("users"),
);

// POST /api/rang/groups { name, phone } → { group_id, invite_code }
routerAdd(
  "POST",
  "/api/rang/groups",
  (e) => {
    const s = require(`${__hooks}/rang_server.js`);
    const lib = require(`${__hooks}/rang_lib.js`);
    const body = e.requestInfo().body;
    const name = s.requireString(body.name, "a name", 60);
    const phone = lib.normalizePhone(body.phone);
    if (!phone) throw new BadRequestError("Enter a phone number with its country code");

    let result = null;
    $app.runInTransaction((tx) => {
      const groups = tx.findCollectionByNameOrId("groups");
      const group = new Record(groups);
      group.set("name", name);
      group.set("phone_e164", phone);
      group.set("phone_hash", s.hashPhone(phone));
      group.set("invite_code", s.generateInviteCode(tx));
      group.set("creator", e.auth.id);
      group.set("failed_joins", 0);
      tx.save(group);

      const memberships = tx.findCollectionByNameOrId("memberships");
      const m = new Record(memberships);
      m.set("group", group.id);
      m.set("user", e.auth.id);
      tx.save(m);

      result = { group_id: group.id, invite_code: group.getString("invite_code") };
    });
    return e.json(200, result);
  },
  $apis.requireAuth("users"),
);

// POST /api/rang/join { phone, code } → { group_id }
// Every failure returns the same message and status.
routerAdd(
  "POST",
  "/api/rang/join",
  (e) => {
    const s = require(`${__hooks}/rang_server.js`);
    const lib = require(`${__hooks}/rang_lib.js`);
    const body = e.requestInfo().body;
    const userId = e.auth.id;
    const ip = e.realIP();

    const fail = (groupId) => {
      s.recordJoinAttempt(userId, ip, groupId, false);
      if (groupId) s.noteFailedJoin(groupId);
      throw new BadRequestError(lib.JOIN_MESSAGE);
    };

    if (s.countJoinAttempts(userId, 60 * 60 * 1000) >= 5) throw new BadRequestError(lib.JOIN_MESSAGE);

    const code = lib.normalizeCode(body.code);
    if (!code) fail(null);
    const phone = lib.normalizePhone(body.phone);
    if (!phone) fail(null);

    let group = null;
    try {
      group = $app.findFirstRecordByFilter("groups", "invite_code = {:code}", { code });
    } catch (_) {
      fail(null);
    }
    if (s.countGroupFailures(group.id, 24 * 60 * 60 * 1000) >= 20) fail(group.id);
    if (s.hashPhone(phone) !== group.getString("phone_hash")) fail(group.id);

    if (s.findMembership(group.id, userId)) {
      throw new ApiError(409, "You're already in that group.", null);
    }
    const m = new Record($app.findCollectionByNameOrId("memberships"));
    m.set("group", group.id);
    m.set("user", userId);
    $app.save(m);
    s.recordJoinAttempt(userId, ip, group.id, true);
    return e.json(200, { group_id: group.id });
  },
  $apis.requireAuth("users"),
);

// POST /api/rang/leave { group_id, user_id? } — leave, or creator removes someone.
routerAdd(
  "POST",
  "/api/rang/leave",
  (e) => {
    const s = require(`${__hooks}/rang_server.js`);
    const body = e.requestInfo().body;
    const groupId = s.requireId(body.group_id, "group");
    let target = e.auth.id;
    if (typeof body.user_id === "string" && body.user_id !== e.auth.id) {
      target = s.requireId(body.user_id, "member");
      if (!s.isCreator(groupId, e.auth.id)) throw new ForbiddenError("Not allowed");
    }
    const m = s.findMembership(groupId, target);
    if (m) $app.delete(m); // photos cascade; the delete hook handles handoff
    return e.json(200, { ok: true });
  },
  $apis.requireAuth("users"),
);

// PATCH /api/rang/groups/{id} { name?, phone? } — creator only.
routerAdd(
  "PATCH",
  "/api/rang/groups/{id}",
  (e) => {
    const s = require(`${__hooks}/rang_server.js`);
    const lib = require(`${__hooks}/rang_lib.js`);
    const groupId = e.request.pathValue("id");
    if (!s.isCreator(groupId, e.auth.id)) throw new ForbiddenError("Not allowed");
    const body = e.requestInfo().body;
    const group = $app.findRecordById("groups", groupId);
    let changed = false;
    if (body.name !== undefined) {
      group.set("name", s.requireString(body.name, "a name", 60));
      changed = true;
    }
    if (body.phone !== undefined) {
      const phone = lib.normalizePhone(body.phone);
      if (!phone) throw new BadRequestError("Enter a phone number with its country code");
      group.set("phone_e164", phone);
      group.set("phone_hash", s.hashPhone(phone));
      changed = true;
    }
    if (!changed) throw new BadRequestError("Nothing to change");
    $app.save(group);
    return e.json(200, { ok: true });
  },
  $apis.requireAuth("users"),
);

// DELETE /api/rang/account — the user, their photos, memberships, calls, devices.
routerAdd(
  "DELETE",
  "/api/rang/account",
  (e) => {
    const s = require(`${__hooks}/rang_server.js`);
    // Leave each group first so the delete hook hands off the creator role.
    for (const m of s.membershipsOf(e.auth.id)) $app.delete(m);
    $app.delete($app.findRecordById("users", e.auth.id));
    return e.json(200, { ok: true });
  },
  $apis.requireAuth("users"),
);

// POST /api/rang/calls { group_id } → { called_at } — a confirmed conversation.
routerAdd(
  "POST",
  "/api/rang/calls",
  (e) => {
    const s = require(`${__hooks}/rang_server.js`);
    const lib = require(`${__hooks}/rang_lib.js`);
    const body = e.requestInfo().body;
    const groupId = s.requireId(body.group_id, "group");
    if (!s.findMembership(groupId, e.auth.id)) throw new ForbiddenError("Not a member");
    // Tapping twice, or answering both the app and the notification, is one call.
    const recent = s.lastCallOf(groupId, e.auth.id);
    if (recent && Date.now() - recent < 5 * 60 * 1000) {
      return e.json(200, { called_at: lib.pbDate(recent), duplicate: true });
    }
    const now = lib.pbDate(Date.now());
    $app.runInTransaction((tx) => {
      const call = new Record(tx.findCollectionByNameOrId("calls"));
      call.set("group", groupId);
      call.set("user", e.auth.id);
      call.set("called_at", now);
      tx.save(call);
      const group = tx.findRecordById("groups", groupId);
      const last = group.getString("last_call_at");
      if (!last || new Date(last).getTime() < new Date(now).getTime()) {
        group.set("last_call_at", now);
        tx.save(group);
      }
    });
    return e.json(200, { called_at: now });
  },
  $apis.requireAuth("users"),
);

// GET /api/rang/groups/{id}/invite → { invite_code, rotated } — creator only.
routerAdd(
  "GET",
  "/api/rang/groups/{id}/invite",
  (e) => {
    const s = require(`${__hooks}/rang_server.js`);
    const groupId = e.request.pathValue("id");
    if (!s.isCreator(groupId, e.auth.id)) throw new ForbiddenError("Not allowed");
    const g = $app.findRecordById("groups", groupId);
    const rotatedAt = g.getString("code_rotated_at");
    const seenAt = g.getString("code_rotation_seen_at");
    const rotated = !!rotatedAt && (!seenAt || new Date(seenAt) < new Date(rotatedAt));
    return e.json(200, { invite_code: g.getString("invite_code"), rotated });
  },
  $apis.requireAuth("users"),
);

routerAdd(
  "POST",
  "/api/rang/groups/{id}/invite/seen",
  (e) => {
    const s = require(`${__hooks}/rang_server.js`);
    const groupId = e.request.pathValue("id");
    if (!s.isCreator(groupId, e.auth.id)) throw new ForbiddenError("Not allowed");
    const g = $app.findRecordById("groups", groupId);
    g.set("code_rotation_seen_at", require(`${__hooks}/rang_lib.js`).pbDate(Date.now()));
    $app.save(g);
    return e.json(200, { ok: true });
  },
  $apis.requireAuth("users"),
);

// Manual regeneration; no notice is queued.
routerAdd(
  "POST",
  "/api/rang/groups/{id}/invite/regenerate",
  (e) => {
    const s = require(`${__hooks}/rang_server.js`);
    const groupId = e.request.pathValue("id");
    if (!s.isCreator(groupId, e.auth.id)) throw new ForbiddenError("Not allowed");
    const g = $app.findRecordById("groups", groupId);
    g.set("invite_code", s.generateInviteCode($app));
    g.set("failed_joins", 0);
    g.set("code_rotated_at", "");
    g.set("code_rotation_seen_at", "");
    $app.save(g);
    return e.json(200, { invite_code: g.getString("invite_code") });
  },
  $apis.requireAuth("users"),
);

routerAdd(
  "POST",
  "/api/rang/groups/{id}/creator-notice-seen",
  (e) => {
    const s = require(`${__hooks}/rang_server.js`);
    const m = s.findMembership(e.request.pathValue("id"), e.auth.id);
    if (m) {
      m.set("creator_notice_pending", false);
      $app.save(m);
    }
    return e.json(200, { ok: true });
  },
  $apis.requireAuth("users"),
);

// POST /api/rang/reminders/run — the hourly job, callable with the job
// secret for tests and manual runs. Body: { dry_run?: boolean }.
routerAdd("POST", "/api/rang/reminders/run", (e) => {
  const s = require(`${__hooks}/rang_server.js`);
  const secret = $os.getenv("RANG_JOB_SECRET");
  if (!secret || e.request.header.get("x-job-secret") !== secret) throw new UnauthorizedError("Not allowed");
  const body = e.requestInfo().body;
  return e.json(200, s.runReminders(body.dry_run === true));
});
