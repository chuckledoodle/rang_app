import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Share, StyleSheet, Text } from "react-native";

import { fetchInviteCode } from "@/lib/data";
import { inviteMessage } from "@/lib/invite";
import { useApp } from "@/lib/store";
import { spacing, useTheme } from "@/theme";
import { Body, Button, FormScreen, Heading } from "@/ui";

// The creator's invite code, shown once here and always in their settings.
export default function Invite() {
  const router = useRouter();
  const theme = useTheme();
  const { group } = useLocalSearchParams<{ group: string }>();
  const { groups, finishOnboarding } = useApp();
  const [code, setCode] = useState<string | null>(null);

  const groupName = groups.find((g) => g.id === group)?.name ?? "";

  useEffect(() => {
    fetchInviteCode(group)
      .then((r) => setCode(r?.invite_code ?? null))
      .catch(() => setCode(null));
  }, [group]);

  async function share() {
    if (!code) return;
    await Share.share({ message: inviteMessage(groupName, code) });
  }

  async function done() {
    await finishOnboarding(group);
    router.replace("/group");
  }

  return (
    <FormScreen
      footer={
        <>
          <Button title="Share invite" onPress={share} disabled={!code} />
          <Button title="Done" kind="quiet" onPress={done} />
        </>
      }
    >
      <Heading>Invite the family</Heading>
      <Text style={[styles.code, { color: theme.text }]}>{code ?? " "}</Text>
      <Body muted>They'll need this code and {groupName ? `${groupName}'s` : "the"} phone number.</Body>
      <Body muted>You can find it again in settings.</Body>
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
