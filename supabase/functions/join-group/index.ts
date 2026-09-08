import {
  admin,
  clientIp,
  handler,
  hashPhone,
  HttpError,
  json,
  normalizePhone,
  requireUser,
} from "../_shared/lib.ts";

// Join a group. Body: { phone, code }. Returns { group_id }.
//
// Every failure returns the same message and status, so nothing about the
// existence of a number or a code leaks. Limits:
//   - 5 attempts per device (anonymous user) per hour
//   - 20 failed attempts per group per day
//   - after 50 failed attempts on a group since its last rotation, the code
//     is silently replaced (see note_failed_join in the schema)

const MESSAGE = "That didn't match. Check the number and code.";
const DEVICE_LIMIT_PER_HOUR = 5;
const GROUP_FAILURES_PER_DAY = 20;

Deno.serve(handler(async (body, req) => {
  const userId = await requireUser(req);
  const ip = clientIp(req);

  const fail = async (groupId: string | null): Promise<never> => {
    await admin.from("join_attempts").insert({
      user_id: userId,
      ip,
      group_id: groupId,
      succeeded: false,
    });
    if (groupId) {
      const { error } = await admin.rpc("note_failed_join", { gid: groupId });
      if (error) console.error(error);
    }
    throw new HttpError(400, MESSAGE);
  };

  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count: deviceAttempts } = await admin
    .from("join_attempts")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", hourAgo);
  if ((deviceAttempts ?? 0) >= DEVICE_LIMIT_PER_HOUR) throw new HttpError(400, MESSAGE);

  const code = typeof body.code === "string" ? body.code.replace(/\D/g, "") : "";
  if (!/^[0-9]{6}$/.test(code)) return fail(null);

  let phone: string;
  try {
    phone = normalizePhone(body.phone);
  } catch {
    return fail(null);
  }

  const { data: group } = await admin
    .from("groups")
    .select("id, phone_hash")
    .eq("invite_code", code)
    .maybeSingle();
  if (!group) return fail(null);

  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count: groupFailures } = await admin
    .from("join_attempts")
    .select("*", { count: "exact", head: true })
    .eq("group_id", group.id)
    .eq("succeeded", false)
    .gte("created_at", dayAgo);
  if ((groupFailures ?? 0) >= GROUP_FAILURES_PER_DAY) return fail(group.id);

  if ((await hashPhone(phone)) !== group.phone_hash) return fail(group.id);

  // Joining a group you are already in is a no-op success.
  const { error } = await admin
    .from("memberships")
    .upsert({ group_id: group.id, user_id: userId }, { onConflict: "group_id,user_id", ignoreDuplicates: true });
  if (error) throw error;

  await admin.from("join_attempts").insert({
    user_id: userId,
    ip,
    group_id: group.id,
    succeeded: true,
  });

  return json({ group_id: group.id });
}));
