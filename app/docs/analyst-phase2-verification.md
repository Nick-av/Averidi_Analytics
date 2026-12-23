# Analyst audit Phase 2: analytical reliability

Scope: the October 8, 2026 three-phase audit's analytical reliability work, including issue 16 (communicating and enforcing limits) and issue 23 (safe, classified failures). Depends on Phase 1 commit `635d5ec`; billing, model choice, provider endpoint, timeouts and calculation algorithms remain unchanged.

## Implemented behavior

- Shared composer/API character and hourly limits; character counter, allowance reset date, monthly-limit code and Retry-After. Hourly admission is per signed-in account and uses a single conditional SQL upsert, including concurrent first requests and window resets.
- Customer questions retain verified calculation and model fallback behavior. Unexpected failures return a reference; server logs record operation, stage and an allowlisted category without questions, data, exception text or provider credentials. Known data limitations return actionable 422 responses. Failed questions release their monthly reservation.
- CSV/XLSX version allocation, semantic approval, field/metric changes, period mode and preparation audits commit together under a dataset lock. Failed preparation preserves previous approved data; concurrent uploads receive consecutive versions. Approved data is preserved if later refresh fails.
- Cross-dataset analysis checks that approved relationship keys still exist and revalidates current cardinality; unsafe or stale relationships return actionable errors instead of internal failures. Coverage and reconciliation remain explicit.
- Conversation and Advanced share transactional model admission, job deduplication, allowance charging and audit creation. Failed queue creation rolls back all three.
- Model persistence and job completion commit together. Stale or stopped workers cannot persist results, and changed/unapproved/inactive datasets are rejected. Worker failures and stale-job refunds are transactional and conditional, preventing repeated refunds. Completion is not reported as failure when a later audit fails. Unexpected worker errors are sanitized before being stored for customers.

## Reproducible verification

Use an isolated migrated PostgreSQL database, Node 22 and the committed lockfile:

```sh
npm ci --legacy-peer-deps
npx prisma generate
npx prisma migrate deploy
npm run lint
npm run typecheck
npm test
NODE_ENV=test npm run test:analyst-phase1
NODE_ENV=test npm run test:analyst-phase2
npm run analyst:acceptance
npm run phase4:analyst-simulation
npm run security:audit
npm run build
```

The Phase 2 integration suite calls actual Next request-context handlers and Prisma operations. It covers CSV/XLSX preparation and duplicate retention, independently calculated total (630), forecast (210/240), anomaly score (2.0235), rollback/retry, parallel version allocation, character/monthly/hourly limits, quota races, missing storage recovery, exact joined totals (420/210), invalidated keys, parallel model admission, failed queue rollback, failed/stale-worker refunds, successful model completion/holdout validation, and safe diagnostics. It also verifies the production DeepInfra request/response contract, customer-question numerical correctness and token accounting using controlled responses, plus provider-error/malformed-output fallbacks.

GitHub Build includes both database integration suites on PostgreSQL 17, alongside the existing regression, acceptance, simulation and build gates. The stacked Phase 2 pull request targets the verified Phase 1 branch; neither phase is merged or deployed by this work.

## Verification boundary

A fresh live DeepInfra benchmark cannot run in this workspace: no live `DEEPINFRA_API_KEY` or authenticated production execution surface is available. Controlled hosted-contract tests are distinct from a live provider result. Existing live benchmark history is not evidence for this new candidate. Before production release, run the existing `analyst:benchmark-local` benchmark in its documented production DeepInfra environment and retain the exact candidate SHA and report. No endpoint, model or timeout changes are introduced to work around missing credentials.
