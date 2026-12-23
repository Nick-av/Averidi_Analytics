#!/usr/bin/env bash
# Build and deploy the staging website, using the service's EnvironmentFile,
# refusing to restart on an incomplete build, then waiting for readiness.
set -euo pipefail

APP=/opt/averidi/staging/app
ENV_FILE=/opt/averidi/staging/.env
SERVICE=averidi-staging.service
BASE=https://staging.averidi.com

echo "== build =="
systemd-run --wait --pipe --collect \
  --unit="averidi-staging-build-$(date +%s)" \
  --property="User=averidi-staging" \
  --property="Group=averidi-staging" \
  --property="WorkingDirectory=$APP" \
  --property="EnvironmentFile=$ENV_FILE" \
  /usr/bin/npm run build

test -f "$APP/.next/server/preview-props.json" || { echo "BUILD INCOMPLETE — not restarting"; exit 1; }
echo "BUILD_ID: $(cat "$APP/.next/BUILD_ID")"

echo "== restart =="
systemctl reset-failed "$SERVICE" || true
systemctl restart "$SERVICE"

echo "== wait =="
for i in $(seq 1 60); do
  curl -fsS -o /dev/null --max-time 2 "http://127.0.0.1:3001/" 2>/dev/null && { echo "up after ${i}s"; break; }
  sleep 1
  [ "$i" -eq 60 ] && { echo "NOT READY after 60s"; exit 1; }
done

echo "== smoke =="
for p in / /insights /affiliate /affiliate/apply /dashboard /llms.txt; do
  echo "$(curl -sS -o /dev/null -w '%{http_code}' --max-time 10 "$BASE$p" || echo 000)  $p"
done
