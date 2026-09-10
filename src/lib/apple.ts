import * as AppleAuthentication from "expo-apple-authentication";

import { updateProfile } from "./data";
import { dropCredentials, pb } from "./pb";

// Sign in with Apple exists for one reason: getting back in on a new phone.
// PocketBase links the Apple identity to the account that is signed in when
// the OAuth2 exchange happens, so nothing is re-entered. If the identity
// already belongs to an older install, PocketBase signs in as that account
// instead, restoring it.

export type AppleResult = "linked" | "restored" | "cancelled";

// PocketBase requires a redirect URL in the exchange; Apple ignores it for
// native (bundle-id) clients. Any stable https URL will do.
const REDIRECT_URL = "https://rang.invalid/apple";

export async function continueWithApple(currentName: string): Promise<AppleResult> {
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME],
    });
  } catch (e) {
    if ((e as { code?: string }).code === "ERR_REQUEST_CANCELED") return "cancelled";
    throw e;
  }
  const code = credential.authorizationCode;
  if (!code) throw new Error("Apple returned no authorization code");

  const before = pb.authStore.record?.id ?? null;
  const auth = await pb.collection("users").authWithOAuth2Code("apple", code, "", REDIRECT_URL);
  const after = auth.record.id;

  if (before && after !== before) {
    // An older account owned this Apple identity; we are now signed in as it.
    await dropCredentials();
    return "restored";
  }

  await prefillName(after, currentName, credential.fullName);
  return "linked";
}

/** If Apple gave us a name and none is set yet, use it. Otherwise keep theirs. */
async function prefillName(
  userId: string,
  currentName: string,
  fullName: AppleAuthentication.AppleAuthenticationFullName | null,
): Promise<void> {
  if (currentName.trim().length > 0) return;
  const name = [fullName?.givenName, fullName?.familyName].filter(Boolean).join(" ").trim();
  if (name) await updateProfile(userId, { name }).catch(() => {});
}
