import * as AppleAuthentication from "expo-apple-authentication";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View, useColorScheme } from "react-native";

import { continueWithApple } from "@/lib/apple";
import { noteDismissed, noteDone } from "@/lib/applePrompt";
import { errorMessage } from "@/lib/pb";
import { useApp } from "@/lib/store";
import { radius, spacing } from "@/theme";
import { Body, Button, ErrorText, Screen } from "@/ui";

// One screen, no headline. Shown on the second launch after joining.
export default function ApplePrompt() {
  const router = useRouter();
  const scheme = useColorScheme();
  const { profile, refresh } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function continueApple() {
    setBusy(true);
    setError(null);
    try {
      const result = await continueWithApple(profile?.name ?? "");
      if (result === "cancelled") {
        await noteDismissed();
      } else {
        await noteDone();
        await refresh();
      }
      router.replace("/group");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function later() {
    await noteDismissed();
    router.replace("/group");
  }

  return (
    <Screen>
      <View style={styles.body}>
        <Body>If you ever get a new phone, this is how you'll get back in.</Body>
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={
            scheme === "dark"
              ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
              : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
          }
          cornerRadius={radius.control}
          style={[styles.appleButton, busy && styles.dim]}
          onPress={busy ? () => {} : continueApple}
        />
        <Button title="Maybe later" kind="quiet" onPress={later} disabled={busy} />
        <ErrorText>{error}</ErrorText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    justifyContent: "center",
    gap: spacing.lg,
  },
  appleButton: {
    height: 54,
  },
  dim: {
    opacity: 0.5,
  },
});
