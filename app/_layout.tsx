import * as Notifications from "expo-notifications";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ensureCategory, handleResponse } from "@/lib/callDetection";
import { AppProvider, useApp } from "@/lib/store";
import { useTheme } from "@/theme";

// A notification that fires while the app is open is not shown; the inline
// prompt covers that case.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

function useNotificationResponses() {
  const router = useRouter();
  const { ready, groups, selectGroup } = useApp();

  useEffect(() => {
    if (!ready) return;
    const handle = async (response: Notifications.NotificationResponse) => {
      const data = response.notification.request.content.data as Record<string, unknown> | null;
      if (data?.kind === "reminder" && typeof data.groupId === "string") {
        if (groups.some((g) => g.id === data.groupId)) {
          await selectGroup(data.groupId);
          router.replace("/group");
        }
        return;
      }
      await handleResponse(response);
    };
    ensureCategory().catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      handle(response).catch(() => {});
    });
    // A response that launched the app before this listener existed.
    Notifications.getLastNotificationResponseAsync()
      .then((response) => response && handle(response))
      .catch(() => {});
    return () => sub.remove();
  }, [ready, groups, selectGroup, router]);
}

function Navigator() {
  const theme = useTheme();
  useNotificationResponses();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.background },
      }}
    />
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="auto" />
        <Navigator />
      </AppProvider>
    </SafeAreaProvider>
  );
}
