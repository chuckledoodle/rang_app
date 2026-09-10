import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Share } from "react-native";

import { api } from "@/lib/api";
import { InviteCode } from "@/components/InviteCode";
import { inviteMessage } from "@/lib/invite";
import { useApp } from "@/lib/store";
import { Body, Button, FormScreen, Heading } from "@/ui";

// The creator's invite code, shown once here and always in their settings.
export default function Invite() {
  const router = useRouter();
  const { group } = useLocalSearchParams<{ group: string }>();
  const { groups, finishOnboarding } = useApp();
  const [code, setCode] = useState<string | null>(null);

  const groupName = groups.find((g) => g.id === group)?.name ?? "";

  useEffect(() => {
    api
      .inviteCode(group)
      .then((r) => setCode(r.invite_code))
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
      <InviteCode code={code} />
      <Body muted>They'll need this code and {groupName ? `${groupName}'s` : "the"} phone number.</Body>
      <Body muted>You can find it again in settings.</Body>
    </FormScreen>
  );
}

