import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { isDue, parseReminderTime, normalizePhone, normalizeCode, reminderBody, REMINDER_LINES } = require("../../pocketbase/pb_hooks/rang_lib.js");

// Ann, New York (UTC-4 in September), reminders at 18:00, joined
// 2026-09-01 15:00 UTC, cadence 7 days. Day-7 boundary: 2026-09-08 15:00 UTC.
const NY = -240;
const at = (iso) => new Date(iso).getTime();
const base = {
  joinedMs: at("2026-09-01T15:00:00Z"),
  lastCallMs: null,
  lastRemindedMs: null,
  cadenceDays: 7,
  reminderMinutes: parseReminderTime("18:00"),
  offsetMinutes: NY,
};
const due = (nowIso, extra = {}) => isDue({ ...base, ...extra, nowMs: at(nowIso) });

test("not due before the cadence has elapsed", () => {
  assert.equal(due("2026-09-07T22:00:00Z"), false);
});

test("due day, but before 6 pm New York", () => {
  assert.equal(due("2026-09-08T21:00:00Z"), false);
});

test("due at the 6 pm New York tick, and still due an hour later", () => {
  assert.equal(due("2026-09-08T22:00:00Z"), true);
  assert.equal(due("2026-09-08T23:00:00Z"), true);
});

test("not sent twice in a period; no daily nagging; due again at 2N", () => {
  const sent = { lastRemindedMs: at("2026-09-08T22:00:00Z") };
  assert.equal(due("2026-09-08T23:00:00Z", sent), false);
  assert.equal(due("2026-09-12T22:00:00Z", sent), false);
  assert.equal(due("2026-09-15T22:00:00Z", sent), true);
});

test("a confirmed call resets the clock", () => {
  const called = { lastRemindedMs: at("2026-09-08T22:00:00Z"), lastCallMs: at("2026-09-11T16:00:00Z") };
  assert.equal(due("2026-09-15T22:00:00Z", called), false);
  assert.equal(due("2026-09-18T22:00:00Z", called), true);
});

test("a boundary after today's preferred time waits for tomorrow", () => {
  // Joined 23:30 UTC → boundary 2026-09-08 23:30 UTC = 19:30 New York.
  const late = { joinedMs: at("2026-09-01T23:30:00Z") };
  assert.equal(due("2026-09-09T00:00:00Z", late), false);
  assert.equal(due("2026-09-09T22:00:00Z", late), true);
});

test("off means off", () => {
  assert.equal(due("2026-09-09T22:00:00Z", { cadenceDays: null }), false);
});

test("phone and code normalization", () => {
  assert.equal(normalizePhone("+1 (555) 555-0199"), "+15555550199");
  assert.equal(normalizePhone("555-0199"), null);
  assert.equal(normalizeCode("12 34 56"), "123456");
  assert.equal(normalizeCode("1234"), null);
  assert.equal(parseReminderTime("06:05"), 365);
  assert.equal(parseReminderTime("25:00"), null);
});

test("reminder wording names the group and varies within a batch", () => {
  const used = new Set();
  const seen = new Set();
  for (let i = 0; i < REMINDER_LINES.length; i++) {
    const { body, index } = reminderBody("Mimi", used);
    assert.ok(body.includes("Mimi"), body);
    assert.ok(!seen.has(index), "repeated wording in one batch");
    assert.doesNotMatch(body, /!|should|goal/);
    seen.add(index);
    used.add(index);
  }
  // Once every wording is used, it starts over rather than failing.
  assert.ok(reminderBody("Mimi", used).body.includes("Mimi"));
});
