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

## Sign in with Apple linking (PocketBase)

- PocketBase's OAuth2 handler (`apis/record_auth_with_oauth2.go`) resolves an
  identity in this order: an existing external-auth link → the currently
  authenticated record of the same collection → a record with the same
  email → a new record. So calling `authWithOAuth2Code("apple", …)` while the
  silent account is signed in links Apple to it; an identity already linked to
  an older install signs in as that older account, restoring it. Nothing is
  re-entered either way.
- The native Apple sheet returns an authorization code; PocketBase exchanges
  it with Apple using the bundle ID as client ID and a client secret JWT
  generated from an Apple Services key. Whether Apple accepts the exchange
  with PocketBase's redirect URL parameter for a native client is the one
  thing that still needs a device test with real credentials.
- PocketBase has no anonymous accounts. First launch creates a user with a
  synthetic email and a random password, both kept in the iOS keychain.

## Nothing here needs an App Store review exception

- Call observation: no permission, no special entitlement.
- Background task: standard API, no background mode.
- Notifications: the normal permission prompt, asked after the cadence screen.
- Photo library: uses the system picker; the usage string is set anyway.
- Sign in with Apple and account deletion: both present, as Apple requires.
- Apple's privacy manifest: Expo's packages ship their own; the app itself
  declares no tracking.
