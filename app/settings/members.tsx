import { useRouter } from "expo-router";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { Section } from "@/components/Row";
import { api } from "@/lib/api";
import { useApp } from "@/lib/store";
import type { Member } from "@/lib/types";
import { spacing, useTheme } from "@/theme";
import { Body, FormScreen, Heading } from "@/ui";

// Names only, in name order. The creator can remove someone; nobody else
// sees anything different, and the removed person is told nothing.
export default function Members() {
  const router = useRouter();
  const theme = useTheme();
  const { userId, currentGroup, refresh } = useApp();
  const members = currentGroup?.members ?? [];
  const groupId = currentGroup?.id;

  function remove(member: Member) {
    if (!groupId) return;
    const name = member.name || "this member";
    Alert.alert(`Remove ${name}?`, undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          await api.leaveGroup(groupId, member.id);
          await refresh();
        },
      },
    ]);
  }

  return (
    <FormScreen onBack={() => router.back()}>
      <Heading>Members</Heading>
      <Section>
        {members.map((m) => (
          <View key={m.id} style={styles.row}>
            <Body style={styles.name}>{m.name || "Someone"}</Body>
            {currentGroup?.is_creator && m.id !== userId ? (
              <Pressable accessibilityRole="button" onPress={() => remove(m)} hitSlop={8}>
                <Text style={[styles.remove, { color: theme.muted }]}>Remove</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
      </Section>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 54,
    paddingVertical: spacing.sm,
  },
  name: {
    flex: 1,
  },
  remove: {
    fontSize: 15,
  },
});
