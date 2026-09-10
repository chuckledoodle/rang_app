import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";

import { CadenceStepper } from "@/components/CadenceStepper";
import { setCadence } from "@/lib/data";
import { errorMessage } from "@/lib/pb";
import { useApp } from "@/lib/store";
import { Body, Button, ErrorText, FormScreen } from "@/ui";

// The reminder cadence. A plain screen with one sentence and no default.
// Nothing here recommends, congratulates, or pressures.
export default function Cadence() {
  const router = useRouter();
  const { group, created } = useLocalSearchParams<{ group: string; created?: string }>();
  const { groups } = useApp();
  const groupName = groups.find((g) => g.id === group)?.name;

  const [days, setDays] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const membershipId = groups.find((g) => g.id === group)?.membership_id;
    if (!membershipId || days === null) return;
    setBusy(true);
    setError(null);
    try {
      await setCadence(membershipId, days);
      router.replace({ pathname: "/onboarding/notifications", params: { group, created } });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen
      footer={<Button title="Continue" onPress={submit} disabled={days === null || busy} />}
    >
      <CadenceStepper value={days} onChange={setDays} />
      {groups.length > 1 && groupName ? <Body muted>For {groupName}'s group</Body> : null}
      <Body muted>You can change this anytime</Body>
      <ErrorText>{error}</ErrorText>
    </FormScreen>
  );
}
