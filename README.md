# Rang

An iOS app that helps families call an elderly loved one more regularly. See `CLAUDE.md` for the full spec.

## Layout

- `supabase/` — Postgres schema, row-level security, Edge Functions, pgTAP tests
- `scripts/` — local test scripts
- Expo app at the repo root (coming in milestone 2)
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
