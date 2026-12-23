# Averidi — Business Data & Analytics

Averidi is a business data and analytics service platform for small and mid-sized businesses. The application combines a public service website with ordering, secure customer workspaces, payments, project delivery and administration.

Canonical production URL: `https://www.averidi.com/`

## Customer flow

Service → order details (including optional initial data upload) → order created → secure guest access → Stripe Checkout → payment confirmation → project workspace → data upload/review → delivery/revision/approval.

The order lifecycle is explicit:

- DATA_REQUIRED — order exists and required data has not been uploaded yet.
- DATA_REVIEW — data has been uploaded and is ready for review. Payment is tracked separately and does not depend on data availability.
- ANALYSIS / QUALITY_REVIEW / DELIVERED / REVISION_REQUESTED / COMPLETED — downstream project states.

## Run locally

### One-time setup (new Codespace or fresh checkout)

The repository supports Node.js 22.x. The `.nvmrc` file pins the supported major version.

```bash
nvm install
nvm use
npm ci --legacy-peer-deps
npm run db:dev:setup
```

The database setup command starts PostgreSQL 17, applies the committed Prisma migrations and seeds the local development database. Run it once for a fresh database, or when you intentionally need to apply new local migrations and seed data. **Do not use the database reset command unless you intend to delete the local development database volume.**

### Normal development start

```bash
bash scripts/startup/dev.sh
```

This checks Node.js 22, installed dependencies and Docker availability, then starts the app. The existing npm `predev` hook starts the PostgreSQL container if it is not already running. It does not reset, migrate or reseed the database. Open `/order/sales-analysis`.

Stop the foreground Next.js process with `Ctrl+C`. Then stop the development database container, while preserving its data volume, with:

```bash
bash scripts/startup/dev-stop.sh
```

The equivalent npm commands remain available: `npm run dev`, `npm run db:dev:up` and `npm run db:dev:down`.

For local admin browser testing, use `admin@averidi.local` with password `averidi-local-admin`. These credentials are development-only; deployed environments must supply separate admin credentials and signing secrets.

## Production operations

Production is a stateful Node.js + PostgreSQL + protected-filesystem deployment. The current host uses its existing systemd service to supervise the application; **do not start a second unmanaged `npm start` process on that host**.

Before a release, run the readiness check in the same environment that supplies the production configuration:

```bash
bash scripts/startup/production-preflight.sh
```

This runs the existing production preflight and Prisma migration-status check. It does not build, deploy, start/restart the service, or apply migrations. Resolve any failed readiness checks before deployment.

For a local production-mode build check, use:

```bash
npm run build
```

The application start command remains `npm start` for a process supervisor or a deliberately managed standalone run. On the production host, use the established release and systemd deployment procedure documented in `docs/production-operations.md`; do not bypass it with a manual foreground start.

## Configuration

Local development uses the PostgreSQL 17 service in `compose.dev.yml`; `.env.development` supplies its non-secret local Prisma connection automatically. Set DATABASE_URL to the deployed PostgreSQL connection URL and NEXT_PUBLIC_URL to `https://www.averidi.com` in production.

Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET for payments. Configure one canonical Stripe webhook endpoint at `/api/webhooks/stripe`. The webhook is authoritative for payment and subscription state changes.

Set RESEND_API_KEY and EMAIL_FROM for account verification, password reset, NDA delivery and operational notifications. Production signup is intentionally unavailable when transactional email is not configured.

Set ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_TOKEN and CRON_SECRET. Production requires strong ADMIN_TOKEN and CRON_SECRET values of at least 32 characters and an admin password of at least 12 characters.

Set UPLOAD_ROOT to a persistent directory outside the public web root. UPLOAD_ROOT is the protected upload directory itself; order files are stored below `UPLOAD_ROOT/<orderId>`.

### Averidi Analyst

Averidi Analyst is a standalone monthly software subscription. It is commercially and technically separate from the human-led Monthly Analytics service and from all one-time professional services. The subscription price is controlled by the recurring Stripe price referenced by `STRIPE_ANALYST_PRICE_ID`; the repository does not invent or duplicate a launch price.

In production, enable the product with `ANALYST_ENABLED=true` and `STRIPE_ANALYST_PRICE_ID`. Local development may exercise an admin `FORCE_ENABLED` entitlement without configuring a real Stripe subscription or price; this bypass does not relax production billing readiness. Before production enablement, explicitly choose and configure the bounded entitlements `ANALYST_MONTHLY_QUESTION_LIMIT`, `ANALYST_MONTHLY_MODEL_RUN_LIMIT`, `ANALYST_DATASET_LIMIT` and `ANALYST_SOURCE_LIMIT`. Production language understanding uses DeepInfra `Qwen/Qwen3-32B` through the approved server-side API configuration. Local development may continue to use the loopback-only Ollama configuration. Deterministic planning and interpretation remain available as the governed fallback.

The customer workflow is autonomous: upload a supported CSV/XLSX file, or configure an authenticated inbound JSON source. Analyst preserves the supplied source, creates a protected analytical copy, flags exact duplicate rows without deleting them, normalizes safe/common scalar formats, preserves ambiguous day/month date strings rather than guessing, profiles missingness and numeric outliers, and records its transformations. It does not silently impute missing business values or delete statistical outliers. The semantic layer is inferred automatically from prepared fields; missing fields from a newer schema are deactivated so stale metrics cannot remain approved. Admin semantic controls are exceptional overrides, not a normal customer gate.

The deterministic analytics engine performs all arithmetic against prepared data. Averidi's deterministic planner handles supported business questions directly; the configured language model may propose a bounded plan using approved field definitions, but application validation rejects invented fields and unsupported operations before execution. Result explanations are generated from verified server-calculated evidence rather than model-generated numbers. Supported deterministic operations include summaries, aggregation, grouping, period comparison, distributions, correlation and contribution/driver analysis. The customer can also use an opinionated Business Overview, goals, saved insights, threshold alerts, scheduled summaries, anomaly detection, forecasts and scenarios.

Forecasting compares bounded methods (naive, linear trend, three-period moving average and seasonal naive when enough history exists) using recent rolling holdout error, then stores the selected method, evidence and uncertainty range. Anomaly detection uses robust median/MAD statistics with a documented standard-deviation fallback and labels histories under 12 periods as preliminary.

Predictive modeling is an autonomous, bounded structured-data workflow. The customer chooses the business outcome, not an algorithm. Analyst detects regression versus two-class classification (including non-0/1 numeric labels), validates usable rows/classes, applies both name-based and data-driven leakage/identifier safeguards, derives bounded numeric/date/categorical features, compares a baseline with candidate regularized linear/logistic, Random Forest and gradient-boosting models, and evaluates once on an untouched final holdout. When a reliable prepared date field exists, validation is forward/time-ordered and the newest 20% of usable observations are held out; otherwise bounded tabular validation is used. Modeling is limited to 5,000 deterministically sampled source rows and 120 engineered features, and customer requests enqueue isolated model jobs processed by the authenticated Analyst cron rather than training synchronously in the interactive API. A model is not recommended when candidates fail robustness/baseline checks. Model cards retain feature provenance, exclusions, candidate evaluations, selection rule, holdout metrics, business-readable explanation and limitations. Each model uses one selected prepared dataset only; Analyst does not autonomously join separate datasets. These models identify historical predictive relationships; they are not causal claims or production scoring deployments.

Live-source secrets are random, shown only at creation/rotation and stored only as SHA-256 hashes. Payloads use `{"rows":[{"field":"value"}]}`, are limited to 5 MB, 50,000 rows and 100 columns, and require `Authorization: Bearer <source-secret>`, `Content-Type: application/json` and an 8–200 character `Idempotency-Key`. Each delivery is a complete dataset snapshot. It is prepared and semantically modeled automatically; schema evolution is versioned and stale fields are deactivated rather than requiring a customer to map columns.

Standalone Analyst workspace data is scheduled for deletion 90 days after the Analyst subscription ends unless the subscription is reactivated first. Source files, prepared copies and derived workspace records follow that lifecycle. The XLSX ingestion dependency remains the security-hardened `exceljs-hardened` fork.

The active Prisma migration history starts from the reviewed native PostgreSQL baseline `20260930050000_postgresql_baseline`. The former SQLite migrations are retained under `prisma/legacy-sqlite-migrations` for historical traceability only and are not replayed by Prisma. Production initialization and operations are defined in `docs/production-operations.md`. The one-time empty production database baseline is guarded by `npm run db:baseline:production`; after that, production changes use committed Prisma migrations with `npm run db:migrate:deploy`, never ad-hoc `prisma db push`.

Custom vendor OAuth, data warehouses, large pipelines, production model serving, real-time scoring and substantial integration engineering remain outside the standard Analyst subscription and can be handled separately where appropriate.

### Hosting requirement

The production architecture uses PostgreSQL plus local protected file storage. On the initial stateful VM deployment, PostgreSQL and the application may run on the same host, but the database must use durable storage and backups must be copied off-host. UPLOAD_ROOT must remain persistent and protected. Do not deploy the protected-file configuration unchanged to an ephemeral/serverless filesystem.

The admin Billing & Production Readiness page exposes secret-safe configuration checks, runtime/provider verification and a consistent PostgreSQL dump. Scheduled production backups use `npm run backup:production` to capture the PostgreSQL database and protected uploads together with checksum evidence; `npm run restore:production` verifies that evidence before a guarded restore. Health endpoints are available at `/api/health/live` and `/api/health/ready`.

## File handling

Initial and workspace uploads share one server-side policy. The system enforces:

- service-configured allowed extensions;
- service-configured per-file size limits;
- maximum 10 files per order;
- maximum 100 MB total per order;
- basic file-signature validation for PDF and Office files;
- protected downloads through authenticated order routes;
- batch cleanup if storage or database finalization fails.

## Guest access

Guest order links use an access exchange that sets an HTTP-only order access cookie. Subsequent checkout, workspace, file, payment, chat and revision requests can use the cookie without propagating the bearer token through normal page URLs.

## Verification

CI runs Prisma validation/generation, committed PostgreSQL migration deployment, TypeScript checking, tests and the production build.

Before public launch, complete `docs/production-launch-checklist.md`. It separates code readiness from host, persistence, provider, cron, backup/restore and deployed end-to-end verification.


### Phase 4 production simulation

The final Analyst merge gate is defined in `docs/phase4-production-simulation.md`. Use `npm run phase4:evidence:init`, `npm run phase4:analyst-simulation`, the deployed `npm run phase4:public-smoke`, and finally `npm run phase4:gate`. The evidence and gate are fail-closed; the gate never merges or changes PR state.
