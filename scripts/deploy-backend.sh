#!/bin/sh
# Deploys the PocketBase migrations, hooks and secrets to the server and
# restarts it. Idempotent; run after any change under pocketbase/.
#
#   scripts/deploy-backend.sh            # uses ~/.rang/server.env
#
# ~/.rang/server.env holds:
#   RANG_SERVER_HOST=api.getrang.com     # or the IP before DNS exists
#   RANG_SSH_KEY=~/.rang/lightsail.pem
#   RANG_PHONE_HASH_SECRET=...
#   RANG_JOB_SECRET=...
set -eu

ENV_FILE="${RANG_SERVER_ENV:-$HOME/.rang/server.env}"
# shellcheck disable=SC1090
. "$ENV_FILE"

SSH="ssh -i $RANG_SSH_KEY -o StrictHostKeyChecking=accept-new ubuntu@$RANG_SERVER_HOST"
cd "$(dirname "$0")/.."

echo "→ uploading migrations and hooks"
rsync -az --delete -e "ssh -i $RANG_SSH_KEY -o StrictHostKeyChecking=accept-new" \
  pocketbase/pb_migrations/ "ubuntu@$RANG_SERVER_HOST:/tmp/pb_migrations/"
rsync -az --delete -e "ssh -i $RANG_SSH_KEY -o StrictHostKeyChecking=accept-new" \
  pocketbase/pb_hooks/ "ubuntu@$RANG_SERVER_HOST:/tmp/pb_hooks/"

echo "→ installing and restarting"
$SSH "sudo rsync -a --delete /tmp/pb_migrations/ /opt/pocketbase/pb_migrations/ \
  && sudo rsync -a --delete /tmp/pb_hooks/ /opt/pocketbase/pb_hooks/ \
  && printf 'RANG_PHONE_HASH_SECRET=%s\nRANG_JOB_SECRET=%s\n' '$RANG_PHONE_HASH_SECRET' '$RANG_JOB_SECRET' | sudo tee /opt/pocketbase/.env >/dev/null \
  && sudo chown -R pocketbase:pocketbase /opt/pocketbase \
  && sudo chmod 600 /opt/pocketbase/.env \
  && sudo systemctl restart pocketbase \
  && sleep 2 && sudo systemctl is-active pocketbase"

echo "→ health"
curl -fsS "https://$RANG_SERVER_HOST/api/health" && echo
