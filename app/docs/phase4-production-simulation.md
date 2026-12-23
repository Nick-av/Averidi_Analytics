# Phase 4 production simulation and merge gate

Phase 4 proves the exact launch candidate. It does not merge code. PR #6 remains draft until every required check has current evidence and the owner explicitly approves the merge.

## 1. Candidate freeze

Run Phase 4 against one exact commit. Do not reuse evidence after the candidate commit changes.

Create a blocked evidence record:

```bash
PHASE4_CANDIDATE_COMMIT="$(git rev-parse HEAD)" \
PHASE4_BASE_URL="https://www.averidi.com" \
npm run phase4:evidence:init
```

Every required check starts as `BLOCKED`. A check becomes `PASS` only after it has been exercised against the candidate and its evidence/verification time are recorded. Do not mark a planned test as passed.

## 2. Repository and deterministic simulation

The CI candidate must execute:

```bash
npm ci
npx prisma validate
npx prisma generate
npm run typecheck
npm test
npm run phase4:analyst-simulation
npm run build
```

The Analyst simulation is deliberately deterministic and provider-free. It exercises retained duplicate records, autonomous semantics, deterministic calculation, bounded forecast selection, known-outlier anomaly detection and time-aware predictive validation. It complements rather than replaces deployed API/customer-journey testing.

## 3. Production-candidate public smoke

Against the deployed candidate:

```bash
PHASE4_BASE_URL="https://www.averidi.com" npm run phase4:public-smoke
```

The report is written to `artifacts/phase4-public-smoke.json`. It verifies:

- liveness and readiness;
- HSTS, frame denial, MIME-sniffing, referrer and permissions headers;
- robots and sitemap;
- rejection of unauthenticated monthly, retention and Analyst cron calls;
- rejection of unauthenticated Analyst API access.

The smoke script is intentionally non-destructive. It never creates subscriptions, orders, datasets or customer records.

## 4. External and authenticated simulation

Use disposable test identities/data and Stripe test mode. Record concrete IDs/timestamps in the evidence file, not secret values.

### Existing professional services regression

Complete the existing professional customer journey and Monthly Analytics journey. These are regression gates because Analyst must not alter them.

### Standalone Analyst

Verify the complete standalone journey:

1. subscribe to Analyst without ordering another service;
2. confirm Stripe webhook activation;
3. upload CSV and XLSX directly;
4. confirm autonomous cleaning/semantic preparation and evidence;
5. ask an evidence-backed question;
6. exercise overview/goals, threshold alert and scheduled summary;
7. exercise forecast, scenario and known normal/outlier anomaly cases;
8. queue predictive modeling and let the Analyst cron process it;
9. create a live source and test valid, duplicate-idempotent, wrong-secret, oversized and changed-payload cases;
10. test the configured monthly question/model boundaries concurrently;
11. make the Analyst subscription `PAST_DUE`: access and scheduled summaries must stop and the 90-day retention clock must be scheduled;
12. restore payment: access returns and the pending retention clock clears;
13. cancel at period end: access remains only through the paid period;
14. after the subscription actually ends, verify the 90-day retention schedule and a controlled retention test removes protected source/prepared files and derived workspace data.

Never shorten a real customer's retention period to perform this test. Use disposable production-candidate data or an isolated production-like environment.

## 5. Infrastructure evidence

Record:

- `production:preflight` pass;
- Prisma migration status;
- provider verification pass;
- a database + protected-files backup manifest;
- a successful checksum-verified restore test while the application is stopped;
- authorized cron responses and unauthorized 401 responses;
- real transactional account-verification and password-reset email receipt;
- exactly one canonical Stripe webhook;
- reviewed legal production values;
- reviewed launch-candidate dependency/security status.

## 6. UX, accessibility and public site

Verify mobile and desktop layouts, keyboard-only navigation, visible focus, form labels/errors and critical account/Analyst flows. Verify private account/admin/order/checkout/payment/support surfaces remain excluded from indexing and the canonical HTTPS domain behaves as intended.

## 7. Evidence format

`docs/phase4-evidence.example.json` enumerates every required check. Each check requires:

- `status: "PASS"`;
- specific evidence, such as a run ID, Stripe test event ID, backup manifest path, test account identifier, screenshot/test record or command result;
- a valid `verifiedAt` timestamp.

The gate rejects missing, failed, blocked, vague, future-dated or older-than-seven-days evidence.

Do not place API keys, webhook secrets, passwords, live-source secrets, session cookies or customer data in the evidence file.

## 8. Final merge gate

After all evidence is complete:

```bash
PHASE4_EVIDENCE_FILE="artifacts/phase4-evidence.json" npm run phase4:gate
```

The gate also requires:

- a committed `package-lock.json`;
- current branch `feature/averidi-analyst`;
- evidence for the exact current commit;
- a clean working tree;
- `main` to be an ancestor of the candidate.

The command **does not merge, push, update a branch or change PR state**. A passing gate only establishes that the candidate has the required evidence. Merge still requires explicit owner confirmation.
