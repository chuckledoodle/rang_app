# App Store notes

What to enter, and what to say to review. Fill in once the accounts exist.

## Before the first TestFlight build

1. Apple Developer: register the bundle ID from `app.config.ts` with the
   **Sign in with Apple**, **Push Notifications**, and **Associated Domains**
   capabilities. EAS can do this for you on the first `eas build` if you let
   it manage credentials.
2. `eas init` in the repo, then put the project id in `app.config.ts` under
   `extra.eas.projectId`. Push tokens cannot be minted without it.
3. APNs key: `eas credentials` → iOS → push key, or let `eas build` create it.
4. Set the real domain in `app.config.ts` and the Team ID in the AASA file.
5. `eas build --profile development --platform ios` for a device build you
   can test call detection and lock-screen actions with. `--profile preview`
   for TestFlight-style internal distribution; `--profile production` for the
   store.

## App Store Connect

- Name: something like "Rang: Family Calls" (bare "Rang" is likely taken).
- Category: Lifestyle. Age rating: 4+.
- Availability: **exclude China mainland.** The app links CallKit to observe
  calls, and Apple removes CallKit apps from the China store.
- Privacy nutrition labels (Data linked to you): Name, Phone number (the
  loved one's), Photos, User ID. No tracking. Data used for app functionality
  only. Not used for advertising or analytics.
- Sign in with Apple: offered. Account deletion: in Settings.

## Review notes (paste into App Review Information)

> Rang helps a family call an elderly relative more regularly. The relative
> never uses the app; family members join a shared group for her.
>
> There is no login screen. The app creates an account silently on first
> launch with credentials it keeps in the keychain; Sign in with Apple is
> offered afterwards purely to recover the account on a new phone. Account
> deletion is in Settings.
>
> CallKit is used only to observe whether an outgoing call started after the
> user taps the call button, so we can time a "Did you get to talk to her?"
> question. The app never reads phone numbers, contacts, or call history.
>
> To test: tap Start a group, enter any name and a phone number you can
> answer, continue through name, reminder cadence, and notifications. Tap the
> circle to place a call. On return the app asks whether you spoke; Yes
> updates "Last call". Tap Settings to see the invite code; a second device
> can join with that code and the same phone number.

## Screenshots

Main screen with a photo background, the join screen, the cadence screen,
and settings. Six-and-a-half-inch and five-and-a-half-inch sizes are still
required for the listing.
