import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

// Shared helpers for every Edge Function.
//
// Every function verifies the caller itself (verify_jwt is off at the gateway)
// and does all writes with the service role, so no client ever needs write
// access to groups, memberships, or calls.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PHONE_HASH_SECRET = Deno.env.get("PHONE_HASH_SECRET") ?? "";

export const admin: SupabaseClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Wraps a handler: parses JSON, maps HttpError to a response, hides the rest. */
export function handler(
  fn: (body: Record<string, unknown>, req: Request) => Promise<Response>,
): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
    let body: Record<string, unknown> = {};
    try {
      const text = await req.text();
      body = text ? JSON.parse(text) : {};
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    try {
      return await fn(body, req);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Something went wrong" }, 500);
    }
  };
}

/** Verifies the caller's JWT and returns their user id. */
export async function requireUser(req: Request): Promise<string> {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) throw new HttpError(401, "Not signed in");
  const client = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new HttpError(401, "Not signed in");
  return data.user.id;
}

export function clientIp(req: Request): string | null {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip");
}

// ---------------------------------------------------------------------------
// Phone numbers
// ---------------------------------------------------------------------------

const E164 = /^\+[1-9][0-9]{6,14}$/;

/** Accepts an E.164 string, tolerating spaces, dashes, dots and parentheses. */
export function normalizePhone(input: unknown): string {
  if (typeof input !== "string") throw new HttpError(400, "Enter a phone number");
  const cleaned = input.replace(/[\s\-().]/g, "");
  if (!E164.test(cleaned)) throw new HttpError(400, "Enter a phone number with its country code");
  return cleaned;
}

/** HMAC-SHA256 of the E.164 number with a server-side secret, hex encoded. */
export async function hashPhone(e164: string): Promise<string> {
  if (!PHONE_HASH_SECRET) throw new Error("PHONE_HASH_SECRET is not set");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(PHONE_HASH_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(e164));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function requireString(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.trim().length > max) {
    throw new HttpError(400, `Enter ${field}`);
  }
  return value.trim();
}

export function requireUuid(value: unknown, field: string): string {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  ) {
    throw new HttpError(400, `Missing ${field}`);
  }
  return value;
}

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------

export const PHOTOS_BUCKET = "photos";

export function photoPath(groupId: string, userId: string): string {
  return `${groupId}/${userId}.jpg`;
}

/** Removes every object under a group's folder. Safe to call when empty. */
export async function removeGroupPhotos(groupId: string): Promise<void> {
  const { data } = await admin.storage.from(PHOTOS_BUCKET).list(groupId, { limit: 1000 });
  const names = (data ?? []).map((o) => `${groupId}/${o.name}`);
  if (names.length > 0) await admin.storage.from(PHOTOS_BUCKET).remove(names);
}

/** Removes one member from a group: their photo, then the membership row.
 *  The database trigger handles creator handoff and empty-group deletion. */
export async function removeMembership(groupId: string, userId: string): Promise<void> {
  await admin.storage.from(PHOTOS_BUCKET).remove([photoPath(groupId, userId)]);
  const { error } = await admin.from("memberships").delete().match({
    group_id: groupId,
    user_id: userId,
  });
  if (error) throw error;
  const { data: group } = await admin.from("groups").select("id").eq("id", groupId).maybeSingle();
  if (!group) await removeGroupPhotos(groupId);
}
