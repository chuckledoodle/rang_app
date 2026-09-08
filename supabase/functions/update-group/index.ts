import {
  admin,
  handler,
  hashPhone,
  HttpError,
  json,
  normalizePhone,
  requireString,
  requireUser,
  requireUuid,
} from "../_shared/lib.ts";

// Creator only. Body: { group_id, name?, phone? }. Returns { ok: true }.
Deno.serve(handler(async (body, req) => {
  const userId = await requireUser(req);
  const groupId = requireUuid(body.group_id, "group");

  const { data: group } = await admin
    .from("groups")
    .select("creator_id")
    .eq("id", groupId)
    .maybeSingle();
  if (!group || group.creator_id !== userId) throw new HttpError(403, "Not allowed");

  const patch: Record<string, string> = {};
  if (body.name !== undefined) patch.name = requireString(body.name, "a name", 60);
  if (body.phone !== undefined) {
    const phone = normalizePhone(body.phone);
    patch.phone_e164 = phone;
    patch.phone_hash = await hashPhone(phone);
  }
  if (Object.keys(patch).length === 0) throw new HttpError(400, "Nothing to change");

  const { error } = await admin.from("groups").update(patch).eq("id", groupId);
  if (error) throw error;
  return json({ ok: true });
}));
