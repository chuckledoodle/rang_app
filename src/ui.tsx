import type { PropsWithChildren } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { fonts, radius, spacing, useTheme } from "./theme";

// The handful of building blocks every screen is made of. Deliberately few.

export function Screen({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const theme = useTheme();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }, style]}>
      {children}
    </SafeAreaView>
  );
}

/** A form screen: content at the top, footer pinned above the keyboard. */
export function FormScreen({
  children,
  footer,
  onBack,
}: PropsWithChildren<{ footer?: React.ReactNode; onBack?: () => void }>) {
  return (
    <Screen>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {onBack ? <BackLink onPress={onBack} /> : <View style={styles.backSpacer} />}
        <View style={styles.formBody}>{children}</View>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </Screen>
  );
}

/** The loved one's name and the "Last call" line. Nothing else uses this. */
export function Serif({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<TextStyle> }>) {
  const theme = useTheme();
  return (
    <Text style={[styles.serif, { color: theme.text, fontFamily: fonts.serif }, style]}>
      {children}
    </Text>
  );
}

export function Heading({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<TextStyle> }>) {
  const theme = useTheme();
  return <Text style={[styles.heading, { color: theme.text }, style]}>{children}</Text>;
}

export function Body({
  children,
  muted,
  style,
}: PropsWithChildren<{ muted?: boolean; style?: StyleProp<TextStyle> }>) {
  const theme = useTheme();
  return (
    <Text style={[styles.body, { color: muted ? theme.muted : theme.text }, style]}>
      {children}
    </Text>
  );
}

export function ErrorText({ children }: PropsWithChildren) {
  const theme = useTheme();
  if (!children) return null;
  return <Text style={[styles.body, { color: theme.accent }]}>{children}</Text>;
}

export function Button({
  title,
  kind = "primary",
  style,
  ...rest
}: PressableProps & {
  title: string;
  kind?: "primary" | "secondary" | "quiet";
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const background =
    kind === "primary" ? theme.accent : kind === "secondary" ? theme.surface : "transparent";
  const color = kind === "primary" ? theme.onAccent : kind === "quiet" ? theme.muted : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, opacity: pressed || rest.disabled ? 0.5 : 1 },
        style,
      ]}
      {...rest}
    >
      <Text style={[styles.buttonText, { color }]}>{title}</Text>
    </Pressable>
  );
}

export function BackLink({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={12} style={styles.back}>
      <Text style={[styles.body, { color: theme.muted }]}>Back</Text>
    </Pressable>
  );
}

/** A text field. Uncontrolled on purpose: `value` seeds the field once and
 *  the screen tracks changes through onChangeText. A controlled input can
 *  drop keystrokes when an unrelated re-render pushes a stale value back. */
export function Field({ value, ...props }: TextInputProps) {
  const theme = useTheme();
  return (
    <TextInput
      placeholderTextColor={theme.muted}
      defaultValue={value}
      {...props}
      style={[
        styles.field,
        { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border },
        props.style,
      ]}
    />
  );
}

export function Stack({
  children,
  gap = spacing.md,
  style,
}: PropsWithChildren<{ gap?: number; style?: StyleProp<ViewStyle> }>) {
  return <View style={[{ gap }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  formBody: {
    flex: 1,
    paddingTop: spacing.xl,
    gap: spacing.md,
  },
  footer: {
    paddingBottom: spacing.lg,
    gap: spacing.sm,
  },
  back: {
    alignSelf: "flex-start",
    paddingVertical: spacing.sm,
  },
  backSpacer: {
    height: spacing.lg + spacing.sm,
  },
  serif: {
    fontSize: 34,
    lineHeight: 40,
  },
  heading: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "600",
  },
  body: {
    fontSize: 17,
    lineHeight: 24,
  },
  button: {
    minHeight: 54,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  buttonText: {
    fontSize: 17,
    fontWeight: "600",
  },
  field: {
    minHeight: 54,
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    fontSize: 17,
  },
});
