import AsyncStorage from "@react-native-async-storage/async-storage";

// Small, device-local facts. Nothing here is a source of record.

const CURRENT_GROUP = "rang.currentGroupId";
const ONBOARDED = "rang.onboarded";

export async function getCurrentGroupId(): Promise<string | null> {
  return AsyncStorage.getItem(CURRENT_GROUP);
}

export async function setCurrentGroupId(id: string | null): Promise<void> {
  if (id) await AsyncStorage.setItem(CURRENT_GROUP, id);
  else await AsyncStorage.removeItem(CURRENT_GROUP);
}

/** Groups whose join or start flow this device has finished. */
export async function getOnboardedGroupIds(): Promise<Set<string>> {
  const raw = await AsyncStorage.getItem(ONBOARDED);
  try {
    return new Set<string>(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

export async function addOnboardedGroupId(id: string): Promise<void> {
  const ids = await getOnboardedGroupIds();
  ids.add(id);
  await AsyncStorage.setItem(ONBOARDED, JSON.stringify([...ids]));
}
