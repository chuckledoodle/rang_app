import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { radius, spacing, useTheme } from "@/theme";

// "Remind me every [ 7 ] days". The number starts empty so nothing is
// pre-selected; the first tap on either button lands on 7. Stops quietly
// at 1 and 365 with no message.

const MIN = 1;
const MAX = 365;
const FIRST = 7;

export function CadenceStepper({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (days: number | null) => void;
}) {
  const theme = useTheme();

  const clamp = (n: number) => Math.min(MAX, Math.max(MIN, n));
  const step = (delta: number) => onChange(value === null ? FIRST : clamp(value + delta));

  return (
    <View style={styles.sentence}>
      <Text style={[styles.word, { color: theme.text }]}>Remind me every</Text>
      <View style={styles.controlRow}>
      <View style={styles.control}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fewer days"
          onPress={() => step(-1)}
          hitSlop={8}
          style={[styles.stepButton, { backgroundColor: theme.surface }]}
        >
          <Text style={[styles.stepText, { color: theme.text }]}>−</Text>
        </Pressable>
        <TextInput
          accessibilityLabel="Days between reminders"
          value={value === null ? "" : String(value)}
          onChangeText={(t) => {
            const digits = t.replace(/\D/g, "").slice(0, 3);
            onChange(digits ? clamp(Number(digits)) : null);
          }}
          keyboardType="number-pad"
          placeholder=""
          maxLength={3}
          style={[styles.number, { color: theme.text, borderColor: theme.border }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More days"
          onPress={() => step(1)}
          hitSlop={8}
          style={[styles.stepButton, { backgroundColor: theme.surface }]}
        >
          <Text style={[styles.stepText, { color: theme.text }]}>+</Text>
        </Pressable>
      </View>
      <Text style={[styles.word, { color: theme.text }]}>{value === 1 ? "day" : "days"}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sentence: {
    gap: spacing.md,
  },
  controlRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  word: {
    fontSize: 24,
    lineHeight: 32,
  },
  control: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  stepButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  stepText: {
    fontSize: 24,
    lineHeight: 28,
  },
  number: {
    minWidth: 64,
    height: 44,
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    textAlign: "center",
    fontSize: 24,
    fontVariant: ["tabular-nums"],
  },
});
