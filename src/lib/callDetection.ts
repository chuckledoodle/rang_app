import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";

import { CallObserver } from "../../modules/call-observer";
import { api } from "./api";

// Timing the "Did you get to talk to X?" question.
//
// On tap: schedule the local notification ~10 minutes out first, then watch
// for the call. If no outgoing call is seen, cancel the notification. If the
// user comes back to the app, the inline prompt takes over and the
// notification is cancelled. If they never come back, the notification asks
// the same question with the same two buttons, answerable from the lock
// screen. Only "Yes" records anything.

export const CALL_CHECK_CATEGORY = "call-check";
export const ACTION_YES = "yes";
export const ACTION_NO = "no-answer";

const PENDING_KEY = "rang.pendingCall";
const NOTIFY_AFTER_SECONDS = 60; // TEMPORARY for device testing; restore to 10 * 60 before TestFlight
const WATCH_SECONDS = 45;

type PendingCall = { groupId: string; notificationId: string; dialedAt: number };

let categoryReady: Promise<void> | null = null;

/** Registers the notification category with its two buttons. Idempotent. */
export function ensureCategory(): Promise<void> {
  if (!categoryReady) {
    categoryReady = Notifications.setNotificationCategoryAsync(CALL_CHECK_CATEGORY, [
      { identifier: ACTION_YES, buttonTitle: "Yes", options: { opensAppToForeground: false } },
      { identifier: ACTION_NO, buttonTitle: "No answer", options: { opensAppToForeground: false } },
    ]).then(() => undefined);
  }
  return categoryReady;
}

/** Called right after the tel: link opens. Resolves true once an outgoing
 *  call was actually placed, false if the call sheet was cancelled. Never throws. */
export async function afterDial(groupId: string, groupName: string): Promise<boolean> {
  try {
    await ensureCategory();
    await clearPending();
    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        body: `Did you get to talk to ${groupName}?`,
        categoryIdentifier: CALL_CHECK_CATEGORY,
        data: { groupId },
        sound: false,
        // Quiet: no sound, no banner. It waits on the lock screen for the
        // next glance, so arriving mid-call is harmless.
        interruptionLevel: "passive",
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: NOTIFY_AFTER_SECONDS,
      },
    });
    await AsyncStorage.setItem(
      PENDING_KEY,
      JSON.stringify({ groupId, notificationId, dialedAt: Date.now() } satisfies PendingCall),
    );

    // Without the native module (simulator, tests) nothing can be observed.
    if (!CallObserver.available) return false;
    const observed = await CallObserver.watchForOutgoingCall(WATCH_SECONDS);
    if (!observed) await clearPending();
    return observed;
  } catch {
    return false;
  }
}

/** The dial we are still waiting to ask about, if any. */
export async function getPending(): Promise<PendingCall | null> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as PendingCall) : null;
  } catch {
    return null;
  }
}

/** Forgets the pending dial and cancels its notification. */
export async function clearPending(): Promise<void> {
  const pending = await getPending();
  await AsyncStorage.removeItem(PENDING_KEY).catch(() => {});
  if (pending) {
    await Notifications.cancelScheduledNotificationAsync(pending.notificationId).catch(() => {});
    await Notifications.dismissNotificationAsync(pending.notificationId).catch(() => {});
  }
}

const handled = new Set<string>();

// A notification tapped on its body (not a button) means "ask me in the app".
let askInApp: string | null = null;
export function takeAskInApp(): string | null {
  const g = askInApp;
  askInApp = null;
  return g;
}

/** Handles a tap on one of the notification's buttons. Safe to call twice. */
export async function handleResponse(response: Notifications.NotificationResponse): Promise<void> {
  const { categoryIdentifier, data } = response.notification.request.content;
  if (categoryIdentifier !== CALL_CHECK_CATEGORY) return;
  const key = `${response.notification.request.identifier}:${response.actionIdentifier}`;
  if (handled.has(key)) return;
  handled.add(key);
  const groupId = typeof data?.groupId === "string" ? data.groupId : null;
  await clearPending();
  if (response.actionIdentifier === ACTION_YES && groupId) {
    await api.recordCall(groupId).catch(() => {});
  } else if (response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER && groupId) {
    askInApp = groupId; // the app is opening; the main screen will ask
  }
  // No answer: nothing is stored.
}
