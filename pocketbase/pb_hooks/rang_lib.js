// Pure helpers shared by the hooks and unit-tested in Node (scripts/unit).
// No PocketBase globals in here.

const E164 = /^\+[1-9][0-9]{6,14}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Accepts an E.164 string, tolerating spaces, dashes, dots and parentheses. */
function normalizePhone(input) {
  if (typeof input !== "string") return null;
  const cleaned = input.replace(/[\s\-().]/g, "");
  return E164.test(cleaned) ? cleaned : null;
}

function normalizeCode(input) {
  const digits = typeof input === "string" ? input.replace(/\D/g, "") : "";
  return /^[0-9]{6}$/.test(digits) ? digits : null;
}

/** "HH:MM" → minutes since midnight, or null. */
function parseReminderTime(value) {
  const m = /^([01][0-9]|2[0-3]):([0-5][0-9])$/.exec(value || "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/**
 * Is this membership due for a reminder right now?
 *
 * anchor      = the later of joining and the member's last confirmed call
 * k           = whole cadence periods elapsed since the anchor (must be ≥ 1)
 * boundary    = anchor + k * cadence days
 * todayTarget = today's preferred time, in the member's local time
 *
 * Due when now ≥ todayTarget, the boundary was at or before todayTarget (a
 * period that becomes due after today's time waits for tomorrow's), and
 * nothing has been sent since the boundary.
 *
 * All times are epoch milliseconds; offsetMinutes is the member's UTC offset.
 */
function isDue({ nowMs, joinedMs, lastCallMs, lastRemindedMs, cadenceDays, reminderMinutes, offsetMinutes }) {
  if (!cadenceDays || cadenceDays < 1) return false;
  if (reminderMinutes === null || reminderMinutes === undefined) return false;
  const anchor = Math.max(joinedMs, lastCallMs || 0);
  const periodMs = cadenceDays * DAY_MS;
  const k = Math.floor((nowMs - anchor) / periodMs);
  if (k < 1) return false;
  const boundary = anchor + k * periodMs;

  const offsetMs = (offsetMinutes || 0) * 60 * 1000;
  const localNow = new Date(nowMs + offsetMs);
  const localMidnight = Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate());
  const todayTarget = localMidnight + reminderMinutes * 60 * 1000 - offsetMs;

  if (nowMs < todayTarget) return false;
  if (boundary > todayTarget) return false;
  if (lastRemindedMs && lastRemindedMs >= boundary) return false;
  return true;
}

/** PocketBase's date format: "YYYY-MM-DD HH:MM:SS.sssZ". Filters compare as text. */
function pbDate(ms) {
  return new Date(ms).toISOString().replace("T", " ");
}

const REMINDER_LINES = [
  (n) => `It's been a little while. Want to give ${n} a call?`,
  (n) => `${n} might like to hear from you.`,
  (n) => `A good moment to ring ${n}?`,
  (n) => `It's been a few days since you and ${n} talked.`,
  (n) => `If you have a minute, ${n} would be a nice call.`,
  (n) => `Checking in: how about a call to ${n}?`,
  (n) => `${n}. No rush, just a reminder.`,
  (n) => `Time for a quick call to ${n}, if today works.`,
];

/**
 * One of several wordings, chosen at random. `used` is the set of indexes
 * already sent to this person in the current batch, so three reminders at
 * once never read the same. Returns { body, index }.
 */
function reminderBody(groupName, used, random = Math.random) {
  const taken = used || new Set();
  let choices = REMINDER_LINES.map((_, i) => i).filter((i) => !taken.has(i));
  if (choices.length === 0) choices = REMINDER_LINES.map((_, i) => i);
  const index = choices[Math.floor(random() * choices.length)];
  return { body: REMINDER_LINES[index](groupName), index };
}

const JOIN_MESSAGE = "That didn't match. Check the number and code.";

module.exports = {
  normalizePhone,
  normalizeCode,
  parseReminderTime,
  isDue,
  reminderBody,
  REMINDER_LINES,
  pbDate,
  JOIN_MESSAGE,
  DAY_MS,
};
