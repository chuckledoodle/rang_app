import { useRouter } from "expo-router";
import { useState } from "react";

import { PhoneField } from "@/components/PhoneField";
import { api } from "@/lib/api";
import { fromE164, toE164 } from "@/lib/phone";
import { errorMessage } from "@/lib/pb";
import { useApp } from "@/lib/store";
import { Body, Button, ErrorText, FormScreen, Heading } from "@/ui";

export default function GroupPhone() {
  const router = useRouter();
  const { currentGroup, refresh } = useApp();
  const initial = fromE164(currentGroup?.phone_e164 ?? "");
  const [country, setCountry] = useState(initial.country);
  const [national, setNational] = useState(initial.national);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const phone = toE164(country, national);

  async function save() {
    if (!currentGroup || !phone) return;
    setBusy(true);
    setError(null);
    try {
      await api.updateGroup(currentGroup.id, { phone });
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
      footer={<Button title="Save" onPress={save} disabled={!phone || busy} />}
    >
      <Heading>Phone number</Heading>
      <PhoneField
        country={country}
        national={national}
        onChangeCountry={setCountry}
        onChangeNational={setNational}
      />
      <Body muted>Anyone joining will need to enter this number.</Body>
      <ErrorText>{error}</ErrorText>
    </FormScreen>
  );
}
