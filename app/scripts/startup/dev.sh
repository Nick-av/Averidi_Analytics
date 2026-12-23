#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

for command_name in node npm docker; do
  if ! command -v "$command_name" >/dev/null 2>&1; then
    printf 'Error: %s is required but was not found in PATH.\n' "$command_name" >&2
    exit 1
  fi
done

node_version="$(node -p 'process.versions.node')"
node_major="${node_version%%.*}"
if [[ "$node_major" != "22" ]]; then
  printf 'Error: this project requires Node.js 22.x (detected %s).\n' "$node_version" >&2
  printf 'If you use nvm, run: nvm install && nvm use\n' >&2
  exit 1
fi

if [[ ! -d node_modules ]]; then
  printf 'Dependencies are not installed. Run: npm ci --legacy-peer-deps\n' >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  printf 'Docker is not running or is not accessible. Start Docker, then retry.\n' >&2
  exit 1
fi

printf 'Starting Averidi development app. The npm predev hook starts PostgreSQL if needed.\n'
exec npm run dev
