import { useRouter } from "expo-router";
import { useState } from "react";

import { api } from "@/lib/api";
import { errorMessage } from "@/lib/pb";
import { useApp } from "@/lib/store";
import { Button, ErrorText, Field, FormScreen, Heading } from "@/ui";

export default function GroupName() {
  const router = useRouter();
  const { currentGroup, refresh } = useApp();
  const [name, setName] = useState(currentGroup?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!currentGroup) return;
    setBusy(true);
    setError(null);
    try {
      await api.updateGroup(currentGroup.id, { name: name.trim() });
      await refresh();
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen
      onBack={() => router.back()}
      footer={<Button title="Save" onPress={save} disabled={name.trim().length === 0 || busy} />}
    >
      <Heading>Who is this for?</Heading>
      <Field value={name} onChangeText={setName} autoCapitalize="words" autoFocus maxLength={60} />
      <ErrorText>{error}</ErrorText>
    </FormScreen>
  );
}
