import * as SplashScreen from "expo-splash-screen";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState } from "react-native";

import { api } from "./api";
import { noteLaunch } from "./applePrompt";
import { updateProfile } from "./data";
import { ensureSession } from "./pb";
import { fetchFileToken } from "./photos";
import { registerPushToken } from "./push";
import {
  addOnboardedGroupId,
  getCurrentGroupId,
  getOnboardedGroupIds,
  setCurrentGroupId,
} from "./storage";
import { deviceTimezone, deviceUtcOffsetMinutes } from "./time";
import type { MyGroup, Profile } from "./types";

// App-wide state: who I am, my groups, which one is showing.
// Loaded once at launch behind the splash screen, refreshed on demand and
// whenever the app returns to the foreground.

type AppContextValue = {
  ready: boolean;
  userId: string | null;
  profile: Profile | null;
  groups: MyGroup[];
  currentGroup: MyGroup | null;
  fileToken: string | null;
  onboardedGroupIds: Set<string>;
  refresh: () => Promise<void>;
  selectGroup: (id: string) => Promise<void>;
  finishOnboarding: (groupId: string) => Promise<void>;
};

const Context = createContext<AppContextValue | null>(null);

SplashScreen.preventAutoHideAsync().catch(() => {});

export function AppProvider({ children }: PropsWithChildren) {
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [groups, setGroups] = useState<MyGroup[]>([]);
  const [fileToken, setFileToken] = useState<string | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [onboardedGroupIds, setOnboarded] = useState<Set<string>>(new Set());

  const load = useCallback(async (): Promise<number> => {
    const [me, stored, onboarded] = await Promise.all([
      api.me(),
      getCurrentGroupId(),
      getOnboardedGroupIds(),
    ]);
    setUserId(me.user.id);
    setProfile(me.user);
    setGroups(me.groups);
    setOnboarded(onboarded);
    const current = me.groups.find((g) => g.id === stored)?.id ?? me.groups[0]?.id ?? null;
    setCurrentId(current);
    if (current !== stored) await setCurrentGroupId(current);

    // Keep the device's clock offset current for reminder delivery.
    const offset = deviceUtcOffsetMinutes();
    if (me.user.utc_offset_minutes !== offset) {
      updateProfile(me.user.id, { utc_offset_minutes: offset, timezone: deviceTimezone() }).catch(() => {});
    }
    if (me.groups.some((g) => g.members.some((m) => m.photo))) {
      fetchFileToken().then(setFileToken).catch(() => {});
    }
    return me.groups.length;
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const uid = await ensureSession();
        if (cancelled) return;
        setUserId(uid);
        const groupCount = await load();
        if (groupCount > 0) await noteLaunch();
        registerPushToken(uid).catch(() => {});
      } catch (e) {
        // Offline or backend down: show the welcome screen; reads retry later.
        console.warn("bootstrap failed", e);
      } finally {
        if (!cancelled) {
          setReady(true);
          SplashScreen.hideAsync().catch(() => {});
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const refresh = useCallback(async () => {
    const uid = await ensureSession();
    if (uid !== userId) setUserId(uid);
    await load();
  }, [userId, load]);

  // Coming back to the foreground: pick up calls other members recorded.
  useEffect(() => {
    if (!ready) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh().catch(() => {});
    });
    return () => sub.remove();
  }, [ready, refresh]);

  const selectGroup = useCallback(async (id: string) => {
    setCurrentId(id);
    await setCurrentGroupId(id);
  }, []);

  const finishOnboarding = useCallback(
    async (groupId: string) => {
      await addOnboardedGroupId(groupId);
      setOnboarded((prev) => new Set(prev).add(groupId));
      await selectGroup(groupId);
      await refresh();
    },
    [refresh, selectGroup],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      userId,
      profile,
      groups,
      currentGroup: groups.find((g) => g.id === currentId) ?? null,
      fileToken,
      onboardedGroupIds,
      refresh,
      selectGroup,
      finishOnboarding,
    }),
    [ready, userId, profile, groups, currentId, fileToken, onboardedGroupIds, refresh, selectGroup, finishOnboarding],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
