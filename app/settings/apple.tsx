import * as AppleAuthentication from "expo-apple-authentication";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, useColorScheme } from "react-native";

import { continueWithApple } from "@/lib/apple";
import { noteDone } from "@/lib/applePrompt";
import { errorMessage } from "@/lib/pb";
import { useApp } from "@/lib/store";
import { radius } from "@/theme";
import { Body, ErrorText, FormScreen, Heading } from "@/ui";

// The settings version of the same thing, available for as long as the
// account is not linked.
export default function AppleSettings() {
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
      if (result !== "cancelled") {
        await noteDone();
        await refresh();
        router.back();
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen onBack={() => router.back()}>
      <Heading>Sign in with Apple</Heading>
      <Body muted>So you can get back in if you ever switch phones.</Body>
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
      <ErrorText>{error}</ErrorText>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  appleButton: { height: 54 },
  dim: { opacity: 0.5 },
});
