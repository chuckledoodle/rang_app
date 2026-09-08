import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";

import { CadenceStepper } from "@/components/CadenceStepper";
import { updateMembership } from "@/lib/data";
import { useApp } from "@/lib/store";
import { Body, Button, ErrorText, FormScreen } from "@/ui";

// The reminder cadence. A plain screen with one sentence and no default.
// Nothing here recommends, congratulates, or pressures.
export default function Cadence() {
  const router = useRouter();
  const { group, created } = useLocalSearchParams<{ group: string; created?: string }>();
  const { userId } = useApp();

  const [days, setDays] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!userId || days === null) return;
    setBusy(true);
    setError(null);
    try {
      await updateMembership(group, userId, { cadence_days: days });
      router.replace({ pathname: "/onboarding/notifications", params: { group, created } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen
      footer={<Button title="Continue" onPress={submit} disabled={days === null || busy} />}
    >
      <CadenceStepper value={days} onChange={setDays} />
      <Body muted>You can change this anytime</Body>
      <ErrorText>{error}</ErrorText>
    </FormScreen>
  );
}
