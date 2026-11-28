#!/usr/bin/env bash
# Takes what's new on GitHub. Run every 15 minutes by cron (set up by setup.sh); safe to run by hand.
set -euo pipefail
cd /opt/scoreatlas
before=$(git rev-parse HEAD)
git fetch -q origin main
git reset -q --hard origin/main   # the server never has its own changes; server/.env isn't in git and stays
after=$(git rev-parse HEAD)
cd server
if [ "$before" != "$after" ] && ! git diff --quiet "$before" "$after" -- . ; then
  echo "$(date -Is) server files changed: rebuilding"
  docker compose up -d --build
  docker image prune -f >/dev/null
elif [ -z "$(docker compose ps -q reader)" ]; then
  docker compose up -d
fi
