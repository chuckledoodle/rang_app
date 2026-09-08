import assert from "node:assert/strict";
import { test } from "node:test";

import { shouldPrompt } from "../../src/lib/applePromptRules.ts";

const DAY = 24 * 60 * 60 * 1000;
const now = 1_800_000_000_000;

test("not on the first launch, yes on the second", () => {
  assert.equal(shouldPrompt({ launches: 1, dismissals: 0, lastShownAt: null }, now), false);
  assert.equal(shouldPrompt({ launches: 2, dismissals: 0, lastShownAt: null }, now), true);
  assert.equal(shouldPrompt({ launches: 9, dismissals: 0, lastShownAt: null }, now), true);
});

test("after Maybe later, once more about two weeks on", () => {
  const shown = now - 13 * DAY;
  assert.equal(shouldPrompt({ launches: 5, dismissals: 1, lastShownAt: shown }, now), false);
  assert.equal(shouldPrompt({ launches: 5, dismissals: 1, lastShownAt: now - 14 * DAY }, now), true);
});

test("never after the second dismissal or once done", () => {
  assert.equal(shouldPrompt({ launches: 50, dismissals: 2, lastShownAt: now - 90 * DAY }, now), false);
});
