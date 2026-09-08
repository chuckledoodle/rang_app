import assert from "node:assert/strict";
import { test } from "node:test";

import { formatTime, parseTime, toTimeString } from "../../src/lib/time.ts";

test("formats stored times for display", () => {
  assert.equal(formatTime("18:00:00"), "6:00 pm");
  assert.equal(formatTime("09:05:00"), "9:05 am");
  assert.equal(formatTime("00:30:00"), "12:30 am");
  assert.equal(formatTime("12:00:00"), "12:00 pm");
});

test("round-trips through the stored format", () => {
  const { hour, minute } = parseTime("07:45:00");
  assert.equal(toTimeString(hour, minute), "07:45:00");
});
