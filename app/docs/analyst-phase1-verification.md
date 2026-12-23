# Analyst Phase 1: access consistency and security

Phase 1 completes the access-consistency changes based on `aab843aff68a3e25f0fbf1361f164404507c6247` on `fix/analyst-phase1-access-consistency`.

## Scope and behavior

- Proactive summaries, live-source eligibility and the admin dashboard use effective Analyst access, including manual grants and suspensions. Billing remains a separate fact.
- An expired, missing-admin or invalid customer-view token fails closed instead of resolving another customer's ordinary session. Ordinary customer sessions continue to work without a customer-view cookie.
- Customer-view entry uses the server cookie store, verifies admin authorization and same origin, rejects admin targets and records entry. Exit clears only the customer-view cookie and works after admin expiry, directing expired admins to sign-in. Both visible exit controls handle failed requests and preserve their original styling.
- Signed admin and customer-view tokens reject malformed signatures, timestamps, tampering and expiry without throwing for multibyte signatures.
- Live ingestion checks the source/dataset workspace boundary and dataset activity. It rechecks credentials and source activity under a row lock before committing, serializes version numbering and prevents concurrent idempotency replay from creating another version.
- Responses distinguish an approved version from processing. Failed preparation removes its receipt and version together, allowing the same key to retry. Legacy receipts referring to deleted versions can recover. An already prepared version survives later failures for idempotent retry.
- The 5 MB webhook payload limit is enforced while reading the request stream.

No subscription/payment architecture or schema change is required.

## Verification

Verification used Node 22.23.3 and the committed dependency lock.

| Check | Result |
| --- | --- |
| Reproducible dependency installation | PASS |
| Production dependency security audit | PASS: zero reported vulnerabilities |
| Committed database migrations | PASS: all four migrations |
| TypeScript | PASS |
| ESLint, zero warnings | PASS |
| Existing regression suite | PASS: 551/551, zero skips |
| Database/request-context integration suite | PASS: 23/23, zero skips |
| Analyst acceptance | PASS: 168 cases; numerical truth, refusal, routing, advanced analytics, model validation |
| Deterministic Analyst simulation | PASS: aggregate 64,000; forecast backtest; anomaly; ridge model with time-ordered validation and 36 holdout rows |
| Full production build | PASS: all 135 static pages |
| Whitespace/diff checks | PASS |

Database integration tests used an isolated PostgreSQL WASM database (PGlite) through the PostgreSQL wire protocol. They exercised real Prisma queries and the application's route handlers inside Next request contexts. One preparation-transaction failure was deliberately injected to verify rollback/retry behavior.

The build used one static-generation worker and disabled prepared-statement caching in the test database URL because the isolated database has a single backend session. This test-only worker setting was removed after the build; the committed Next configuration is unchanged. Production deployment and real payment-provider transactions are outside this Phase 1 code verification.

## Repeat the integration checks

Use an isolated migrated test database, never the production database:

```bash
DATABASE_URL='postgresql://USER:PASSWORD@HOST:PORT/ISOLATED_TEST_DATABASE?schema=public' NODE_ENV=test npm run test:analyst-phase1
```

The existing lint, typecheck, test, acceptance, simulation and build scripts remain intact. The new integration command supplements those checks and is included in the existing GitHub Actions build workflow.
