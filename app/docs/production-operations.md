# Averidi production operations runbook

This runbook is the repository-side Phase 3 deployment contract. It does not contain production credentials and does not choose a hosting vendor.

## 1. Durable runtime

The current application is intentionally a stateful Node.js + PostgreSQL + protected-filesystem deployment.

Production must provide absolute durable paths:

- `DATABASE_URL=postgresql://averidi:<strong-password>@127.0.0.1:5432/averidi?schema=public`
- `UPLOAD_ROOT=/absolute/durable/path/uploads`
- `BACKUP_ROOT=/separate/absolute/durable/path/backups`

PostgreSQL must use durable database storage. The upload and local backup staging paths must be outside `public/`, and the backup root must not be nested inside the upload root or vice versa. Copy completed backups to separate/off-host storage.

Use `GET /api/health/live` for process liveness and `GET /api/health/ready` for configuration/database/storage readiness. The readiness response never returns credential values.

## 2. Averidi Dashboard route integration

The public website proxies `/dashboard/app/*` to the independent Dashboard Next.js service. The website's `DASHBOARD_UPSTREAM_URL` defaults to `http://127.0.0.1:3002`; keep this upstream private and reachable only from the website host. The Dashboard app's own `basePath` is `/dashboard/app`, so preserve that path when proxying.

Production must deploy the Dashboard as its own service on the production host (or on a private reachable service origin), not depend on the Codespace:
- Build and configure `Averidi-Dashboard-Applications` independently with its own `DASHBOARD_DATABASE_URL`, persistent storage, session secret, public origin, release mode, and provider settings.
- Run its web process on the configured upstream port (default `3002`), bound to loopback when co-located. Keep its database and storage separate from the main website and Analyst.
- Run the Dashboard background worker as a separately supervised process when its production features require it.
- Set `DASHBOARD_UPSTREAM_URL` in the main website's production environment if the Dashboard service is not at `http://127.0.0.1:3002`.
- Deploy/restart both supervised services through the established release procedure. Do not run a second unmanaged website process.

The website links for both **Open Averidi Dashboard** and **Open Dashboard to install** intentionally use the canonical `/dashboard/app/` path. Once the upstream service is deployed, the same-origin proxy serves signup, login, PWA assets and application requests under that path. If the upstream is stopped or misconfigured, fix the Dashboard service/upstream configuration; changing the links will not fix that infrastructure failure.

## 3. One-time production database baseline

The repository's historical migration SQL was created for SQLite. Before production initialization, generate and review one native PostgreSQL baseline from the complete current Prisma schema. The generator archives the SQLite migrations outside the active Prisma migration chain while preserving them in Git history and in `prisma/legacy-sqlite-migrations`.

Generate the PostgreSQL baseline once in the development branch and review the generated SQL:\n\n```bash\nnpm run db:baseline:generate:postgresql\n```\n\nCommit the generated baseline and archived legacy migrations. Then, on a new/empty production database only:

```bash
NODE_ENV=production \
ALLOW_PRODUCTION_BASELINE=BASELINE_EMPTY_DATABASE \
npm run db:baseline:production
```

The production command queries PostgreSQL, refuses a database containing application tables, requires exactly one reviewed PostgreSQL baseline migration, and applies it with `prisma migrate deploy`. After it succeeds, set `PRODUCTION_MIGRATION_BASELINED=true` in the production environment.

After that one-time baseline, never use `prisma db push` against production. Deploy subsequent committed migrations with:

```bash
npm run db:migrate:deploy
npm run db:migrate:status
```

## 4. Provider verification

The Admin → Billing & Production Readiness page can run a secret-safe provider verification. It checks:

- exactly one enabled Stripe webhook points to the canonical `/api/webhooks/stripe` URL, and the configured Analyst price exists, is active, recurring monthly and has a fixed amount when Analyst is enabled;
- deterministic Analyst intelligence is available without an external AI provider; when the optional self-hosted language enhancement is enabled, its loopback runtime is reachable and the configured local model is installed;
- the domain in `EMAIL_FROM` is verified with the configured email provider.

This check does not send a customer email. A real account-verification/password-reset email is still required in the deployed smoke test.

## 5. Preflight

Before exposing public production traffic:

```bash
NODE_ENV=production npm run production:preflight
npm run db:migrate:status
```

Preflight fails when the repository does not contain a committed `package-lock.json`, or when required configuration, durable runtime paths, database connectivity, writable protected/backup storage or external provider verification is not ready. Generate the lockfile with the repository's npm version and review it before launch; do not hand-author it.

## 6. Backups and restore

Create a consistent PostgreSQL custom-format dump plus protected-upload backup:

```bash
NODE_ENV=production npm run backup:production
```

The backup command uses PostgreSQL `pg_dump --format=custom`. It stores the database dump, protected uploads and SHA-256 manifest in a timestamped directory under `BACKUP_ROOT`. Symbolic links in protected storage are rejected.

Restore is intentionally guarded and must be run while the application is stopped:

```bash
NODE_ENV=production \
RESTORE_CONFIRM=RESTORE_AVERIDI \
npm run restore:production -- /absolute/path/to/backup-directory
```

The restore verifies all manifest checksums first and restores PostgreSQL with guarded `pg_restore` semantics and preserves the previous upload directory under a timestamped pre-restore path. Complete and record at least one restore test before customer data is accepted.

The Admin database-download button creates a consistent temporary PostgreSQL dump, but it is not a substitute for the scheduled database + protected-upload backup.

## 7. Cron scheduler

The deployed scheduler calls authenticated application routes. The repository includes a host-agnostic invoker:

```bash
npm run cron:invoke -- analyst
npm run cron:invoke -- retention
npm run cron:invoke -- monthly
npm run cron:invoke -- affiliate-commissions
npm run cron:invoke -- insights
```

The host scheduler supplies `NEXT_PUBLIC_URL` and `CRON_SECRET`. Schedule Analyst often enough to process queued model jobs and due summaries; schedule retention, monthly recovery and affiliate commission release at least daily. The affiliate release job calls `POST /api/cron/affiliate-commissions` and moves only commissions whose one-calendar-month holding period has matured from `PENDING` to `AVAILABLE`. The affiliate dashboard also performs a safe release pass when it loads, but that is a fallback—not the scheduled release mechanism. The application supports no cadence more frequent than the host can safely serialize.

Run the Insights scheduler at least every minute, or at the shortest reliable host cadence, so due article publications become public close to their configured publication time.
## 8. Legal launch gate

Production readiness requires reviewed values for:

- `LEGAL_CONTRACTING_ENTITY`
- `LEGAL_GOVERNING_LAW`
- `LEGAL_VENUE`

The Terms page publishes those configured values at runtime. They must come from the real business/legal setup; the repository deliberately does not invent them.

## 9. Security release gate

The launch candidate pins `next` and `eslint-config-next` to 16.4.6, with the matching `@next` runtime, ESLint plugin, and platform-specific SWC package versions in the committed lockfile. Next.js 16.4.5 contains the November 2026 security fixes; 16.4.6 is the subsequent patched-line release. Do not deploy an older 16.4.x candidate. Review current advisories again against the exact release candidate and its complete production dependency tree before setting `PRODUCTION_SECURITY_REVIEWED=true`.

The repository's dependency lock must remain synchronized with `package.json`. Use `npm ci` for the final reproducible install and retain the audit output for the exact candidate.

## 10. Evidence to retain

Record the deployment commit, production URL, migration status, provider-verification timestamp, backup path, restore-test date, cron results, Stripe test event, real transactional-email test and final build/test result. Phase 4 uses this evidence for the production simulation and merge gate.


## 11. Phase 4 merge evidence

After the production infrastructure above is configured, follow `docs/phase4-production-simulation.md`. The repository's `phase4:gate` is fail-closed and never performs the merge itself.
