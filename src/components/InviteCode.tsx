import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { spacing, useTheme } from "@/theme";

// The six digits, large, with a small copy control beside them.
export function InviteCode({ code }: { code: string | null }) {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy() {
    if (!code) return;
    await Clipboard.setStringAsync(code);
    setCopied(true);
  }

  return (
    <View style={styles.row}>
      <Text style={[styles.code, { color: theme.text }]}>{code ?? " "}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Copy invite code"
        onPress={copy}
        disabled={!code}
        hitSlop={12}
        style={({ pressed }) => [styles.copy, pressed && { opacity: 0.5 }]}
      >
        {copied ? (
          <Text style={[styles.copied, { color: theme.muted }]}>Copied</Text>
        ) : (
          <Image
            source={require("../../assets/copy.png")}
            style={styles.icon}
            tintColor={theme.muted}
            contentFit="contain"
          />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginVertical: spacing.md,
  },
  code: {
    fontSize: 56,
    lineHeight: 64,
    letterSpacing: 6,
    fontVariant: ["tabular-nums"],
  },
  copy: {
    minWidth: 56,
    alignItems: "center",
  },
  icon: {
    width: 24,
    height: 24,
  },
  copied: {
    fontSize: 15,
  },
});
