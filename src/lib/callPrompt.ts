import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking } from "react-native";

import { CallObserver } from "../../modules/call-observer";
import { afterDial, clearPending, getPending } from "./callDetection";

// Tapping the circle opens the iOS call sheet. We ask "Did you get to talk
// to X?" only once a call was actually placed (the native observer saw it),
// the call is over, and the app is in front. Cancelling the call sheet asks
// nothing: no call is observed. Only a Yes records anything.
// callDetection.ts schedules the fallback notification for people who
// don't come back to the app.

const PROMPT_WINDOW_MS = 2 * 60 * 60 * 1000; // ignore a dial older than this
const CALL_POLL_MS = 3000;

export function useCallPrompt(group: { id: string; name: string; phone_e164: string } | null) {
  const dialedAt = useRef<number | null>(null);
  const callObserved = useRef(false);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);

  const stopPolling = () => {
    if (poll.current) clearInterval(poll.current);
    poll.current = null;
  };

  const considerPrompt = useCallback(async () => {
    const recent = dialedAt.current !== null && Date.now() - dialedAt.current <= PROMPT_WINDOW_MS;
    if (!recent) {
      dialedAt.current = null;
      stopPolling();
      return;
    }
    if (!callObserved.current || AppState.currentState !== "active") return;
    if (CallObserver.hasActiveCall()) {
      // Still on the call with the app in front: ask when it ends.
      if (!poll.current) poll.current = setInterval(() => considerPrompt().catch(() => {}), CALL_POLL_MS);
      return;
    }
    stopPolling();
    dialedAt.current = null;
    callObserved.current = false;
    const pending = await getPending();
    if (!pending || pending.groupId !== group?.id) return;
    await clearPending();
    setShowPrompt(true);
  }, [group?.id]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") considerPrompt().catch(() => {});
    });
    return () => {
      sub.remove();
      stopPolling();
    };
  }, [considerPrompt]);

  const dial = useCallback(async () => {
    if (!group) return;
    try {
      await Linking.openURL(`tel:${group.phone_e164}`);
    } catch {
      return; // No phone app (simulator). Nothing to do.
    }
    dialedAt.current = Date.now();
    callObserved.current = false;
    afterDial(group.id, group.name)
      .then((observed) => {
        callObserved.current = observed;
        if (observed) considerPrompt().catch(() => {});
      })
      .catch(() => {});
  }, [group, considerPrompt]);

  const dismissPrompt = useCallback(() => setShowPrompt(false), []);

  return { dial, showPrompt, dismissPrompt };
}
