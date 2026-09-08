import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useCallPrompt } from "@/lib/callPrompt";
import { recordCall } from "@/lib/data";
import { lastCallLine } from "@/lib/lastCall";
import { useApp } from "@/lib/store";
import { fonts, radius, spacing, useTheme } from "@/theme";
import { Body, Button, Screen, Serif } from "@/ui";

// The main screen: the circle, one line under it, and nothing else that
// draws the eye. Settings sits quietly in a corner.
export default function Group() {
  const router = useRouter();
  const theme = useTheme();
  const { ready, currentGroup, refresh } = useApp();
  const { dial, showPrompt, dismissPrompt } = useCallPrompt(currentGroup?.phone_e164 ?? null);
  const [saving, setSaving] = useState(false);

  if (!ready) return null;
  if (!currentGroup) return <Redirect href="/" />;

  const group = currentGroup;

  async function confirmCall() {
    setSaving(true);
    try {
      await recordCall(group.id);
      await refresh();
    } catch {
      // Offline. The button stays; they can try again.
    } finally {
      setSaving(false);
      dismissPrompt();
    }
  }

  return (
    <Screen>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/settings")}
          hitSlop={12}
          style={styles.settings}
        >
          <Text style={[styles.settingsText, { color: theme.muted }]}>Settings</Text>
        </Pressable>
      </View>

      <View style={styles.center}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Call ${group.name}`}
          onPress={dial}
          style={({ pressed }) => [
            styles.circle,
            { backgroundColor: theme.accent, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text
            numberOfLines={2}
            adjustsFontSizeToFit
            style={[styles.circleName, { color: theme.onAccent, fontFamily: fonts.serif }]}
          >
            {group.name}
          </Text>
        </Pressable>

        {showPrompt ? (
          <View style={[styles.prompt, { backgroundColor: theme.surface }]}>
            <Body style={styles.promptText}>Did you get to talk to {group.name}?</Body>
            <View style={styles.promptButtons}>
              <Button title="Yes" onPress={confirmCall} disabled={saving} style={styles.promptButton} />
              <Button title="No answer" kind="secondary" onPress={dismissPrompt} style={styles.promptButton} />
            </View>
          </View>
        ) : (
          <Serif style={styles.lastCall}>{lastCallLine(group.last_call_at)}</Serif>
        )}
      </View>

      <View style={styles.bottom}>
        <Button title="I just called" kind="quiet" onPress={confirmCall} disabled={saving} />
      </View>
    </Screen>
  );
}

const CIRCLE = 240;

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingVertical: spacing.sm,
  },
  settings: {
    paddingVertical: spacing.xs,
  },
  settingsText: {
    fontSize: 15,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.lg,
  },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  circleName: {
    fontSize: 30,
    lineHeight: 36,
    textAlign: "center",
  },
  lastCall: {
    fontSize: 22,
    lineHeight: 28,
    textAlign: "center",
  },
  prompt: {
    alignSelf: "stretch",
    borderRadius: radius.control,
    padding: spacing.md,
    gap: spacing.md,
  },
  promptText: {
    textAlign: "center",
  },
  promptButtons: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  promptButton: {
    flex: 1,
  },
  bottom: {
    paddingBottom: spacing.lg,
  },
});
