# Averidi Analyst development environment

This is the development contract for testing Averidi Analyst before hosting. It deliberately separates local product testing from production billing/provider verification.

## Required for local Analyst testing

Use the repository's PostgreSQL 17 development service. The checked-in `.env.development` contains only non-secret local runtime defaults and points Prisma at that service.

```bash
npm run db:dev:up
npm run db:dev:migrate
npm run db:dev:seed
```

For Analyst-specific local testing, enable Analyst and set the bounded development entitlements in your local environment:

```bash
ANALYST_ENABLED="true"
ANALYST_MONTHLY_QUESTION_LIMIT="100"
ANALYST_MONTHLY_MODEL_RUN_LIMIT="20"
ANALYST_DATASET_LIMIT="5"
ANALYST_SOURCE_LIMIT="5"
```

Do not use a SQLite `file:` URL with the active Prisma schema; the application and active migration history use PostgreSQL.

A real Stripe subscription, Stripe API key, Resend key and production hosting are not required to exercise an already-created local development entitlement. Production subscription creation and payment still use the real Stripe lifecycle.

Run:

```bash
npm run analyst:dev:preflight
```

before functional testing. It fails if the development database is unavailable, Analyst is disabled, storage paths are unsafe, or an explicitly enabled local language runtime is unavailable.

## Intelligence modes

Deterministic Averidi intelligence is always the baseline and performs supported planning, verified calculations, forecasting, anomaly checks and predictive-model orchestration without a paid AI API.

The local language enhancement is enabled in the development environment and requires the loopback Ollama runtime and configured model. Its bounded settings are:

```bash
ANALYST_LOCAL_MODEL_ENABLED="true"
ANALYST_LOCAL_MODEL_URL="http://127.0.0.1:11434"
ANALYST_LOCAL_MODEL="qwen3:4b"
ANALYST_LOCAL_MODEL_THINKING="false"
ANALYST_LOCAL_MODEL_CONTEXT_TOKENS="8192"
ANALYST_LOCAL_MODEL_MAX_INPUT_CHARS="24000"
```

The application accepts only loopback hosts for this runtime. If it is disabled, Analyst uses the deterministic planner. If it is enabled but unhealthy, development/production readiness reports that condition rather than silently presenting the configured enhancement as healthy.

## Production boundary

Development entitlement shortcuts must never be used to represent a paid production subscription. Production remains gated by Stripe entitlement, durable absolute database/upload/backup paths, migration status, transactional email, legal configuration, security review, provider verification, backup/restore evidence, cron verification and the final production simulation/merge gate.
