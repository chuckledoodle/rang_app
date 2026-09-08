# Platform notes

Checked against Apple's documentation and the installed libraries on 2026-09-07,
before writing the native module. Kept here so the reasoning survives.

## Call observation (CallKit)

- `CXCallObserver` is available to any app: "any app can create a new
  CXCallObserver object to be notified of any calls activity on the system."
  No permission prompt, no entitlement. iOS 10+.
- `CXCall` exposes `uuid`, `isOutgoing`, `hasConnected`, `hasEnded`, `isOnHold`.
  Nothing else: no phone number, no duration, no history. The spec's limits are
  accurate. `hasConnected` also becomes true for voicemail.
- Apple's framework page carries no regional note, but Apple removed apps using
  CallKit from the China App Store in 2018 at the government's request, and
  that policy has not been reversed. Rang only observes calls, but it links the
  framework. Exclude China from availability in App Store Connect to be safe.

## Background execution after tapping the circle

- `beginBackgroundTask` gives "a finite amount of time"; the exact figure is not
  documented and in practice is around 30 seconds. `backgroundTimeRemaining`
  reports it, but only once the app is actually in the background (in the
  foreground it returns a huge value). The system calls the expiration handler
  before killing the app; every begin must be balanced with an end.
- The native module therefore: begins a task, watches for an outgoing call,
  resolves as soon as one appears, and otherwise resolves "not observed" when
  its own timer or the expiration handler fires. Either way it ends the task.
- Whether the app is actually backgrounded when a `tel:` call starts varies by
  iOS version and device state. The design does not depend on it: if the app
  stays in the foreground the observer fires there; if it is backgrounded the
  task keeps it alive long enough. In both cases the call begins within a
  second or two of the user confirming the call sheet.

## Notification actions from the lock screen

- `UNNotificationActionOptions.foreground` makes the app launch in the
  foreground. Without it (the default) the system delivers the response to
  the app in the background. expo-notifications' `EmitterModule` receives the
  response natively, stores it as the last response, and emits it to JS when a
  listener attaches. So a "Yes" tapped on the lock screen reaches JS without
  the app opening. The response also carries the group id in its data.
- Risk: this depends on JS booting during a background launch, which Expo does,
  but it has not been tested on a device yet. If it proves flaky, the fallback
  is to check `getLastNotificationResponseAsync` on the next real open.

## Sign in with Apple linking

- supabase-js 2.116 has `auth.linkIdentity({ provider: "apple", token })`, an
  overload that takes a native ID token and posts to the token endpoint with
  `link_identity: true`. It links the Apple identity to the currently signed in
  anonymous user; nothing is re-entered. Requires "Enable Manual Linking" in
  the project's auth settings (`enable_manual_linking` locally).
- If the Apple identity is already linked to another user (a reinstall that
  signed in with Apple before), linking fails. In that case the app signs in
  with the ID token instead, which restores the old account. The abandoned
  anonymous user is a ghost member at worst, which the creator can remove.

## Nothing here needs an App Store review exception

- Call observation: no permission, no special entitlement.
- Background task: standard API, no background mode.
- Notifications: the normal permission prompt, asked after the cadence screen.
- Photo library: uses the system picker; the usage string is set anyway.
- Sign in with Apple and account deletion: both present, as Apple requires.
- Apple's privacy manifest: Expo's packages ship their own; the app itself
  declares no tracking.
