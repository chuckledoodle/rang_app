import {
  admin,
  handler,
  hashPhone,
  json,
  normalizePhone,
  requireString,
  requireUser,
} from "../_shared/lib.ts";

// Start a group. Body: { name, phone }. Returns { group_id, invite_code }.
// The caller becomes the creator and first member.
Deno.serve(handler(async (body, req) => {
  const userId = await requireUser(req);
  const name = requireString(body.name, "a name", 60);
  const phone = normalizePhone(body.phone);
  const phoneHash = await hashPhone(phone);

  const { data: code, error: codeError } = await admin.rpc("generate_invite_code");
  if (codeError) throw codeError;

  const { data: group, error: groupError } = await admin
    .from("groups")
    .insert({
      name,
      phone_e164: phone,
      phone_hash: phoneHash,
      invite_code: code,
      creator_id: userId,
    })
    .select("id")
    .single();
  if (groupError) throw groupError;

  const { error: memberError } = await admin
    .from("memberships")
    .insert({ group_id: group.id, user_id: userId });
  if (memberError) {
    await admin.from("groups").delete().eq("id", group.id);
    throw memberError;
  }

  return json({ group_id: group.id, invite_code: code });
}));
