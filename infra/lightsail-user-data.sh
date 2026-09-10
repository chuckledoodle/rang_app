#!/bin/bash
# First-boot script for the PocketBase server on Lightsail (Ubuntu 24.04).
# Lightsail runs this with plain sh, so keep it POSIX. Installs PocketBase as a systemd service under a dedicated user, with its
# data on the instance disk and automatic https for the hostname below.
# Secrets are written by scripts/deploy-backend.sh, not here.
set -eu

PB_VERSION="0.40.3"
PB_HOST="api.getrang.com"

apt-get update -y
apt-get install -y unzip curl

id -u pocketbase >/dev/null 2>&1 || useradd --system --home /opt/pocketbase --shell /usr/sbin/nologin pocketbase
mkdir -p /opt/pocketbase/{bin,pb_data,pb_migrations,pb_hooks}

cd /tmp
curl -sL -o pb.zip "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_amd64.zip"
unzip -o pb.zip -d /opt/pocketbase/bin
rm -f pb.zip
chmod +x /opt/pocketbase/bin/pocketbase
# Let the binary bind ports 80 and 443 without running as root.
setcap 'cap_net_bind_service=+ep' /opt/pocketbase/bin/pocketbase

touch /opt/pocketbase/.env
chown -R pocketbase:pocketbase /opt/pocketbase
chmod 600 /opt/pocketbase/.env

cat > /etc/systemd/system/pocketbase.service <<EOF
[Unit]
Description=PocketBase (Rang)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=pocketbase
Group=pocketbase
WorkingDirectory=/opt/pocketbase
EnvironmentFile=/opt/pocketbase/.env
ExecStart=/opt/pocketbase/bin/pocketbase serve ${PB_HOST} --dir /opt/pocketbase/pb_data --migrationsDir /opt/pocketbase/pb_migrations --hooksDir /opt/pocketbase/pb_hooks --http 0.0.0.0:80 --https 0.0.0.0:443
Restart=always
RestartSec=5
LimitNOFILE=8192
AmbientCapabilities=CAP_NET_BIND_SERVICE

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable pocketbase
# Not started yet: the deploy script uploads migrations, hooks and secrets first.
