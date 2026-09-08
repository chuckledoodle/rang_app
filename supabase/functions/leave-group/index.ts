import { admin, handler, HttpError, json, removeMembership, requireUser, requireUuid } from "../_shared/lib.ts";

// Leave a group, or (creator only) remove another member.
// Body: { group_id, user_id? }. Returns { ok: true }.
// The removed member is told nothing; the group simply disappears for them.
Deno.serve(handler(async (body, req) => {
  const userId = await requireUser(req);
  const groupId = requireUuid(body.group_id, "group");

  let target = userId;
  if (typeof body.user_id === "string" && body.user_id !== userId) {
    target = requireUuid(body.user_id, "member");
    const { data: group } = await admin
      .from("groups")
      .select("creator_id")
      .eq("id", groupId)
      .maybeSingle();
    if (!group || group.creator_id !== userId) throw new HttpError(403, "Not allowed");
  }

  await removeMembership(groupId, target);
  return json({ ok: true });
}));
