import AsyncStorage from "@react-native-async-storage/async-storage";

// When to show the "If you ever get a new phone…" screen:
//   - on the second launch after joining a group (not right away),
//   - once more about two weeks after "Maybe later",
//   - then never unprompted. Settings always has the row.
// Device-local by design: a fresh install is a fresh start.

import { initialState as initial, shouldPrompt, type PromptState as State } from "./applePromptRules";

const KEY = "rang.applePrompt";

async function read(): Promise<State> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...initial, ...(JSON.parse(raw) as Partial<State>) } : initial;
  } catch {
    return initial;
  }
}

async function write(state: State): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
}

/** Counts one app launch while a member of at least one group. */
export async function noteLaunch(): Promise<void> {
  const s = await read();
  await write({ ...s, launches: s.launches + 1 });
}

export async function shouldPromptNow(): Promise<boolean> {
  return shouldPrompt(await read());
}

/** "Maybe later", or the sheet was cancelled. */
export async function noteDismissed(): Promise<void> {
  const s = await read();
  await write({ ...s, dismissals: s.dismissals + 1, lastShownAt: Date.now() });
}

/** Linked, or restored. No more prompting. */
export async function noteDone(): Promise<void> {
  const s = await read();
  await write({ ...s, dismissals: 2, lastShownAt: Date.now() });
}
