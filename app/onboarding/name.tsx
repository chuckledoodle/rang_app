import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";

import { updateProfile } from "@/lib/data";
import { errorMessage } from "@/lib/pb";
import { useApp } from "@/lib/store";
import { Button, ErrorText, Field, FormScreen, Heading } from "@/ui";

// "What should the family call you?" Skipped when the name is already set,
// which is the case when joining a second group.
export default function Name() {
  const router = useRouter();
  const { group, created } = useLocalSearchParams<{ group: string; created?: string }>();
  const { userId, profile, refresh } = useApp();

  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const next = { pathname: "/onboarding/cadence", params: { group, created } } as const;

  if (profile && profile.name.trim().length > 0) return <Redirect href={next} />;

  async function submit() {
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      await updateProfile(userId, { name: name.trim() });
      await refresh();
      router.replace(next);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen
      footer={<Button title="Continue" onPress={submit} disabled={name.trim().length === 0 || busy} />}
    >
      <Heading>What should the family call you?</Heading>
      <Field
        value={name}
        onChangeText={setName}
        placeholder="Your name"
        autoCapitalize="words"
        autoFocus
        maxLength={60}
        onSubmitEditing={() => {
          if (name.trim()) submit();
        }}
      />
      <ErrorText>{error}</ErrorText>
    </FormScreen>
  );
}
