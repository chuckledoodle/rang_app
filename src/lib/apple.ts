import * as AppleAuthentication from "expo-apple-authentication";
import type { User } from "@supabase/supabase-js";

import { updateProfile } from "./data";
import { supabase } from "./supabase";

// Sign in with Apple exists for one reason: getting back in on a new phone.
// It links the Apple identity to the anonymous account that already holds
// everything, so nothing is re-entered.

export function isAppleLinked(user: User | null): boolean {
  return user?.identities?.some((i) => i.provider === "apple") ?? false;
}

export type AppleResult = "linked" | "restored" | "cancelled";

/**
 * Runs the native Apple sheet, then links the identity to the current user.
 * If Apple says this identity already belongs to another account (an earlier
 * install), signs in as that account instead, restoring it.
 */
export async function continueWithApple(currentDisplayName: string): Promise<AppleResult> {
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME],
    });
  } catch (e) {
    if ((e as { code?: string }).code === "ERR_REQUEST_CANCELED") return "cancelled";
    throw e;
  }
  const token = credential.identityToken;
  if (!token) throw new Error("Apple returned no identity token");

  const { data, error } = await supabase.auth.linkIdentity({ provider: "apple", token });
  if (!error) {
    await prefillName(data.user?.id ?? null, currentDisplayName, credential.fullName);
    return "linked";
  }

  // Already linked to another account: sign in as that account instead.
  const { data: signedIn, error: signInError } = await supabase.auth.signInWithIdToken({
    provider: "apple",
    token,
  });
  if (signInError || !signedIn.user) throw signInError ?? new Error("Could not sign in with Apple");
  return "restored";
}

/** If Apple gave us a name and none is set yet, use it. Otherwise keep theirs. */
async function prefillName(
  userId: string | null,
  currentDisplayName: string,
  fullName: AppleAuthentication.AppleAuthenticationFullName | null,
): Promise<void> {
  if (!userId || currentDisplayName.trim().length > 0) return;
  const name = [fullName?.givenName, fullName?.familyName].filter(Boolean).join(" ").trim();
  if (name) await updateProfile(userId, { display_name: name }).catch(() => {});
}
