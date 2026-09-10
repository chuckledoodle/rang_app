import Constants from "expo-constants";

// Invite links carry only the code. The phone number is never in a URL.

const domain: string = Constants.expoConfig?.extra?.universalLinkDomain ?? "";

export function inviteLink(code: string): string | null {
  return domain ? `https://${domain}/join/${code}` : null;
}

export function inviteMessage(groupName: string, code: string): string {
  const who = groupName || "the family";
  const link = inviteLink(code);
  const lines = [`I set up a group for ${who} on Rang. Here's the code if you'd like to join: ${code}`];
  if (link) lines.push(link);
  return lines.join("\n");
}
