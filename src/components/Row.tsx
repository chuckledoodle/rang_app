import type { PropsWithChildren, ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { radius, spacing, useTheme } from "@/theme";

// Settings rows. A label, an optional value, and a chevron when tappable.

export function Section({ title, children }: PropsWithChildren<{ title?: string }>) {
  const theme = useTheme();
  return (
    <View style={styles.section}>
      {title ? <Text style={[styles.sectionTitle, { color: theme.muted }]}>{title}</Text> : null}
      <View style={[styles.card, { backgroundColor: theme.surface }]}>{children}</View>
    </View>
  );
}

export function Row({
  label,
  value,
  subtitle,
  onPress,
  accent,
  action,
  trailing,
}: {
  label: string;
  value?: string;
  subtitle?: string;
  onPress?: () => void;
  accent?: boolean;
  /** An action (confirmation, sheet) rather than a screen: no chevron. */
  action?: boolean;
  /** Something small on the right, before the chevron (a thumbnail). */
  trailing?: ReactNode;
}) {
  const theme = useTheme();
  const content = (
    <View style={styles.row}>
      <View style={styles.labels}>
        <Text style={[styles.label, { color: accent ? theme.accent : theme.text }]}>{label}</Text>
        {subtitle ? <Text style={[styles.subtitle, { color: theme.muted }]}>{subtitle}</Text> : null}
      </View>
      {value ? (
        <Text numberOfLines={1} style={[styles.value, { color: theme.muted }]}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {onPress && !action ? <Text style={[styles.chevron, { color: theme.muted }]}>›</Text> : null}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [pressed && { opacity: 0.6 }]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 15,
    paddingHorizontal: spacing.sm,
  },
  card: {
    borderRadius: radius.control,
    paddingHorizontal: spacing.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 54,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  labels: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontSize: 17,
  },
  subtitle: {
    fontSize: 14,
  },
  value: {
    fontSize: 17,
    maxWidth: "50%",
  },
  chevron: {
    fontSize: 22,
    lineHeight: 24,
  },
});
