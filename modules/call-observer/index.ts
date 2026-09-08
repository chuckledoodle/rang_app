import { requireOptionalNativeModule } from "expo-modules-core";

// JS face of the native module. Absent in Expo Go, on Android, and in tests;
// every call degrades to "not observed" so the rest of the app keeps working.

type NativeCallObserver = {
  watchForOutgoingCall(maxSeconds: number): Promise<{ observed: boolean }>;
  cancelWatch(): Promise<void>;
  hasActiveCall(): boolean;
};

const native = requireOptionalNativeModule<NativeCallObserver>("CallObserver");

export const CallObserver = {
  available: native !== null,

  /** Resolves true once an outgoing call begins, false if none does in time. */
  async watchForOutgoingCall(maxSeconds = 45): Promise<boolean> {
    if (!native) return false;
    const { observed } = await native.watchForOutgoingCall(maxSeconds);
    return observed;
  },

  async cancelWatch(): Promise<void> {
    await native?.cancelWatch();
  },

  hasActiveCall(): boolean {
    return native?.hasActiveCall() ?? false;
  },
};
