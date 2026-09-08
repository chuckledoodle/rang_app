# Rang

An iOS app that helps families call an elderly loved one more regularly. See `CLAUDE.md` for the full spec.

## Layout

- `supabase/` — Postgres schema, row-level security, Edge Functions, pgTAP tests
- `modules/call-observer/` — the one native module (Swift): notices whether an outgoing call began
- `docs/platform-notes.md` — what was verified against Apple's docs and why the design is what it is
- `scripts/` — local test scripts
- Expo app at the repo root: `app/` (expo-router screens), `src/` (theme, UI, lib), `app.config.ts` (the one place for name, bundle ID, domain)
- `web/` — static site: privacy, support, invite landing page (later)

## Backend, locally

Needs Docker and the Supabase CLI.

```sh
cp supabase/functions/.env.example supabase/functions/.env   # once
supabase start          # Postgres, auth, storage, Edge Functions
supabase test db        # pgTAP tests for the privacy rules
node scripts/test-backend.mjs   # end-to-end test of the Edge Functions
supabase db reset       # reapply migrations from scratch
```

## App, locally

Needs Xcode with an iOS simulator runtime installed (Xcode > Settings > Components).

```sh
cp .env.example .env   # once; points the app at the local Supabase stack
npm install
npm test               # type check plus unit tests
npx expo run:ios       # builds the dev client and opens the simulator
```

The app uses a native module later on, so Expo Go will not work; always use the dev client.
