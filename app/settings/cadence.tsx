import { useRouter } from "expo-router";
import { useState } from "react";

import { CadenceStepper } from "@/components/CadenceStepper";
import { updateMembership } from "@/lib/data";
import { useApp } from "@/lib/store";
import { Body, Button, ErrorText, FormScreen } from "@/ui";

// Cadence for this group. "Off" lives here and only here.
export default function CadenceSettings() {
  const router = useRouter();
  const { userId, currentGroup, refresh } = useApp();
  const [days, setDays] = useState<number | null>(currentGroup?.cadence_days ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!userId || !currentGroup) return;
    setBusy(true);
    setError(null);
    try {
      await updateMembership(currentGroup.id, userId, { cadence_days: days });
      await refresh();
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen
      onBack={() => router.back()}
      footer={
        <>
          <Button title="Save" onPress={save} disabled={busy} />
          {days !== null ? (
            <Button title="Turn reminders off" kind="quiet" onPress={() => setDays(null)} />
          ) : null}
        </>
      }
    >
      <CadenceStepper value={days} onChange={setDays} />
      <Body muted>{days === null ? "Reminders are off for this group" : "You can change this anytime"}</Body>
      <ErrorText>{error}</ErrorText>
    </FormScreen>
  );
}
