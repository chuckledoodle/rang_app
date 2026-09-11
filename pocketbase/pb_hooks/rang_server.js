/// <reference path="../pb_data/types.d.ts" />
//
// Server-side helpers used by the routes, events and cron. Loaded with
// require() inside handlers, so PocketBase globals ($app, $security…) are
// available at call time.

const lib = require(`${__hooks}/rang_lib.js`);

const ID = /^[a-z0-9]{15}$/;

function requireString(value, what, max) {
  if (typeof value !== "string" || value.trim().length === 0 || value.trim().length > max) {
    throw new BadRequestError(`Enter ${what}`);
  }
  return value.trim();
}

function requireId(value, what) {
  if (typeof value !== "string" || !ID.test(value)) throw new BadRequestError(`Missing ${what}`);
  return value;
}

function hashPhone(e164) {
  const secret = $os.getenv("RANG_PHONE_HASH_SECRET");
  if (!secret) throw new Error("RANG_PHONE_HASH_SECRET is not set");
  return $security.hs256(e164, secret);
}

/** Random 6-digit code, unique across groups. */
function generateInviteCode(app) {
  for (;;) {
    const candidate = $security.randomStringWithAlphabet(6, "0123456789");
    try {
      app.findFirstRecordByFilter("groups", "invite_code = {:code}", { code: candidate });
    } catch (_) {
      return candidate; // no group has it
    }
  }
}

function findMembership(groupId, userId) {
  try {
    return $app.findFirstRecordByFilter("memberships", "group = {:g} && user = {:u}", { g: groupId, u: userId });
  } catch (_) {
    return null;
  }
}

function membershipsOf(userId) {
  return $app.findRecordsByFilter("memberships", "user = {:u}", "created", 0, 0, { u: userId });
}

function membersOf(groupId) {
  return $app.findRecordsByFilter("memberships", "group = {:g}", "created", 0, 0, { g: groupId });
}

function isCreator(groupId, userId) {
  try {
    const g = $app.findRecordById("groups", groupId);
    return g.getString("creator") === userId;
  } catch (_) {
    return false;
  }
}

function recordJoinAttempt(userId, ip, groupId, succeeded) {
  const r = new Record($app.findCollectionByNameOrId("join_attempts"));
  r.set("user", userId);
  r.set("ip", ip || "");
  if (groupId) r.set("group", groupId);
  r.set("succeeded", succeeded);
  $app.save(r);
}

function countJoinAttempts(userId, windowMs) {
  const since = lib.pbDate(Date.now() - windowMs);
  return $app.findRecordsByFilter("join_attempts", "user = {:u} && created >= {:since}", "", 0, 0, {
    u: userId,
    since,
  }).length;
}

function countGroupFailures(groupId, windowMs) {
  const since = lib.pbDate(Date.now() - windowMs);
  return $app.findRecordsByFilter(
    "join_attempts",
    "group = {:g} && succeeded = false && created >= {:since}",
    "",
    0,
    0,
    { g: groupId, since },
  ).length;
}

/** Counts a failure; after 50 since the last rotation, silently replaces the code. */
function noteFailedJoin(groupId) {
  $app.runInTransaction((tx) => {
    const g = tx.findRecordById("groups", groupId);
    const failures = g.getInt("failed_joins") + 1;
    if (failures >= 50) {
      g.set("invite_code", generateInviteCode(tx));
      g.set("failed_joins", 0);
      g.set("code_rotated_at", lib.pbDate(Date.now()));
    } else {
      g.set("failed_joins", failures);
    }
    tx.save(g);
  });
}

function lastCallOf(groupId, userId) {
  const rows = $app.findRecordsByFilter("calls", "group = {:g} && user = {:u}", "-called_at", 1, 0, {
    g: groupId,
    u: userId,
  });
  return rows.length ? new Date(rows[0].getString("called_at")).getTime() : null;
}

function isAppleLinked(userRecord) {
  try {
    return $app.findAllExternalAuthsByRecord(userRecord).some((a) => a.provider() === "apple");
  } catch (_) {
    return false;
  }
}

/** The launch payload: profile, groups with my settings, members with photos. */
function me(auth) {
  const user = $app.findRecordById("users", auth.id);
  const groups = membershipsOf(auth.id).map((m) => {
    const g = $app.findRecordById("groups", m.getString("group"));
    const members = membersOf(g.id).map((mm) => {
      const u = $app.findRecordById("users", mm.getString("user"));
      let photo = null;
      try {
        const p = $app.findFirstRecordByFilter("photos", "group = {:g} && user = {:u}", { g: g.id, u: u.id });
        photo = { id: p.id, filename: p.getString("photo") };
      } catch (_) {
        // no photo
      }
      return { id: u.id, name: u.getString("name"), photo };
    });
    members.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.id.localeCompare(b.id));
    return {
      id: g.id,
      membership_id: m.id,
      name: g.getString("name"),
      phone_e164: g.getString("phone_e164"),
      last_call_at: g.getString("last_call_at") || null,
      cadence_days: m.get("cadence_days") ? m.getInt("cadence_days") : null,
      setup_complete: m.getBool("setup_complete"),
      creator_notice_pending: m.getBool("creator_notice_pending"),
      is_creator: g.getString("creator") === auth.id,
      members,
    };
  });
  return {
    user: {
      id: user.id,
      name: user.getString("name"),
      reminder_time: user.getString("reminder_time") || "18:00",
      utc_offset_minutes: user.getInt("utc_offset_minutes"),
      apple_linked: isAppleLinked(user),
    },
    groups,
  };
}

/** The hourly job. Returns counts. */
function runReminders(dryRun) {
  const now = Date.now();
  const due = [];
  const memberships = $app.findRecordsByFilter("memberships", "cadence_days > 0", "", 0, 0);
  for (const m of memberships) {
    let user;
    let group;
    try {
      user = $app.findRecordById("users", m.getString("user"));
      group = $app.findRecordById("groups", m.getString("group"));
    } catch (_) {
      continue;
    }
    const lastReminded = m.getString("last_reminded_at");
    const isDue = lib.isDue({
      nowMs: now,
      joinedMs: new Date(m.getString("created")).getTime(),
      lastCallMs: lastCallOf(group.id, user.id),
      lastRemindedMs: lastReminded ? new Date(lastReminded).getTime() : null,
      cadenceDays: m.getInt("cadence_days"),
      reminderMinutes: lib.parseReminderTime(user.getString("reminder_time") || "18:00"),
      offsetMinutes: user.getInt("utc_offset_minutes"),
    });
    if (!isDue) continue;
    const devices = $app.findRecordsByFilter("devices", "user = {:u}", "", 0, 0, { u: user.id });
    due.push({ membership: m, userId: user.id, groupId: group.id, groupName: group.getString("name"), tokens: devices.map((d) => d.getString("token")) });
  }

  // Wording varies, and never repeats within one person's batch.
  const usedByUser = {};
  const messages = [];
  for (const d of due) {
    const used = usedByUser[d.userId] || (usedByUser[d.userId] = new Set());
    const { body, index } = lib.reminderBody(d.groupName, used);
    used.add(index);
    for (const token of d.tokens) {
      messages.push({
        to: token,
        body,
        data: { kind: "reminder", groupId: d.groupId },
        sound: "default",
      });
    }
  }

  const dead = [];
  if (!dryRun) {
    for (let i = 0; i < messages.length; i += 100) {
      const chunk = messages.slice(i, i + 100);
      try {
        const res = $http.send({
          url: "https://exp.host/--/api/v2/push/send",
          method: "POST",
          body: JSON.stringify(chunk),
          headers: { "content-type": "application/json", accept: "application/json" },
          timeout: 30,
        });
        const tickets = (res.json && res.json.data) || [];
        tickets.forEach((t, j) => {
          if (t.status === "error" && t.details && t.details.error === "DeviceNotRegistered") dead.push(chunk[j].to);
        });
      } catch (err) {
        console.log("expo push failed", String(err));
      }
    }
  }

  const sentAt = lib.pbDate(now);
  for (const d of due) {
    d.membership.set("last_reminded_at", sentAt);
    $app.save(d.membership);
  }
  for (const token of dead) {
    try {
      $app.delete($app.findFirstRecordByFilter("devices", "token = {:t}", { t: token }));
    } catch (_) {
      // already gone
    }
  }

  // Housekeeping: join attempts older than a week.
  const cutoff = lib.pbDate(now - 7 * lib.DAY_MS);
  for (const old of $app.findRecordsByFilter("join_attempts", "created < {:c}", "", 0, 0, { c: cutoff })) {
    $app.delete(old);
  }

  return { due: due.length, sent: dryRun ? 0 : messages.length, removed_devices: dead.length };
}

module.exports = {
  requireString,
  requireId,
  hashPhone,
  generateInviteCode,
  findMembership,
  membershipsOf,
  membersOf,
  isCreator,
  lastCallOf,
  recordJoinAttempt,
  countJoinAttempts,
  countGroupFailures,
  noteFailedJoin,
  me,
  runReminders,
};
