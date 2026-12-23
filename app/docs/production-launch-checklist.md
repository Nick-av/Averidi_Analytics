# Averidi production launch gate

This checklist is the deployment boundary for the current architecture. Code completion is not the same as a live-production pass.

## 1. Hosting contract

- Use a stateful Node.js host or VM with persistent disk.
- Persist PostgreSQL data and `UPLOAD_ROOT`.
- Do not deploy the current PostgreSQL + local-file configuration unchanged to an ephemeral/serverless filesystem.
- Configure automated backups with `NODE_ENV=production npm run backup:production`; confirm each backup contains a PostgreSQL custom-format dump, protected uploads and checksum manifest.
- Stop the application and complete one guarded `npm run restore:production -- <backup-directory>` restore test before accepting customer data.

## 2. Production configuration

The Admin → Billing & Production Readiness screen must show every configuration check as Ready:

- `NEXT_PUBLIC_URL=https://www.averidi.com`
- production `DATABASE_URL` that is not the development database
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `RESEND_API_KEY`
- `EMAIL_FROM`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD` of at least 12 characters
- `ADMIN_TOKEN` of at least 32 characters
- `CRON_SECRET` of at least 32 characters
- absolute persistent `UPLOAD_ROOT` outside the public web root
- absolute separate `BACKUP_ROOT` outside the public web root
- `PRODUCTION_MIGRATION_BASELINED=true` only after the one-time baseline command succeeds
- reviewed `LEGAL_CONTRACTING_ENTITY`, `LEGAL_GOVERNING_LAW` and `LEGAL_VENUE`
- `PRODUCTION_SECURITY_REVIEWED=true` only after the exact launch candidate has completed the dependency/advisory review
- when Analyst is enabled: `ANALYST_ENABLED=true`, `STRIPE_ANALYST_PRICE_ID`, and intentional question/model/dataset/source limits; configure `ANALYST_MODEL_ENABLED=true`, the approved DeepInfra endpoint, `Qwen/Qwen3-32B`, and the server-side `DEEPINFRA_API_KEY`

## 3. Database lifecycle

The repository uses Prisma PostgreSQL and CI uses `prisma db push` only against a disposable PostgreSQL CI database.

Before production contains customer data, follow `docs/production-operations.md`: generate and review the native PostgreSQL baseline with `npm run db:baseline:generate:postgresql`, commit the resulting baseline and archived SQLite history, run the guarded one-time empty-database baseline deployment, set `PRODUCTION_MIGRATION_BASELINED=true`, then use `npm run db:migrate:deploy` and `npm run db:migrate:status` for subsequent deployments. Do not use ad-hoc schema pushes against a live customer database.

## 4. External integrations

- Run Admin → Billing & Production Readiness → Verify providers and require Stripe and email-domain verification to pass; when Analyst is enabled, require the DeepInfra/Qwen3-32B structured-response health check to pass.
- Verify the sending domain with the configured email provider.
- Send and receive a real account-verification email.
- Send and receive a real password-reset email.
- Upload a reviewed signed NDA PDF and send it from an admin customer/lead profile.
- Configure exactly one canonical Stripe webhook destination: `/api/webhooks/stripe`.
- Subscribe that destination to the payment and affiliate lifecycle events used by the application: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `invoice.payment_succeeded`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`, `refund.updated`, `refund.failed`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`, `charge.dispute.funds_withdrawn`, and `charge.dispute.funds_reinstated`.
- Confirm PayPal webhook subscription includes `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.REFUNDED`, `CUSTOMER.DISPUTE.CREATED`, `CUSTOMER.DISPUTE.UPDATED`, and `CUSTOMER.DISPUTE.RESOLVED`.
- In provider sandbox, verify a partial refund creates a proportional affiliate adjustment, a full refund reverses the remaining commission, a new Stripe dispute places unpaid commission on hold, a won dispute releases the hold, and a lost dispute creates a chargeback reversal. Replayed and out-of-order provider events must not duplicate adjustments.
- Complete a Stripe test-mode one-time payment and confirm the webhook changes the order to PAID, stores the branded receipt and SOW, and sends both documents exactly once.
- Complete a Stripe test-mode Monthly Analytics subscription and confirm a paid monthly cycle is created and a branded payment receipt is stored and sent exactly once.\n- Complete a standalone Analyst subscription payment and renewal and confirm each successful Stripe invoice produces one immutable branded receipt with the correct amount, currency and billing period.
- Schedule subscription cancellation and confirm it remains active through the current paid period.
- Exercise a test refund and confirm the local payment/refund records reconcile with Stripe.

## 5. Scheduled operations

Invoke all authenticated cron routes with the production scheduler and `CRON_SECRET`:

- `POST /api/cron/monthly`
- `POST /api/cron/retention`
- `POST /api/cron/analyst`
- `POST /api/cron/affiliate-commissions`

Schedule affiliate commission release at least daily using `npm run cron:invoke -- affiliate-commissions`. Confirm matured `PENDING` commissions become `AVAILABLE` after the configured one-calendar-month holding period, while commissions not yet mature remain pending.

Confirm unauthorized requests fail and authorized requests complete successfully. Verify `GET /api/health/live` returns 200 and `GET /api/health/ready` returns 200 only when database and durable storage are ready.

## 6. Protected-data smoke test

With a disposable test customer/order:

- upload every supported customer file type;
- reject a fake PDF/Office signature;
- download the file as the owning customer;
- confirm another account cannot download it;
- upload and download an admin deliverable;
- complete/cancel the project and verify the 90-day retention date;
- test an early deletion request;
- verify protected files are outside the public web root.

## 7. Customer journey smoke test

Run the complete journey on the deployed production candidate:

Service → order → guest access → account access → upload → checkout → payment webhook → project commencement → message → deliverable → revision → approval → completion.

Also test:

- existing-account email collision requires sign-in;
- expired/invalid order token fails;
- account verification and password reset;
- support submission and Admin → Support handling;
- cancellation/refund windows;
- deadline extension accept/decline;
- Monthly Analytics data upload and delivery;
- after explicitly choosing the Analyst Stripe monthly price and launch entitlements, complete a standalone Analyst test-mode subscription, direct CSV/XLSX upload, autonomous preparation/semantic inference and evidence-backed question;
- prepared Analyst history producing deterministic comparisons, dashboard series, forecast selection and anomaly evidence;
- a KPI threshold alert firing once for a dataset version and appearing in customer notifications;
- a scheduled Analyst summary run, including a real email when email delivery is enabled, then mark the subscription PAST_DUE and confirm access/summaries stop and the 90-day non-eligible retention clock is scheduled; restore payment and confirm eligibility returns and the pending retention clock clears;
- concurrent question/model requests at the configured monthly boundary, confirming the atomic reservation never allows usage above the commercial limit;
- standalone Analyst cancellation scheduling workspace deletion and the retention job removing protected source/prepared files and derived workspace records after the configured 90-day lifecycle;
- a 6+ period forecast that compares the bounded candidate methods, records the selected method, rolling holdout evidence and uncertainty range;
- scenario recalculation after a new approved period refreshes the baseline forecast;
- advanced anomaly detection on a known normal and known outlying monthly series;
- autonomous predictive modeling with 50+ usable rows: verify regression and arbitrary two-value binary-classification detection, data-driven leakage exclusions, fold-local preprocessing, time-ordered validation when a reliable date exists, candidate comparison, untouched holdout metrics, robustness evidence and a deliberate no-model result when candidates do not beat the baseline;
- predictive-model job isolation: the customer request returns a queued job without synchronous training, the Analyst cron claims at most one queued job per invocation, rechecks subscription eligibility and dataset version, and failed/stale jobs release their reserved model allowance;
- live webhook creation, one-time secret display, authenticated JSON ingestion, rate/size limits, autonomous schema evolution and deactivation of stale fields without a customer mapping step;
- a corrected single-period snapshot superseding the older snapshot for the same observed business month without creating a false comparison.
- ordinary business-language period questions (this month vs last month, last quarter vs previous quarter and YTD vs prior year) resolve to deterministic bounded periods and verified calculations;
- broad attention questions such as "How are we doing?" and "What should I pay attention to?" return evidence-backed metric movement, target-gap and anomaly priorities without inventing causes;
- distribution, correlation, contribution and business-attention results render as business-facing evidence rather than raw implementation output;
- the branded Analyst PDF business report downloads successfully and contains current approved KPIs, attention items, forecast outlook and interpretation boundaries;
- daily, weekly and monthly summary schedules calculate the correct next run and deliver only when new verified comparison evidence exists;
- benchmark the exact DeepInfra `Qwen/Qwen3-32B` production integration for structured-plan accuracy, latency, token use and failure handling; do not substitute another model without verification.
- `npm run analyst:acceptance` passes on the exact release candidate; this gate covers more than 1,000 deterministic intent cases plus numerical truth, safe refusal, advanced analytics and predictive-model validation;
- an asynchronously queued predictive model completes through the worker and automatically creates the customer's model-ready notification; when transactional email is configured, delivery is attempted without blocking model completion;
- the exact release candidate satisfies the customer-autonomy contract in `docs/analyst-defined-scope-acceptance.md`; do not claim 100% in-scope effectiveness from repository inspection alone.
- governed multi-dataset acceptance passes with a known many-to-one customer/sales fixture: relationship discovery identifies the approved key, preserves the metric-side row count, supports segmentation from the related dataset, and refuses a known many-to-many fixture;
- production migration `20260930020000_add_analyst_dataset_relationships` is applied before enabling cross-dataset questions.

## 8. Public-site verification

- apex domain redirects to `https://www.averidi.com`;
- HTTPS certificate is valid;
- security headers are present, including HSTS in production;
- sitemap and robots files resolve;
- canonical tags point to the intended production URL;
- Open Graph image resolves;
- public pages work at mobile and desktop widths;
- admin/account/order/checkout/payment/support pages remain noindex as designed.

## 9. Build and security gate

Before public launch:

- generate and commit `package-lock.json` from the reviewed dependency tree, then use `npm ci` for the final reproducible install;
- `npm ci`
- `npx prisma validate`
- `npx prisma generate`
- `npm run typecheck`
- `npm test`
- `npm run build`
- confirm `next` and `eslint-config-next` are pinned to 16.4.6 and the lockfile resolves the complete Next/SWC package family to the same patched release;
- review current dependency/security advisories against the exact production dependency tree before setting `PRODUCTION_SECURITY_REVIEWED=true`; repeat the review immediately before deployment.

Do not mark the production gate passed while CI cannot execute these commands or while a current security update remains unapplied.

## 10. Phase 4 production simulation and merge gate

Follow `docs/phase4-production-simulation.md` against one exact candidate commit.

- initialize `artifacts/phase4-evidence.json` with `npm run phase4:evidence:init`; every gate starts BLOCKED;
- run `npm run phase4:analyst-simulation` in the reproducible build;
- run `PHASE4_BASE_URL=https://www.averidi.com npm run phase4:public-smoke` against the deployed candidate;
- record concrete production-candidate evidence for every required external, regression, Analyst, infrastructure, legal, accessibility and security check;
- run `npm run phase4:gate` only after every required check is PASS.

The Phase 4 gate must fail for missing, failed, blocked, stale or vague evidence. It does not merge or change PR state. Keep PR #6 draft and unmerged until the gate passes and the owner explicitly confirms the merge.

## 11. Go-live evidence

Retain the production URL, exact deployment commit, backup/restore manifest and test date, Stripe webhook/test subscription events, email-delivery test, cron results, full customer-journey record, Analyst failure-case record, accessibility record and final reproducible build/test result. Do not store secrets or customer data in the evidence record.

## 12. Affiliate program launch gate

The affiliate feature is not production-ready merely because its routes and pages are deployed. Complete each item against the exact deployment candidate:

- Apply all committed affiliate migrations through the production migration runbook. Confirm the eight affiliate foundation tables, commission/dispute additions, source-amount constraint, and `AffiliateTermsAcceptance` table are present. Do not use `prisma db push` on production.
- Confirm `AffiliateProgramSettings` contains the reviewed commission rates, 30-day attribution window, 12-month subscription commission period, one-calendar-month holding period, US$10 minimum payout, monthly PayPal method, and current terms version 2. Confirm the destination URLs for the two dashboard choices have been supplied and reviewed before enabling live referral campaigns.
- Review the affiliate terms and privacy disclosures with qualified counsel for the business's actual contracting entity, governing law, venue, advertising disclosure obligations, tax handling, data-protection requirements, and any country/age eligibility rules. Do not infer or publish missing business/legal details.
- Confirm the production `ADMIN_EMAIL` is an accountable administrator identity and `ADMIN_TOKEN`, `CRON_SECRET`, Stripe secrets, and email provider credentials meet the production secret requirements. Never include secrets in launch evidence.
- Verify the affiliate application notification reaches `support@averidi.com` and the applicant. Approve a controlled application and confirm approval, rejection, suspension, reinstatement, and payout outcome emails are delivered.
- Confirm an existing affiliate who has accepted version 1 is prompted to review and accept version 2. Verify the acceptance record is preserved and referral links remain inactive until current terms acceptance is recorded.
- Verify referral links set the signed, HTTP-only, SameSite=Lax cookie with the configured 30-day expiry; invalid, expired, suspended, or stale-terms links must not create new attribution. Confirm click rate limiting does not store raw IP addresses in affiliate click records.
- Verify first-valid-referral attribution persists through registration, email verification, login, and subsequent eligible purchase on another device. Confirm the separate general acquisition-attribution system remains independent.
- Verify one Custom Dashboard commission only for the first qualifying purchase, and Averidi Dashboard recurring commissions only for qualifying subscription payments inside the 12-month commission window. Confirm unrelated services do not qualify.
- Verify the daily `affiliate-commissions` cron invocation is scheduled and authenticated with `CRON_SECRET`; matured commissions must become available without relying on an affiliate visiting the dashboard.
- In Stripe and PayPal sandbox, exercise successful payments, duplicate/out-of-order webhook deliveries, partial/full refunds, dispute open/win/loss, and manual payout status transitions. Confirm no duplicate commissions or reversals.
- Prepare a payout below the US$10 threshold, then prepare a later period and confirm the unpaid balance carries forward. Verify a payout includes only one currency, applies posted adjustments, reconciles to its item allocations, and cannot allocate a commission twice.
- Complete a manual PayPal transfer outside Averidi, record the actual provider reference, confirm commissions become paid, and confirm the affiliate receives the payout email. Also verify failed transfers can be retried without creating a second payout record.
- Confirm the affiliate portal exposes only the signed-in affiliate's own data and never exposes referred customer names, emails, or account identifiers.
- Confirm balances and payouts in non-USD currencies remain separate and are not converted or combined until a documented currency-specific threshold and FX policy is approved.
- Record unresolved policy decisions before public launch: currency-specific payout thresholds/FX treatment, negative-balance recovery after an already-paid reversal, affiliate country and minimum-age eligibility, exact monthly payout processing date and weekend handling, and exceptional manual commission holds.
- Retain evidence for migration status, current terms acceptance, email delivery, webhook events, cron execution, payout reconciliation, security review, and legal approval. Keep all secrets and referred-customer personal information out of evidence.

A launch is blocked until the applicable operational, provider, legal, and security checks above have been completed. A code merge or deployment does not constitute that approval.
