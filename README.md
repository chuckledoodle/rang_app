# Rang

An iOS app that helps families call an elderly loved one more regularly. See `CLAUDE.md` for the full spec.

## Layout

- `pocketbase/` — the backend: schema migration, API routes, record hooks, the reminder cron (`pb_hooks`), and a local serve script
- `modules/call-observer/` — the one native module (Swift): notices whether an outgoing call began
- `docs/platform-notes.md` — what was verified against Apple's docs and why the design is what it is
- `scripts/` — local test scripts
- Expo app at the repo root: `app/` (expo-router screens), `src/` (theme, UI, lib), `app.config.ts` (the one place for name, bundle ID, domain)
- `web/` — static site on Cloudflare Pages at getrang.com: privacy, support, invite landing page

## Backend, locally

The backend is PocketBase, one binary. Download the macOS build once:

```sh
mkdir -p pocketbase/bin && cd pocketbase/bin && \
  curl -sL https://github.com/pocketbase/pocketbase/releases/download/v0.40.3/pocketbase_0.40.3_darwin_arm64.zip -o pb.zip && \
  unzip -o pb.zip && rm pb.zip && cd ../..
cp pocketbase/.env.example pocketbase/.env      # once
./pocketbase/bin/pocketbase superuser upsert admin@rang.local <password> --dir pocketbase/pb_data --migrationsDir pocketbase/pb_migrations
npm run backend            # serves on http://127.0.0.1:8090 (admin UI at /_/)
npm run test:backend       # end-to-end test of the API, against the running server
```

Migrations apply on start; hooks reload on save.

## App, locally

Needs Xcode with an iOS simulator runtime installed (Xcode > Settings > Components).

```sh
cp .env.example .env   # once; points the app at the local PocketBase server
npm install
npm test               # type check plus unit tests
npx expo run:ios       # builds the dev client and opens the simulator
```

The app uses a native module later on, so Expo Go will not work; always use the dev client.

## Reminders

A cron inside PocketBase runs every hour (`pocketbase/pb_hooks/rang_events.pb.js`)
and sends through Expo push. Who is due is decided by `isDue` in
`pocketbase/pb_hooks/rang_lib.js`, unit-tested in `scripts/unit/reminders.test.mjs`.
`POST /api/rang/reminders/run` with the job secret runs it on demand.

## Deploying the backend

Live at https://api.getrang.com on AWS Lightsail. `scripts/deploy-backend.sh`
pushes `pocketbase/pb_migrations` and `pb_hooks` plus the secrets and restarts
the service. Everything about the server, backups and alerts is in
`docs/ops.md`.
