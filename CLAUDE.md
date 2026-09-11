# CLAUDE.md

## What this is

An iOS app that helps families call an elderly loved one more regularly. It started as an idea for my grandma. The loved one never touches the app; everything happens on the family's side. She just gets more calls.

Name: **Rang**. Past tense of ring; understated on purpose. Use `rang` as the package/project slug. App Store listing name can be longer (e.g. "Rang: Family Calls") since the bare word is likely taken; domain TBD (check rang.app, rang.family, getrang.com).

## Motivation and goals

- The loved one is likely not digitally connected. The app must require nothing of her. No account, no device, no awareness that anything changed.
- Families want to call more but forget. The app is a quiet, shared reminder mechanism.
- It must not become a scoreboard. Nobody should be able to tell who calls a lot and who calls a little, and nobody should feel judged or pressured.
- Feel: quiet, communal, familial. Like a photo on a mantelpiece, not a feed.
- Lightweight and low-feature on purpose. Resist adding things. No chat, no feed, no leaderboard, no streaks.
- Ease of use above almost everything. No login screen. Minimal steps. Minimal copy.

## Platform

iOS only for v1. Android is a later phase; keep the backend and JS platform-neutral, but do not build Android targets now.

---

## Feature spec

### Core

- No login screen. App opens straight to two choices: **Join a group** / **Start a group**.
- A group is dedicated to one loved one, identified by their phone number.
- Join a group by entering the loved one's phone number plus an invite code (or via invite link).
- Members see each other's names only. Nothing else about each other.
- Group name is set by the group creator. The field placeholder reads *Who is this for?*, so the group name is the person's name and is used as such throughout the app (prompts, notifications).
- Switch between groups from settings, and (added 2026-09-11) from a small dropdown in the top-left of the main screen that appears only when the member is in more than one group.
- Main screen: one large circle. Tapping it opens the iOS call prompt for the loved one's number (`tel:`).
- Under the circle: "Last call: N days ago". Group-wide timestamp only. Never shows who called.
- "We just talked" button (renamed 2026-09-11 from "I just called"), for calls made outside the app, calls she made to you, or when detection missed.
- Each member uploads one photo per group (replaceable). A slideshow of all members' photos plays as the main screen background. This is optional.
- It should not be visible who the group creator is. Creator-only actions (naming, removing members) appear only in the creator's own settings and are never labeled to others.

### Sign-in / identity

- On first launch, silently create an account for the user (no email, password, or phone of theirs; random credentials kept in the keychain). No UI for this.
- Join flow: phone number + code → name field ("What should the family call you?") → cadence screen → notification permission → into the group.
- Start flow: group name + phone number → creator gets an invite code and a shareable link. The invite code should be available for the duration of the group, only to the creator.
- Invite links: `https://<domain>/join/<CODE>`. Code only. Never put the phone number in the URL.
  - App installed: universal link opens the app with the code prefilled; user still enters the phone number.
  - App not installed: static web page shows the code in large text plus an App Store button; user enters the code manually after installing. (No deferred deep linking.)
- When a user enters the app for the second or third time after joining a group, show one screen, no headline (hoping to not burden them with this step right away):

  > If you ever get a new phone, this is how you'll get back in.
  > [ Continue with Apple ]
  > Maybe later

- Sign in with Apple links the Apple identity to the existing anonymous account. Nothing is re-entered. If Apple returns a name and none is set, prefill it; otherwise keep the name they typed.
- "Maybe later" re-prompts once, about two weeks later, then never again unprompted.
- Permanent settings row:

  > **Sign in with Apple**
  > So you can get back in if you ever switch phones

  After linking, the row becomes "Signed in with Apple" with no subtitle.
- Group creator can remove members (handles ghost members from unlinked reinstalls).
- In-app account deletion in settings: deletes the user, their photos, and their memberships. Apple requires this.

### Reminders and cadence

- Each member sets a personal reminder cadence in days. No default.
- **Reminder is personal:** it fires when days since *I* last had a confirmed call ≥ my cadence. Other members' calls do not affect it.
- Reminders repeat once per cadence period, not daily: at N, 2N, 3N days since the last confirmed call, until the user has one. "Remind me every 7 days" means exactly that.
- Only a confirmed call resets the clock. Attempts (no answer, voicemail, unanswered prompt) do not.
- Set once during the join flow so it's never silently unset. Everyone picks a number there; there is no "Off" option on that screen.
- Cadence screen design (important; this is where pressure would creep in):
  - The control is a first-person sentence with the number as a stepper: **Remind me every [ 7 ] days**
  - One line of copy under it: *You can change this anytime*
  - No preset is highlighted, recommended, or pre-selected.
  - Never use the words "goal," "commitment," "aim," or "should." Only "reminder."
  - Plain screen: no group photo, no member list, no loved one's name in a headline.
  - No feedback on submit. No "Great choice!", no checkmark animation. Just proceed.
- Request notification permission immediately after the cadence screen, not at launch. iOS only asks once.
- "Off" is available in settings only. Stepper quietly stops at ~365 with no error or explanatory copy.
- Cadence is never shown anywhere except the member's own settings.
- Backend records who made each call in order to compute personal gaps. This is never displayed to anyone.
- Reminder is a push notification from a scheduled backend job. Copy: *"It's been a little while. Want to give Grandma Jo a call?"*
- Possible later refinement (not v1): hold off the nudge if someone else called in the last day or so.

### Call detection

- Native iOS module (Expo Modules API, Swift) wrapping CallKit `CXCallObserver`. It watches for an outgoing call being placed and connected after the user taps the circle. No permission prompt is needed for this.
- When the circle is tapped: record `dialedAt` and immediately schedule the local notification ~30 minutes out (changed from 10 on 2026-09-11), before the app is backgrounded. Then start a background task (`beginBackgroundTask`) and use whatever time iOS grants (check `backgroundTimeRemaining`; typically tens of seconds, not a fixed 30) to watch for the call.
- If the observer sees an outgoing call start, keep the notification. If the background window closes with no call observed (the user cancelled the iOS call sheet), cancel the notification. "Connected" is useful when it arrives but not required; the observer's only hard job is noticing that a call began.
- On return to the app: inline prompt **"Did you get to talk to Grandma Jo?"** with buttons **Yes** / **No answer**. Answering cancels the pending notification.
- If they don't return: the local notification asks the same question with the same two action buttons, answerable from the lock screen without opening the app.
- Only a confirmed conversation is recorded: the user tapped **Yes**, or the manual "I just called" button. That is the only thing that moves the group's "Last call" timestamp or the user's personal reminder clock.
- **No answer** simply dismisses the question. Nothing is stored. Ignoring the question likewise stores nothing.
- Call detection therefore exists only to time the prompt well; it is not a source of record.
- Known limits: iOS never exposes the phone number, call history, or reliably the call end. "Connected" also fires for voicemail. The confirmation question exists because of this; the observer's job is only to make the question well-timed.
- The manual "I just called" button remains for calls made outside the app.

### Housekeeping behaviors

- Members can leave a group from settings on their own.
- If the creator leaves or deletes their account, the creator role passes silently to the longest-standing remaining member. Nobody is told except the new person with the creator role, when they next enter the app.
- Creator can edit the group name and the loved one's phone number from their settings.
- Members can change their own name and replace their photo from settings.
- Joining a second group skips the Sign in with Apple prompt if the user has already linked or already been shown it.
- Store each user's timezone (from the device). Reminder pushes are delivered only inside a local window of roughly 9 a.m. to 8 p.m.; if a reminder becomes due outside that window, hold it until the window opens. Pick a reasonable default time for this, and then users can adjust this in the group settings. So, a user's settings page should have a dropdown where they can select which group for that set of settings. Other settings are not on a per-group basis, like deleting one's account.

### Look

- Palette follows the icon: warm oat background (around `#F3EBDD`), terracotta accent (around `#B5573B`), near-black text. One accent color. No blues, no greens, no gradients.
- The loved one's name and the "Last call" line use a warm serif; everything else uses the system font.
- Generous whitespace. The main screen is the photo slideshow with the circle and one line of text over it; nothing else.
- Support dark mode: the same palette shifted, not a generic black theme.
- Minimum iOS 17.

### Phase two (do not build now)

- Home-screen and lock-screen widget (WidgetKit): current photo + "Last call: N days ago"; tap opens the group.
- Android client (min Android 8–9); Sign in with Google; optionally phone verification via Twilio; `assetlinks.json` alongside the AASA file.
- Crash reporting / analytics

---

## Tech stack

- **React Native with Expo** (managed workflow). EAS Build for TestFlight. Set `ios.associatedDomains` in `app.json` for universal links.
- **PocketBase** (decided 2026-09-10, replacing Supabase): one Go binary with SQLite, run on a small server we control. Collections with API rules and hidden fields; Rang's own routes, record hooks and the hourly reminder cron live in `pocketbase/pb_hooks` (JavaScript); the schema is a versioned JS migration. Accounts are created silently on first launch with a synthetic email and a random password kept in the iOS keychain; Sign in with Apple links to that account through PocketBase's OAuth2 code exchange. Photos are protected files served with short-lived tokens.
- **Expo push service** for notifications. `expo-notifications` for notification categories/action buttons. `expo-linking` for `tel:` and incoming universal links.
- **One native module** (Expo Modules API, Swift) for CallKit observation and the background task. Keep it as small as possible; everything else stays in JS.
- **Cloudflare Pages static site** at getrang.com: privacy policy, support page, `/join/:code` landing page, and `/.well-known/apple-app-site-association` served with a JSON content type and no redirect. The backend is at api.getrang.com; the domain and DNS are on Cloudflare.
- Phone numbers: the E.164 number is stored on the group (members need it to dial) plus a keyed hash used for join matching.
- No Twilio, no other SMS provider, for v1.

## Non-goals for v1

- Android
- Widgets
- Chat, comments, reactions, feeds, streaks, stats of any kind
- Multiple photos per person
- Any feature that reveals who called or how often
- Web app beyond the static Vercel pages

## How I'd like to work

- Read this file fully before proposing anything.
- Start by asking clarifying questions where the spec is ambiguous, then propose a build order (backend schema and RLS first, then join/start flows, then main screen, then call detection, then invite links and web).
- Small, reviewable steps. Commit after each working increment.
- Prefer the simplest implementation that matches the spec. When tempted to add a feature, don't; ask instead.
- Match the tone in all copy. Short, warm, plain. No exclamation points. No "Great!" No exhortation.
- Verify current `CXCallObserver` behavior and iOS background execution limits against Apple's documentation before implementing the native module, and tell me if anything in the spec conflicts with current platform behavior.
- Flag anything that would require an App Store review exception or a permission the spec didn't anticipate.

## Settled decisions

- **App name:** Rang (see top). Keep the display name in one config place.
- **App icon and launch screen:** rotary dial concept. The source is `icon.svg` in the repo root (1024×1024, full-bleed square; iOS applies its own corner mask). Warm oat background (`#F3EBDD`) and a terracotta mark (`#B5573B`): a thick arc of a rotary dial's ring, centered off the tile toward the lower-left so the dial runs off the edges, with three finger holes showing the background through them. Convert to PNG for Expo's `icon` field and let Expo generate variants. Launch screen is the plain oat background with nothing on it. This is a starting point; may be refined later.
- **Invite code:** 6 digits (0–9), generated randomly server-side (never sequential), unique per group, valid for the life of the group. Security comes from the server, not the length, and the following are required, not optional:
  - Validate joins only in an Edge Function; never expose codes or validation logic to the client.
  - Rate limit: about 5 join attempts per device per hour, and about 20 failed attempts per group per day.
  - After roughly 50 failed attempts on a group, silently invalidate its code and generate a new one; tell the creator on their next open ("Here's a new invite code"). Nobody else sees anything. The creator can also regenerate the code manually from settings.
  - One error message for every failure ("That didn't match. Check the number and code."). Never reveal whether the phone number exists.
  - Codes are not hashed; a plain unique index is fine since the phone number is the second factor.
- **Call outcomes:** strict. Only a confirmed "Yes" (or the manual "I just called" button) is recorded, and it is the only thing that moves the group's "Last call" timestamp or resets the user's personal reminder clock. No-answer and unanswered prompts store nothing. Reminders re-fire once per cadence period, so a failed attempt doesn't lead to daily nagging.
- **Photos:** standard iOS handling. Resize on-device to a sensible max (roughly 1500 px on the long edge), JPEG, a few hundred KB cap. Slideshow displays photos with aspect-fill and a soft crossfade; no cropping UI at upload.
- **Reminder time (2026-09-07):** one preferred time per user, account-wide, default 6:00 pm local, adjustable to any hour and minute in settings. This replaces the 9 a.m. to 8 p.m. window. The backend job runs hourly, so a push lands within the hour after the chosen time; that is accepted.
- **What is per-user vs per-group:** display name and reminder time are per-user. Cadence and photo are per-group. Settings has a group dropdown for the per-group items.
- **Onboarding:** the creator goes through the same name, cadence, and notification-permission screens as a joiner, then sees the invite code. Member names appear as a plain list in that group's settings and nowhere else.
- **Groups:** two groups may exist for the same phone number (the code disambiguates; blocking would reveal the number exists). When the last member leaves, the group and its photos are deleted. There is no "delete group" action for the creator. A removed member is told nothing; the group simply disappears, and if it was their only group they land on Join / Start.
- **Phone numbers:** country code picker defaulting to the device region, on both start and join. Primary market is the US. The E.164 number is stored in plain text on the group, readable only by members (needed to dial and for the creator to edit), plus a keyed hash used for join matching. Create and join always go through Edge Functions. Encrypting the number with an Edge Function-held key is a possible later hardening, not v1.
- **Sign in with Apple prompt:** shown on the second launch after joining a group, once more about two weeks later if they chose "Maybe later", then never unprompted.
- **Reminder clock** starts at join for a member who has not yet confirmed a call. Tapping a reminder push opens that group.
- **Main screen copy:** "No calls yet", "Last call: today", "Last call: yesterday", "Last call: N days ago".
- **Slideshow:** plain oat background with no photos, a static photo with one, 7 seconds per slide otherwise. Photos come from the library only, no camera.
- **Serif:** New York, the iOS system serif. Nothing bundled.
- **Bundle ID:** `com.charliegerard.rang`. **Domain:** getrang.com, registered on Cloudflare 2026-09-10; the server is api.getrang.com.
- **Repo layout:** Expo app at the repo root, with `pocketbase/` and `web/` alongside. No monorepo tooling.
- **Reinstalls:** the account credentials live in the iOS keychain, which survives an uninstall, so reinstalling on the same phone restores the same account without Sign in with Apple. Sign in with Apple is for a new phone. Ghost members can still appear after a device change without Apple; the creator can remove them.
- **Backend (2026-09-10):** PocketBase, chosen over Supabase for freedom from plan limits and auto-pausing and because the feature set is small enough for one binary. The trade is running a server ourselves. Timezones are handled as a UTC offset the app reports on each launch, so a DST change is off by an hour until the next open.

## Things I have to do outside the code

Tell me when you reach a step that needs one of these, and what exactly to enter.

- Apple Developer Program membership; bundle ID `com.<myname>.rang`; enable the Sign in with Apple and Push Notifications capabilities on it
- APNs key from the Apple developer portal (for Expo push)
- EAS project (`eas init`) so the app can mint Expo push tokens; its project id goes in `app.config.ts` under `extra.eas.projectId`
- A server for PocketBase (Fly.io or a small VPS with a persistent volume, or PocketHost), the two secrets in its environment, and in its admin UI the Apple OAuth2 provider (client ID = bundle ID, client secret generated from an Apple Services key; it expires every six months)
- An Apple "Sign in with Apple" key (.p8) from the developer portal, for the PocketBase Apple provider
- Xcode with the iOS platform installed (Settings > Components), for the simulator and for building to a device
- Cloudflare: the domain getrang.com (done 2026-09-10), an API token for DNS and Pages, and the Pages project
- App Store Connect record; later, screenshots, description, and the privacy questionnaire for the listing
