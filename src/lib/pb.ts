import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import PocketBase, { AsyncAuthStore, ClientResponseError } from "pocketbase";

// The PocketBase client, with the session kept in the iOS keychain.
//
// There is no login screen. On first launch we create a user with a
// synthetic email and a random password, keep those credentials in the
// keychain, and sign in with them whenever the session token has expired.
// Sign in with Apple later attaches to this same account.

const url = process.env.EXPO_PUBLIC_POCKETBASE_URL;
if (!url) throw new Error("Set EXPO_PUBLIC_POCKETBASE_URL in .env");

const AUTH_KEY = "rang.pb.auth";
const CREDENTIALS_KEY = "rang.pb.credentials";

// The keychain is the home for these. If it is unavailable (an unsigned
// local build has no keychain entitlement) fall back to app storage so
// development still works; a real device build always has the keychain.
const secret = {
  async get(key: string): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return AsyncStorage.getItem(key);
    }
  },
  async set(key: string, value: string): Promise<void> {
    try {
      await SecureStore.setItemAsync(key, value);
    } catch {
      await AsyncStorage.setItem(key, value);
    }
  },
  async remove(key: string): Promise<void> {
    await SecureStore.deleteItemAsync(key).catch(() => {});
    await AsyncStorage.removeItem(key).catch(() => {});
  },
};

const authStore = new AsyncAuthStore({
  save: (serialized) => secret.set(AUTH_KEY, serialized),
  clear: () => secret.remove(AUTH_KEY),
  initial: secret.get(AUTH_KEY).then((v) => v ?? undefined),
});

export const pb = new PocketBase(url, authStore);
pb.autoCancellation(false);

type Credentials = { email: string; password: string };

function randomString(length: number): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = Crypto.getRandomBytes(length);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

async function loadCredentials(): Promise<Credentials | null> {
  const raw = await secret.get(CREDENTIALS_KEY);
  return raw ? (JSON.parse(raw) as Credentials) : null;
}

async function createAccount(): Promise<Credentials> {
  const creds = { email: `${randomString(24)}@anon.rang.invalid`, password: randomString(40) };
  await pb.collection("users").create({
    email: creds.email,
    password: creds.password,
    passwordConfirm: creds.password,
  });
  await secret.set(CREDENTIALS_KEY, JSON.stringify(creds));
  return creds;
}

/** Makes sure there is a signed-in user, creating one silently if needed. Returns its id. */
export async function ensureSession(): Promise<string> {
  // A stored token: confirm the server still knows this user.
  if (pb.authStore.isValid) {
    try {
      await pb.collection("users").authRefresh();
      return pb.authStore.record!.id;
    } catch (e) {
      if (!(e instanceof ClientResponseError) || (e.status !== 401 && e.status !== 403 && e.status !== 404)) {
        // Offline: keep using the stored session.
        if (pb.authStore.record) return pb.authStore.record.id;
      }
      pb.authStore.clear();
    }
  }
  // Stored credentials, or a brand-new account.
  let creds = await loadCredentials();
  if (creds) {
    try {
      await pb.collection("users").authWithPassword(creds.email, creds.password);
      return pb.authStore.record!.id;
    } catch (e) {
      if (!(e instanceof ClientResponseError) || e.status < 400 || e.status >= 500) throw e;
      // The account is gone (deleted elsewhere). Start over.
      await secret.remove(CREDENTIALS_KEY);
    }
  }
  creds = await createAccount();
  await pb.collection("users").authWithPassword(creds.email, creds.password);
  return pb.authStore.record!.id;
}

/** Forgets this device's session and credentials. Used after account deletion. */
export async function forgetSession(): Promise<void> {
  pb.authStore.clear();
  await secret.remove(CREDENTIALS_KEY);
}

/** Restoring an older account (Sign in with Apple on a new phone) replaces the stored credentials. */
export async function dropCredentials(): Promise<void> {
  await secret.remove(CREDENTIALS_KEY);
}

export const OFFLINE_MESSAGE = "Couldn't reach the server. Check your connection.";

/** A readable message for any error the client throws. */
export function errorMessage(e: unknown): string {
  if (e instanceof ClientResponseError) {
    if (e.status === 0) return OFFLINE_MESSAGE;
    const msg = e.response?.message;
    return typeof msg === "string" && msg ? msg : "Something went wrong";
  }
  return e instanceof Error ? e.message : "Something went wrong";
}

export function errorStatus(e: unknown): number {
  return e instanceof ClientResponseError ? e.status : 0;
}
