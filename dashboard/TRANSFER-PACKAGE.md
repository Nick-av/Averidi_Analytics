# Averidi Dashboard Applications — Transfer Package

Source repository: `Nick-av/Averidi-dashboard`  
Source branch: `dashboard_apps`  
Source commit: `ee56add0eb0df092a806f6e1b86c549f7cdabc13`  
Source Git tree: `c5732a92fd5ac49938a28c5a82904a27c8c7c92e`

This is a source snapshot of the dedicated Averidi Dashboard application repository. The repository extraction record identifies it as the standalone Dashboard project and states that website and Analyst source trees were not transferred into this repository. The application includes the hosted web application, PWA, and Windows/macOS desktop application, together with shared services, dependencies, database schema and migrations, configuration examples, scripts, tests, infrastructure examples, CI/release workflows, and supporting application documentation.

## Source preservation

- All 1,017 non-history tracked source files from the source commit are included unchanged.
- `src/engines/` is included unchanged; its 49 files were checked against the Git blob IDs in the source commit. No engine source was edited.
- The one excluded tracked file is `docs/history/averidi-dashboard.bundle` (503,130 bytes), a historical Git bundle, not application runtime or build input. The repository's current source snapshot and Git commit identity are recorded above.
- `.git` metadata is not included; this is a transferable source snapshot, not a clone with commit history.
- No real `.env` / `.env.local`, credentials, installed dependencies, or generated build outputs are included. `.env.example` is included.

## Included application areas

- `src/` — Next.js application, APIs, shared components, features, server services, workers, and dashboard engines.
- `desktop/` — Electron shell, local runtime/database/storage, licensing, backup and update components.
- `public/` — PWA and application assets.
- `prisma/`, `prisma.config.ts` — database schema and migrations.
- Root and desktop `package.json` / lockfiles — pinned dependencies.
- `scripts/`, `tests/`, `.github/workflows/`, `infrastructure/`, `contracts/`, `docs/` — application tooling, verification, release and integration support.

## Verification scope

The archive was rebuilt from the checked source snapshot, its contents were enumerated, engine blob hashes were checked against the source Git tree, and the ZIP integrity test was run. This packaging verification does not claim that a fresh install, full build, hosted deployment, or all desktop platform acceptance tests were rerun as part of this export.
