import { useRouter } from "expo-router";
import { useState } from "react";

import { updateProfile } from "@/lib/data";
import { errorMessage } from "@/lib/pb";
import { useApp } from "@/lib/store";
import { Button, ErrorText, Field, FormScreen, Heading } from "@/ui";

export default function YourName() {
  const router = useRouter();
  const { userId, profile, refresh } = useApp();
  const [name, setName] = useState(profile?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      await updateProfile(userId, { name: name.trim() });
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
      <Heading>Your name</Heading>
      <Field value={name} onChangeText={setName} autoCapitalize="words" autoFocus maxLength={60} />
      <ErrorText>{error}</ErrorText>
    </FormScreen>
  );
}
