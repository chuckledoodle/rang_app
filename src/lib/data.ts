import { pb } from "./pb";

// The few direct record writes the client is allowed to make. Everything
// else goes through api.ts.

export async function updateProfile(
  userId: string,
  patch: Partial<{ name: string; reminder_time: string; utc_offset_minutes: number; timezone: string }>,
): Promise<void> {
  await pb.collection("users").update(userId, patch);
}

export async function setCadence(membershipId: string, cadenceDays: number | null): Promise<void> {
  await pb.collection("memberships").update(membershipId, { cadence_days: cadenceDays });
}

/** The join/start steps for this group are finished; never ask again. */
export async function markSetupComplete(membershipId: string): Promise<void> {
  await pb.collection("memberships").update(membershipId, { setup_complete: true });
}

export async function registerDevice(userId: string, token: string): Promise<void> {
  try {
    const existing = await pb.collection("devices").getFirstListItem(pb.filter("token = {:t}", { t: token }));
    if (existing.user !== userId) await pb.collection("devices").update(existing.id, { user: userId });
  } catch {
    await pb.collection("devices").create({ token, user: userId });
  }
}
