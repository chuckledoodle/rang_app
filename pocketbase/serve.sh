#!/bin/sh
# Runs PocketBase locally with Rang's migrations, hooks and secrets.
cd "$(dirname "$0")"
set -a; . ./.env; set +a
exec ./bin/pocketbase serve --dir pb_data --migrationsDir pb_migrations --hooksDir pb_hooks --http 127.0.0.1:8090 "$@"
