import { admin, handler, json, removeMembership, requireUser } from "../_shared/lib.ts";

// Delete the caller's account: photos, memberships, then the auth user.
// Profiles, devices, calls and join attempts cascade from the auth user.
// Leaving each group first lets the trigger hand off the creator role and
// delete groups that end up empty.
Deno.serve(handler(async (_body, req) => {
  const userId = await requireUser(req);

  const { data: memberships, error } = await admin
    .from("memberships")
    .select("group_id")
    .eq("user_id", userId);
  if (error) throw error;

  for (const m of memberships ?? []) {
    await removeMembership(m.group_id, userId);
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) throw deleteError;

  return json({ ok: true });
}));
