// "Last call" copy. Group-wide, never says who.
// Kept free of imports so it can be unit tested in Node.

export function lastCallLine(lastCallAt: string | null, now: Date = new Date()): string {
  if (!lastCallAt) return "No calls yet";
  // Server dates look like "2026-09-10 13:28:00.000Z".
  const days = daysBetween(new Date(lastCallAt.replace(" ", "T")), now);
  if (days <= 0) return "Last call: today";
  if (days === 1) return "Last call: yesterday";
  return `Last call: ${days} days ago`;
}

/** Whole calendar days between two instants, in local time. */
export function daysBetween(from: Date, to: Date): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}
