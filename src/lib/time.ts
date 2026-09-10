// Reminder time is stored as "HH:MM", local to the user.

export function parseTime(value: string): { hour: number; minute: number } {
  const [h, m] = value.split(":").map((n) => Number(n));
  return { hour: Number.isFinite(h) ? h : 18, minute: Number.isFinite(m) ? m : 0 };
}

export function toTimeString(hour: number, minute: number): string {
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return `${hh}:${mm}`;
}

/** Minutes east of UTC right now, e.g. -240 for New York in summer. */
export function deviceUtcOffsetMinutes(): number {
  return -new Date().getTimezoneOffset();
}

/** PocketBase dates look like "2026-09-10 13:28:00.000Z"; make them parseable everywhere. */
export function parseServerDate(value: string): Date {
  return new Date(value.replace(" ", "T"));
}

/** "6:00 pm", "9:30 am". */
export function formatTime(value: string): string {
  const { hour, minute } = parseTime(value);
  const suffix = hour < 12 ? "am" : "pm";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}
