import { useRouter } from "expo-router";
import { useState } from "react";

import { PhoneField } from "@/components/PhoneField";
import { api } from "@/lib/api";
import { defaultCountry, toE164, type Country } from "@/lib/phone";
import { errorMessage } from "@/lib/pb";
import { useApp } from "@/lib/store";
import { Button, ErrorText, Field, FormScreen, Heading } from "@/ui";

// Start a group: who it is for, and their number.
export default function Start() {
  const router = useRouter();
  const { refresh } = useApp();

  const [name, setName] = useState("");
  const [country, setCountry] = useState<Country>(defaultCountry);
  const [national, setNational] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const phone = toE164(country, national);
  const canSubmit = name.trim().length > 0 && phone !== null && !busy;

  async function submit() {
    if (!phone) return;
    setBusy(true);
    setError(null);
    try {
      const { group_id } = await api.createGroup(name.trim(), phone);
      await refresh();
      router.replace({ pathname: "/onboarding/name", params: { group: group_id, created: "1" } });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen
      onBack={() => router.back()}
      footer={<Button title="Continue" onPress={submit} disabled={!canSubmit} />}
    >
      <Heading>Start a group</Heading>
      <Field
        value={name}
        onChangeText={setName}
        placeholder="Who is this for? e.g. Grandma Jo"
        autoCapitalize="words"
        autoFocus
        maxLength={60}
      />
      <PhoneField
        country={country}
        national={national}
        onChangeCountry={setCountry}
        onChangeNational={setNational}
      />
      <ErrorText>{error}</ErrorText>
    </FormScreen>
  );
}
