import { requireOptionalNativeModule } from "expo-modules-core";

// The clipboard module only exists in builds made after it was added.
// Everything that uses it checks here first, so an older build simply
// does without instead of crashing.

export const clipboardAvailable = requireOptionalNativeModule("ExpoClipboard") !== null;

export async function copyText(text: string): Promise<boolean> {
  if (!clipboardAvailable) return false;
  const Clipboard = await import("expo-clipboard");
  await Clipboard.setStringAsync(text);
  return true;
}

export async function clipboardHasText(): Promise<boolean> {
  if (!clipboardAvailable) return false;
  const Clipboard = await import("expo-clipboard");
  return Clipboard.hasStringAsync();
}

export async function readClipboardText(): Promise<string> {
  if (!clipboardAvailable) return "";
  const Clipboard = await import("expo-clipboard");
  return Clipboard.getStringAsync();
}
