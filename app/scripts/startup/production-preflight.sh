#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  printf 'Error: Node.js and npm must be available in PATH.\n' >&2
  exit 1
fi

node_version="$(node -p 'process.versions.node')"
node_major="${node_version%%.*}"
if [[ "$node_major" != "22" ]]; then
  printf 'Error: this project requires Node.js 22.x (detected %s).\n' "$node_version" >&2
  exit 1
fi

if [[ ! -d node_modules ]]; then
  printf 'Dependencies are not installed. Install the committed lockfile with npm ci --legacy-peer-deps first.\n' >&2
  exit 1
fi

if [[ ! -f package-lock.json ]]; then
  printf 'Error: package-lock.json is required for production preflight.\n' >&2
  exit 1
fi

printf 'Running production readiness checks and Prisma migration status only. No deployment or migration is performed.\n'
NODE_ENV=production npm run production:preflight
NODE_ENV=production npm run db:migrate:status
