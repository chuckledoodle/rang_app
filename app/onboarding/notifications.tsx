import * as Notifications from "expo-notifications";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";

import { registerPushToken } from "@/lib/push";
import { useApp } from "@/lib/store";
import { Body, Button, FormScreen, Heading } from "@/ui";

// Asks iOS for notification permission, right after the cadence screen.
// Whatever they answer, the flow continues.
export default function NotificationsStep() {
  const router = useRouter();
  const { group, created } = useLocalSearchParams<{ group: string; created?: string }>();
  const { userId, finishOnboarding } = useApp();
  const [busy, setBusy] = useState(false);

  async function next() {
    setBusy(true);
    try {
      await Notifications.requestPermissionsAsync();
      if (userId) await registerPushToken(userId);
    } catch {
      // Denied or unavailable. Nothing to do; reminders just won't arrive.
    }
    if (created) {
      router.replace({ pathname: "/onboarding/invite", params: { group } });
    } else {
      await finishOnboarding(group);
      router.replace("/group");
    }
  }

  return (
    <FormScreen footer={<Button title="Continue" onPress={next} disabled={busy} />}>
      <Heading>Reminders arrive as notifications</Heading>
      <Body muted>iOS will ask you next.</Body>
    </FormScreen>
  );
}
