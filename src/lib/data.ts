import { supabase } from "./supabase";
import type { GroupMember, MyGroup, Profile } from "./types";

// Reads and the few direct writes the client is allowed to make.

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, reminder_time, timezone")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchMyGroups(): Promise<MyGroup[]> {
  const { data, error } = await supabase.from("my_groups").select("*").order("name");
  if (error) throw error;
  return data ?? [];
}

export async function fetchGroupMembers(groupId: string): Promise<GroupMember[]> {
  const { data, error } = await supabase.rpc("group_members", { gid: groupId });
  if (error) throw error;
  return data ?? [];
}

export async function updateProfile(
  userId: string,
  patch: Partial<Pick<Profile, "display_name" | "reminder_time" | "timezone">>,
): Promise<void> {
  const { error } = await supabase.from("profiles").update(patch).eq("id", userId);
  if (error) throw error;
}

export async function updateMembership(
  groupId: string,
  userId: string,
  patch: { cadence_days?: number | null; photo_version?: number },
): Promise<void> {
  const { error } = await supabase
    .from("memberships")
    .update(patch)
    .match({ group_id: groupId, user_id: userId });
  if (error) throw error;
}

export async function recordCall(groupId: string): Promise<string> {
  const { data, error } = await supabase.rpc("record_call", { gid: groupId });
  if (error) throw error;
  return data as string;
}

export async function fetchInviteCode(
  groupId: string,
): Promise<{ invite_code: string; rotated: boolean } | null> {
  const { data, error } = await supabase.rpc("get_invite_code", { gid: groupId });
  if (error) throw error;
  return data?.[0] ?? null;
}

export async function markInviteCodeSeen(groupId: string): Promise<void> {
  const { error } = await supabase.rpc("mark_invite_code_seen", { gid: groupId });
  if (error) throw error;
}

export async function regenerateInviteCode(groupId: string): Promise<string> {
  const { data, error } = await supabase.rpc("regenerate_invite_code", { gid: groupId });
  if (error) throw error;
  return data as string;
}

export async function markCreatorNoticeSeen(groupId: string): Promise<void> {
  const { error } = await supabase.rpc("mark_creator_notice_seen", { gid: groupId });
  if (error) throw error;
}
