import type { PropsWithChildren } from "react";
import {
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

export function Button({
  title,
  kind = "primary",
  style,
  ...rest
}: PressableProps & { title: string; kind?: "primary" | "secondary" | "quiet"; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const background =
    kind === "primary" ? theme.accent : kind === "secondary" ? theme.surface : "transparent";
  const color = kind === "primary" ? theme.onAccent : kind === "quiet" ? theme.muted : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, opacity: pressed || rest.disabled ? 0.6 : 1 },
        style,
      ]}
      {...rest}
    >
      <Text style={[styles.buttonText, { color }]}>{title}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps) {
  const theme = useTheme();
  return (
    <TextInput
      placeholderTextColor={theme.muted}
      style={[
        styles.field,
        { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border },
        props.style,
      ]}
      {...props}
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
  screen: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  serif: {
    fontSize: 34,
    lineHeight: 40,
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
