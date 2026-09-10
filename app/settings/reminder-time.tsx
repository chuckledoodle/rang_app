import DateTimePicker from "@react-native-community/datetimepicker";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useColorScheme } from "react-native";

import { updateProfile } from "@/lib/data";
import { errorMessage } from "@/lib/pb";
import { useApp } from "@/lib/store";
import { parseTime, toTimeString } from "@/lib/time";
import { useTheme } from "@/theme";
import { Body, Button, ErrorText, FormScreen, Heading } from "@/ui";

// Account-wide. Reminders for every group arrive around this time.
export default function ReminderTime() {
  const router = useRouter();
  const theme = useTheme();
  const scheme = useColorScheme();
  const { userId, profile, refresh } = useApp();
  const initial = parseTime(profile?.reminder_time ?? "18:00");
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setHours(initial.hour, initial.minute, 0, 0);
    return d;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      await updateProfile(userId, { reminder_time: toTimeString(date.getHours(), date.getMinutes()) });
      await refresh();
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen onBack={() => router.back()} footer={<Button title="Save" onPress={save} disabled={busy} />}>
      <Heading>Reminder time</Heading>
      <Body muted>Reminders arrive around this time, on the days they're due.</Body>
      <DateTimePicker
        value={date}
        mode="time"
        display="spinner"
        minuteInterval={1}
        onChange={(_, d) => d && setDate(d)}
        textColor={theme.text}
        themeVariant={scheme === "dark" ? "dark" : "light"}
      />
      <ErrorText>{error}</ErrorText>
    </FormScreen>
  );
}
