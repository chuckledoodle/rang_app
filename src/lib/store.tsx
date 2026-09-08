import * as SplashScreen from "expo-splash-screen";
import { AppState } from "react-native";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

import { isAppleLinked } from "./apple";
import { noteLaunch } from "./applePrompt";
import { fetchMyGroups, fetchProfile, updateProfile } from "./data";
import { registerPushToken } from "./push";
import {
  addOnboardedGroupId,
  getCurrentGroupId,
  getOnboardedGroupIds,
  setCurrentGroupId,
} from "./storage";
import { supabase } from "./supabase";
import { deviceTimezone } from "./time";
import type { MyGroup, Profile } from "./types";

// App-wide state: who I am, my groups, which one is showing.
// Loaded once at launch behind the splash screen, refreshed on demand.

type AppContextValue = {
  ready: boolean;
  userId: string | null;
  appleLinked: boolean;
  profile: Profile | null;
  groups: MyGroup[];
  currentGroup: MyGroup | null;
  onboardedGroupIds: Set<string>;
  refresh: () => Promise<void>;
  selectGroup: (id: string) => Promise<void>;
  finishOnboarding: (groupId: string) => Promise<void>;
};

const Context = createContext<AppContextValue | null>(null);

SplashScreen.preventAutoHideAsync().catch(() => {});

async function ensureSession(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    // A stored session for a user the server has since deleted is worthless.
    const { error } = await supabase.auth.getUser();
    if (!error) return data.session.user.id;
    await supabase.auth.signOut().catch(() => {});
  }
  const { data: signed, error } = await supabase.auth.signInAnonymously();
  if (error || !signed.user) throw error ?? new Error("Could not sign in");
  return signed.user.id;
}

export function AppProvider({ children }: PropsWithChildren) {
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [appleLinked, setAppleLinked] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [groups, setGroups] = useState<MyGroup[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [onboardedGroupIds, setOnboarded] = useState<Set<string>>(new Set());

  const load = useCallback(async (uid: string): Promise<number> => {
    const [p, g, stored, onboarded, session] = await Promise.all([
      fetchProfile(uid),
      fetchMyGroups(),
      getCurrentGroupId(),
      getOnboardedGroupIds(),
      supabase.auth.getSession(),
    ]);
    setAppleLinked(isAppleLinked(session.data.session?.user ?? null));
    const tz = deviceTimezone();
    if (p && p.timezone !== tz) {
      p.timezone = tz;
      updateProfile(uid, { timezone: tz }).catch(() => {});
    }
    setProfile(p);
    setGroups(g);
    setOnboarded(onboarded);
    const current = g.find((x) => x.id === stored)?.id ?? g[0]?.id ?? null;
    setCurrentId(current);
    if (current !== stored) await setCurrentGroupId(current);
    return g.length;
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const uid = await ensureSession();
        if (cancelled) return;
        setUserId(uid);
        const groupCount = await load(uid);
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
    await load(uid);
  }, [userId, load]);

  // Coming back to the foreground: pick up calls other members recorded.
  useEffect(() => {
    if (!ready || !userId) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh().catch(() => {});
    });
    return () => sub.remove();
  }, [ready, userId, refresh]);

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
      appleLinked,
      profile,
      groups,
      currentGroup: groups.find((g) => g.id === currentId) ?? null,
      onboardedGroupIds,
      refresh,
      selectGroup,
      finishOnboarding,
    }),
    [ready, userId, appleLinked, profile, groups, currentId, onboardedGroupIds, refresh, selectGroup, finishOnboarding],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
