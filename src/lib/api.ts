import { FunctionsHttpError } from "@supabase/supabase-js";

import { supabase } from "./supabase";

// Edge Function calls. Every write that touches groups or memberships goes
// through here; the client never writes those tables directly.

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export const OFFLINE_MESSAGE = "Couldn't reach the server. Check your connection.";

async function call<T>(name: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      let message = "Something went wrong";
      try {
        const json = await error.context.json();
        if (typeof json?.error === "string") message = json.error;
      } catch {
        // keep the generic message
      }
      throw new ApiError(message, error.context.status);
    }
    throw new ApiError(OFFLINE_MESSAGE, 0);
  }
  return data as T;
}

export const api = {
  createGroup: (name: string, phone: string) =>
    call<{ group_id: string; invite_code: string }>("create-group", { name, phone }),
  joinGroup: (phone: string, code: string) =>
    call<{ group_id: string }>("join-group", { phone, code }),
  leaveGroup: (groupId: string, userId?: string) =>
    call<{ ok: true }>("leave-group", { group_id: groupId, user_id: userId }),
  updateGroup: (groupId: string, patch: { name?: string; phone?: string }) =>
    call<{ ok: true }>("update-group", { group_id: groupId, ...patch }),
  deleteAccount: () => call<{ ok: true }>("delete-account"),
};
