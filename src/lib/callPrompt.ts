import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking } from "react-native";

// Tapping the circle opens the iOS call sheet. When the app comes back to
// the foreground afterwards, we ask "Did you get to talk to X?". Only a Yes
// records anything. Call detection (a later milestone) refines *when* to
// ask; this hook is the part that never changes.

const PROMPT_WINDOW_MS = 2 * 60 * 60 * 1000; // ignore a dial older than this

export function useCallPrompt(phoneE164: string | null) {
  const dialedAt = useRef<number | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active" || dialedAt.current === null) return;
      if (Date.now() - dialedAt.current <= PROMPT_WINDOW_MS) setShowPrompt(true);
      dialedAt.current = null;
    });
    return () => sub.remove();
  }, []);

  const dial = useCallback(async () => {
    if (!phoneE164) return;
    try {
      await Linking.openURL(`tel:${phoneE164}`);
      dialedAt.current = Date.now();
    } catch {
      // No phone app (simulator). Nothing to do.
    }
  }, [phoneE164]);

  const dismissPrompt = useCallback(() => setShowPrompt(false), []);

  return { dial, showPrompt, dismissPrompt };
}
