#!/usr/bin/env bash
# Sets up a fresh Ubuntu 24.04 server for ScoreAtlas: Docker, a firewall, the reading service, the website and HTTPS.
# Run once, as root, on the new server:
#   curl -fsSL https://raw.githubusercontent.com/GodIsGood-code/ScoreAtlas/main/server/setup.sh | bash -s atlas619.com
# Safe to run again. Afterwards the server keeps itself up to date (see update.sh).
set -euo pipefail

DOMAIN="${1:-atlas619.com}"
DIR=/opt/scoreatlas
REPO=https://github.com/GodIsGood-code/ScoreAtlas.git

echo "== ScoreAtlas server setup for $DOMAIN"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q ca-certificates curl git ufw unattended-upgrades

# Docker
if ! command -v docker >/dev/null; then curl -fsSL https://get.docker.com | sh; fi

# Firewall: only SSH and the web
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443 >/dev/null
ufw --force enable >/dev/null

# A swap file, so a very large score can't run the server out of memory
if [ ! -f /swapfile ]; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  echo "/swapfile none swap sw 0 0" >> /etc/fstab
fi

# Security updates install themselves
dpkg-reconfigure -f noninteractive unattended-upgrades >/dev/null || true

# The code
if [ -d "$DIR/.git" ]; then git -C "$DIR" pull -q --ff-only; else git clone -q "$REPO" "$DIR"; fi
cd "$DIR/server"
# Fit the reader to the server's memory: Audiveris needs about 3 GB per piece read at the same time
MEM_GB=$(( $(awk '/MemTotal/ {print $2}' /proc/meminfo) / 1048576 ))
if [ "$MEM_GB" -ge 7 ]; then WORKERS=2; HEAP=3g; elif [ "$MEM_GB" -ge 3 ]; then WORKERS=1; HEAP=2500m; else WORKERS=1; HEAP=1500m; fi
if [ ! -f .env ]; then
  printf 'DOMAIN=%s\nWORKERS=%s\nJAVA_OPTS=-Xmx%s -Djava.awt.headless=true\n' "$DOMAIN" "$WORKERS" "$HEAP" > .env
fi
echo "== ${MEM_GB} GB of memory: reading $(grep '^WORKERS=' .env | cut -d= -f2) piece(s) at a time"

# Keep up to date: every 15 minutes, take what's new on GitHub (the website shows at once; the reader is rebuilt
# only when its own files changed)
cat > /etc/cron.d/scoreatlas <<EOF
*/15 * * * * root $DIR/server/update.sh >> /var/log/scoreatlas-update.log 2>&1
EOF
chmod +x "$DIR/server/update.sh"

echo "== Building the reader (the first time takes 10 to 20 minutes)"
docker compose up -d --build

echo
echo "== Done. In a few minutes (once the domain points here):"
echo "   https://$DOMAIN                      the website"
echo "   https://api.$DOMAIN/v1/health         should say {\"ok\":true,...}"
