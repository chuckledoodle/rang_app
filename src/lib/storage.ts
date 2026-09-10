import AsyncStorage from "@react-native-async-storage/async-storage";

// Small, device-local facts. Nothing here is a source of record.

const CURRENT_GROUP = "rang.currentGroupId";

export async function getCurrentGroupId(): Promise<string | null> {
  return AsyncStorage.getItem(CURRENT_GROUP);
}

export async function setCurrentGroupId(id: string | null): Promise<void> {
  if (id) await AsyncStorage.setItem(CURRENT_GROUP, id);
  else await AsyncStorage.removeItem(CURRENT_GROUP);
}

