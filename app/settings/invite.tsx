import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Share, StyleSheet, Text } from "react-native";

import { fetchInviteCode, markInviteCodeSeen, regenerateInviteCode } from "@/lib/data";
import { inviteMessage } from "@/lib/invite";
import { useApp } from "@/lib/store";
import { spacing, useTheme } from "@/theme";
import { Body, Button, FormScreen, Heading } from "@/ui";

// Creator only. The code lasts for the life of the group unless replaced.
export default function InviteSettings() {
  const router = useRouter();
  const theme = useTheme();
  const { currentGroup } = useApp();
  const [code, setCode] = useState<string | null>(null);

  const groupId = currentGroup?.id;
  const groupName = currentGroup?.name ?? "";

  useEffect(() => {
    if (!groupId) return;
    fetchInviteCode(groupId)
      .then((r) => {
        setCode(r?.invite_code ?? null);
        if (r?.rotated) markInviteCodeSeen(groupId).catch(() => {});
      })
      .catch(() => setCode(null));
  }, [groupId]);

  async function share() {
    if (!code) return;
    await Share.share({ message: inviteMessage(groupName, code) });
  }

  function replace() {
    if (!groupId) return;
    Alert.alert("Make a new code?", "The current code will stop working.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "New code",
        onPress: async () => {
          try {
            setCode(await regenerateInviteCode(groupId));
          } catch {
            // Leave the old code showing.
          }
        },
      },
    ]);
  }

  return (
    <FormScreen
      onBack={() => router.back()}
      footer={
        <>
          <Button title="Share invite" onPress={share} disabled={!code} />
          <Button title="Make a new code" kind="quiet" onPress={replace} disabled={!code} />
        </>
      }
    >
      <Heading>Invite code</Heading>
      <Text style={[styles.code, { color: theme.text }]}>{code ?? " "}</Text>
      <Body muted>Anyone joining needs this code and {groupName ? `${groupName}'s` : "the"} phone number.</Body>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  code: {
    fontSize: 56,
    lineHeight: 64,
    letterSpacing: 6,
    fontVariant: ["tabular-nums"],
    marginVertical: spacing.md,
  },
});
