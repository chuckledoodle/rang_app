# Operating the backend

Set up 2026-09-10. Everything here is reproducible from the repo plus the
secrets in `~/.rang/` on Charlie's Mac (never committed).

## What runs where

| Piece | Where | Address |
|---|---|---|
| PocketBase (backend + SQLite database) | AWS Lightsail `rang-api`, Ubuntu 24.04, 1 GB, us-east-1a, static IP 52.201.13.157 | https://api.getrang.com |
| Nightly backups | S3 bucket `rang-backups-147467062783` (private, versioned) | 09:00 UTC daily, 14 kept |
| Uptime alarm | Route 53 health check on `/api/health` every 30 s; CloudWatch alarm `rang-api-down` → SNS topic `rang-alerts` → email | |
| Website | Cloudflare Pages from `web/` | https://getrang.com |
| DNS and domain | Cloudflare | |

## Files in ~/.rang (mode 600)

- `lightsail.pem` — SSH key for `ubuntu@api.getrang.com`
- `server.env` — server host, SSH key path, `RANG_PHONE_HASH_SECRET`, `RANG_JOB_SECRET`, PocketBase admin login
- `backups.env` — the backup bucket and the IAM user key that can only write to it
- `cloudflare.env` — DNS-scoped API token, zone and account ids

## Everyday commands

```sh
scripts/deploy-backend.sh       # push migrations + hooks + secrets, restart, health check
ssh -i ~/.rang/lightsail.pem ubuntu@api.getrang.com 'sudo journalctl -u pocketbase -n 100'   # logs
ssh -i ~/.rang/lightsail.pem ubuntu@api.getrang.com 'sudo systemctl restart pocketbase'
```

Admin dashboard: https://api.getrang.com/_/ (login in `server.env`). Backups are
under Settings → Backups; "Backup now" and restore live there too.

## Upgrading PocketBase

Change `PB_VERSION` in `infra/lightsail-user-data.sh`, then on the server
download the new zip into `/opt/pocketbase/bin` and restart. Read the release
notes first; migrations run automatically on start.

## If the server is lost

1. Create a new Lightsail instance from `infra/lightsail-user-data.sh`
   (run it over SSH with `sudo sh` if user-data did not apply), attach the
   static IP `rang-api-ip`, open ports 22/80/443.
2. `scripts/deploy-backend.sh` to install hooks, migrations and secrets.
3. Restore the latest backup from S3 through the admin dashboard
   (Settings → Backups → upload → restore). The secrets must match the
   originals or existing phone hashes will not match on join.

## Sign in with Apple

Configured 2026-09-10 on the `users` collection: provider `apple`, client ID
`com.charliegerard.rang`, client secret generated from the Apple key
`954H8365XW` (Team ID `9XERV27879`) by `~/.rang/apple-client-secret.mjs`.
**The secret expires 2027-03-09. Renew before then:**

```sh
node ~/.rang/apple-client-secret.mjs > ~/.rang/apple-secret.json
# then PATCH /api/collections/users with the new clientSecret (admin token), as in the session notes
```

## Notes

- The AWS CLI on the Mac uses `aws login` temporary credentials; rerun it
  before any AWS command after they expire.
