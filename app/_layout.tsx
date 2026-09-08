import * as Notifications from "expo-notifications";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ensureCategory, handleResponse } from "@/lib/callDetection";
import { AppProvider } from "@/lib/store";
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
  useEffect(() => {
    ensureCategory().catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      handleResponse(response).catch(() => {});
    });
    // A response that launched the app before this listener existed.
    Notifications.getLastNotificationResponseAsync()
      .then((response) => response && handleResponse(response))
      .catch(() => {});
    return () => sub.remove();
  }, []);
}

function Navigator() {
  const theme = useTheme();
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
  useNotificationResponses();
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="auto" />
        <Navigator />
      </AppProvider>
    </SafeAreaProvider>
  );
}
