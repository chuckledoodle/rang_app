import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking } from "react-native";

import { afterDial, clearPending, getPending } from "./callDetection";

// Tapping the circle opens the iOS call sheet. When the app comes back to
// the foreground afterwards, we ask "Did you get to talk to X?". Only a Yes
// records anything. callDetection.ts decides whether the question should
// still be asked (was a call actually placed?) and schedules the fallback
// notification for people who don't come back.

const PROMPT_WINDOW_MS = 2 * 60 * 60 * 1000; // ignore a dial older than this

export function useCallPrompt(group: { id: string; name: string; phone_e164: string } | null) {
  const dialedAt = useRef<number | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);

  const considerPrompt = useCallback(async () => {
    const pending = await getPending();
    const recent = dialedAt.current !== null && Date.now() - dialedAt.current <= PROMPT_WINDOW_MS;
    dialedAt.current = null;
    if (!recent) return;
    // No pending record means the watcher saw no call (the sheet was cancelled).
    if (!pending) return;
    if (pending.groupId !== group?.id) return;
    await clearPending();
    setShowPrompt(true);
  }, [group?.id]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") considerPrompt().catch(() => {});
    });
    return () => sub.remove();
  }, [considerPrompt]);

  const dial = useCallback(async () => {
    if (!group) return;
    try {
      await Linking.openURL(`tel:${group.phone_e164}`);
    } catch {
      return; // No phone app (simulator). Nothing to do.
    }
    dialedAt.current = Date.now();
    afterDial(group.id, group.name).catch(() => {});
  }, [group]);

  const dismissPrompt = useCallback(() => setShowPrompt(false), []);

  return { dial, showPrompt, dismissPrompt };
}
