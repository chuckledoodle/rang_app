// Pure rules for the Sign in with Apple prompt, kept free of native imports
// so they can be unit tested.

export type PromptState = { launches: number; dismissals: number; lastShownAt: number | null };

export const initialState: PromptState = { launches: 0, dismissals: 0, lastShownAt: null };

const REPROMPT_AFTER_MS = 14 * 24 * 60 * 60 * 1000;

/** Second launch; then once more two weeks after "Maybe later"; then never. */
export function shouldPrompt(s: PromptState, now = Date.now()): boolean {
  if (s.dismissals >= 2) return false;
  if (s.dismissals === 0) return s.launches >= 2;
  return s.lastShownAt !== null && now - s.lastShownAt >= REPROMPT_AFTER_MS;
}
