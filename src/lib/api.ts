import { pb } from "./pb";
import type { Me } from "./types";

// Rang's own routes (pocketbase/pb_hooks/rang_api.pb.js). Every write that
// touches groups, memberships or calls goes through here.

function send<T>(path: string, method: "GET" | "POST" | "PATCH" | "DELETE", body?: unknown): Promise<T> {
  return pb.send<T>(path, { method, body });
}

export const api = {
  me: () => send<Me>("/api/rang/me", "GET"),
  createGroup: (name: string, phone: string) =>
    send<{ group_id: string; invite_code: string }>("/api/rang/groups", "POST", { name, phone }),
  joinGroup: (phone: string, code: string) =>
    send<{ group_id: string }>("/api/rang/join", "POST", { phone, code }),
  leaveGroup: (groupId: string, userId?: string) =>
    send<{ ok: true }>("/api/rang/leave", "POST", { group_id: groupId, user_id: userId }),
  updateGroup: (groupId: string, patch: { name?: string; phone?: string }) =>
    send<{ ok: true }>(`/api/rang/groups/${groupId}`, "PATCH", patch),
  deleteAccount: () => send<{ ok: true }>("/api/rang/account", "DELETE"),
  recordCall: (groupId: string) =>
    send<{ called_at: string }>("/api/rang/calls", "POST", { group_id: groupId }),
  inviteCode: (groupId: string) =>
    send<{ invite_code: string; rotated: boolean }>(`/api/rang/groups/${groupId}/invite`, "GET"),
  markInviteCodeSeen: (groupId: string) =>
    send<{ ok: true }>(`/api/rang/groups/${groupId}/invite/seen`, "POST"),
  regenerateInviteCode: (groupId: string) =>
    send<{ invite_code: string }>(`/api/rang/groups/${groupId}/invite/regenerate`, "POST"),
  markCreatorNoticeSeen: (groupId: string) =>
    send<{ ok: true }>(`/api/rang/groups/${groupId}/creator-notice-seen`, "POST"),
};
