import Constants from "expo-constants";
import * as Notifications from "expo-notifications";

import { supabase } from "./supabase";

// Registers this device's Expo push token so the reminder job can reach it.
// Quietly does nothing until notifications are allowed and the project has
// an EAS project id (needed to mint the token).

export async function registerPushToken(userId: string): Promise<void> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") return;
    const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await supabase
      .from("devices")
      .upsert({ expo_push_token: token, user_id: userId }, { onConflict: "expo_push_token" });
  } catch {
    // No token this time; try again next launch.
  }
}
