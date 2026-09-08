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

## Reminders

Hourly `pg_cron` job → `pg_net` → the `send-reminders` Edge Function → Expo push.
Who is due is decided by `due_reminders()` in the reminders migration; the
rules are tested in `supabase/tests/reminders.test.sql`.

On the hosted project, after `supabase db push`, create the two Vault secrets
once (the migration's cron job reads them):

```sql
select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/send-reminders', 'reminder_job_url');
select vault.create_secret('<long random string>', 'reminder_job_secret');
```

and set the same string as the function secret:

```sh
supabase secrets set REMINDER_JOB_SECRET=<long random string> PHONE_HASH_SECRET=<another long random string>
```
