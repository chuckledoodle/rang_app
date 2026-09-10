import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";

import { PhoneField } from "@/components/PhoneField";
import { api } from "@/lib/api";
import { errorMessage, errorStatus } from "@/lib/pb";
import { defaultCountry, toE164, type Country } from "@/lib/phone";
import { useApp } from "@/lib/store";
import { Button, ErrorText, Field, FormScreen, Heading } from "@/ui";

const MISMATCH = "That didn't match. Check the number and code.";

// Join a group: the loved one's number plus the invite code.
// A universal link can prefill the code; the number is always typed.
export default function Join() {
  const router = useRouter();
  const { refresh } = useApp();
  const params = useLocalSearchParams<{ code?: string }>();

  const [country, setCountry] = useState<Country>(defaultCountry);
  const [national, setNational] = useState("");
  const [code, setCode] = useState(params.code?.replace(/\D/g, "").slice(0, 6) ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canPaste, setCanPaste] = useState(false);
  const [pasted, setPasted] = useState<string | null>(null);

  // Someone who installed from the invite page may have the code on the
  // clipboard. Only offer it; reading happens on their tap, with iOS's own
  // paste notice. Builds without the clipboard module simply don't offer it.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      import("expo-clipboard")
        .then((c) => c.hasStringAsync())
        .then((has) => !cancelled && setCanPaste(has))
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, []),
  );

  async function pasteCode() {
    try {
      const Clipboard = await import("expo-clipboard");
      const text = (await Clipboard.getStringAsync()).replace(/\D/g, "");
      if (/^[0-9]{6}$/.test(text)) {
        setCode(text);
        setPasted(text);
      }
    } catch {
      // nothing to paste
    }
  }

  const phone = toE164(country, national);
  const canSubmit = phone !== null && code.length === 6 && !busy;

  async function submit() {
    if (!phone) return;
    setBusy(true);
    setError(null);
    try {
      const { group_id } = await api.joinGroup(phone, code);
      await refresh();
      router.replace({ pathname: "/onboarding/name", params: { group: group_id } });
    } catch (e) {
      const status = errorStatus(e);
      setError(status === 409 ? errorMessage(e) : status >= 400 ? MISMATCH : errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen
      onBack={() => router.back()}
      footer={<Button title="Join" onPress={submit} disabled={!canSubmit} />}
    >
      <Heading>Join a group</Heading>
      <PhoneField
        country={country}
        national={national}
        onChangeCountry={setCountry}
        onChangeNational={setNational}
        autoFocus
      />
      <Field
        key={pasted ?? "typed"}
        value={code}
        onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))}
        placeholder="Invite code"
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        maxLength={6}
        onSubmitEditing={() => {
          if (canSubmit) submit();
        }}
      />
      {canPaste && code.length < 6 ? (
        <Button title="Paste code" kind="quiet" onPress={pasteCode} />
      ) : null}
      <ErrorText>{error}</ErrorText>
    </FormScreen>
  );
}
