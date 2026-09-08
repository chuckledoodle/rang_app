import { admin, handler, HttpError, json } from "../_shared/lib.ts";

// Runs hourly (pg_cron → pg_net → here). Sends one push per due
// (member, group) pair through Expo's push service and records that it was
// sent. Protected by a shared secret, not a user token.
//
// Body: { dry_run?: boolean } — dry_run computes and marks without sending.

const JOB_SECRET = Deno.env.get("REMINDER_JOB_SECRET") ?? "";
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const CHUNK = 100;

type Due = { user_id: string; group_id: string; group_name: string; expo_push_token: string };

Deno.serve(handler(async (body, req) => {
  if (!JOB_SECRET || req.headers.get("x-job-secret") !== JOB_SECRET) {
    throw new HttpError(401, "Not allowed");
  }
  const dryRun = body.dry_run === true;

  const { data, error } = await admin.rpc("due_reminders");
  if (error) throw error;
  const due = (data ?? []) as Due[];

  const messages = due.map((d) => ({
    to: d.expo_push_token,
    body: `It's been a little while. Want to give ${d.group_name} a call?`,
    data: { kind: "reminder", groupId: d.group_id },
    sound: "default",
  }));

  const dead = new Set<string>();
  if (!dryRun) {
    for (let i = 0; i < messages.length; i += CHUNK) {
      const chunk = messages.slice(i, i + CHUNK);
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(chunk),
      });
      if (!res.ok) {
        console.error("expo push failed", res.status, await res.text());
        continue;
      }
      const { data: tickets } = (await res.json()) as {
        data?: { status: string; details?: { error?: string } }[];
      };
      tickets?.forEach((t, j) => {
        if (t.status === "error" && t.details?.error === "DeviceNotRegistered") {
          dead.add(chunk[j].to);
        }
      });
    }
  }

  // One membership may have several devices; mark each pair once.
  const pairs = [...new Map(due.map((d) => [`${d.user_id}:${d.group_id}`, d])).values()]
    .map((d) => ({ user_id: d.user_id, group_id: d.group_id }));
  if (pairs.length > 0) {
    const { error: markError } = await admin.rpc("mark_reminded", { pairs });
    if (markError) throw markError;
  }

  if (dead.size > 0) {
    await admin.from("devices").delete().in("expo_push_token", [...dead]);
  }

  await admin.rpc("prune_join_attempts");

  return json({ due: due.length, sent: dryRun ? 0 : messages.length, removed_devices: dead.size });
}));
