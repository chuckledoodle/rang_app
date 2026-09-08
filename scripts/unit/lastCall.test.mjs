import assert from "node:assert/strict";
import { test } from "node:test";

import { daysBetween, lastCallLine } from "../../src/lib/lastCall.ts";

const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h);

test("no calls yet", () => {
  assert.equal(lastCallLine(null), "No calls yet");
});

test("today, even if the call was minutes before midnight", () => {
  const now = at(2026, 9, 7, 23);
  assert.equal(lastCallLine(at(2026, 9, 7, 8).toISOString(), now), "Last call: today");
});

test("yesterday, even across midnight by an hour", () => {
  const now = at(2026, 9, 8, 0);
  assert.equal(lastCallLine(at(2026, 9, 7, 23).toISOString(), now), "Last call: yesterday");
});

test("N days ago counts calendar days", () => {
  const now = at(2026, 9, 10, 9);
  assert.equal(lastCallLine(at(2026, 9, 7, 22).toISOString(), now), "Last call: 3 days ago");
  assert.equal(daysBetween(at(2026, 3, 1), at(2026, 3, 31)), 30);
});
