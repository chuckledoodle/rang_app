import Constants from "expo-constants";

// Invite links carry only the code. The phone number is never in a URL.

const domain: string = Constants.expoConfig?.extra?.universalLinkDomain ?? "";

export function inviteLink(code: string): string | null {
  return domain ? `https://${domain}/join/${code}` : null;
}

export function inviteMessage(groupName: string, code: string): string {
  const who = groupName || "our family";
  const link = inviteLink(code);
  const lines = [`Join me on Rang so we call ${who} more often.`, `Invite code: ${code}`];
  if (link) lines.push(link);
  return lines.join("\n");
}
