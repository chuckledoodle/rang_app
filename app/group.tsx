import { Redirect } from "expo-router";
import { StyleSheet, View } from "react-native";

import { lastCallLine } from "@/lib/lastCall";
import { useApp } from "@/lib/store";
import { spacing } from "@/theme";
import { Screen, Serif } from "@/ui";

// The main screen. This is a placeholder until the next milestone adds the
// circle, the slideshow, and the call flow.
export default function Group() {
  const { ready, currentGroup } = useApp();

  if (!ready) return null;
  if (!currentGroup) return <Redirect href="/" />;

  return (
    <Screen>
      <View style={styles.center}>
        <Serif>{currentGroup.name}</Serif>
        <Serif style={styles.lastCall}>{lastCallLine(currentGroup.last_call_at)}</Serif>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: "center",
    gap: spacing.md,
  },
  lastCall: {
    fontSize: 22,
    lineHeight: 28,
  },
});
