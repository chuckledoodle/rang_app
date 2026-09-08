import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { Section } from "@/components/Row";
import { api } from "@/lib/api";
import { fetchGroupMembers } from "@/lib/data";
import { useApp } from "@/lib/store";
import type { GroupMember } from "@/lib/types";
import { spacing, useTheme } from "@/theme";
import { Body, FormScreen, Heading } from "@/ui";

// Names only, in name order. The creator can remove someone; nobody else
// sees anything different, and the removed person is told nothing.
export default function Members() {
  const router = useRouter();
  const theme = useTheme();
  const { userId, currentGroup } = useApp();
  const [members, setMembers] = useState<GroupMember[]>([]);

  const groupId = currentGroup?.id;

  const load = useCallback(() => {
    if (!groupId) return;
    fetchGroupMembers(groupId).then(setMembers).catch(() => {});
  }, [groupId]);

  useEffect(load, [load]);

  function remove(member: GroupMember) {
    if (!groupId) return;
    const name = member.display_name || "this member";
    Alert.alert(`Remove ${name}?`, undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          await api.leaveGroup(groupId, member.user_id);
          load();
        },
      },
    ]);
  }

  return (
    <FormScreen onBack={() => router.back()}>
      <Heading>Members</Heading>
      <Section>
        {members.map((m) => (
          <View key={m.user_id} style={styles.row}>
            <Body style={styles.name}>{m.display_name || "Someone"}</Body>
            {currentGroup?.is_creator && m.user_id !== userId ? (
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
