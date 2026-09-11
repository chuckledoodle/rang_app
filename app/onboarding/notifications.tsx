import * as Notifications from "expo-notifications";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { registerPushToken } from "@/lib/push";
import { useApp } from "@/lib/store";
import { Body, Button, FormScreen, Heading } from "@/ui";

// Asks iOS for notification permission, right after the cadence screen.
// iOS asks once per device, so when the answer already exists (a second
// group, or a reinstall) this screen is skipped. Whatever they answer, the
// flow continues.
export default function NotificationsStep() {
  const router = useRouter();
  const { group, created } = useLocalSearchParams<{ group: string; created?: string }>();
  const { userId, finishOnboarding } = useApp();
  const [busy, setBusy] = useState(false);
  const [settled, setSettled] = useState<boolean | null>(null);

  useEffect(() => {
    Notifications.getPermissionsAsync()
      .then((p) => setSettled(p.status !== "undetermined"))
      .catch(() => setSettled(false));
  }, []);

  useEffect(() => {
    if (settled) proceed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);

  async function proceed(ask: boolean) {
    setBusy(true);
    try {
      if (ask) await Notifications.requestPermissionsAsync();
    } catch {
      // Denied or unavailable. Nothing to do; reminders just won't arrive.
    }
    // Never wait on this: minting a push token needs Apple's servers and can
    // take a while or fail. It retries on every launch anyway.
    if (userId) registerPushToken(userId).catch(() => {});
    if (created) {
      router.replace({ pathname: "/onboarding/invite", params: { group } });
    } else {
      await finishOnboarding(group);
      router.replace("/group");
    }
  }

  if (settled !== false) return null;

  return (
    <FormScreen footer={<Button title="Continue" onPress={() => proceed(true)} disabled={busy} />}>
      <Heading>Reminders arrive as notifications</Heading>
      <Body muted>iOS will ask you next.</Body>
    </FormScreen>
  );
}
