#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

if ! command -v docker >/dev/null 2>&1; then
  printf 'Error: Docker is required but was not found in PATH.\n' >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  printf 'Docker is not running or is not accessible; there is no development database to stop.\n' >&2
  exit 1
fi

printf 'Stopping the development PostgreSQL container. The database volume is preserved.\n'
npm run db:dev:down
printf 'Development database stopped. Its data volume has not been deleted.\n'
