# Averidi Analyst defined-scope acceptance standard

Averidi Analyst is accepted only for the capabilities explicitly implemented by the product. Acceptance does not mean that Analyst can answer arbitrary questions about arbitrary data.

## Customer autonomy contract

For a supported request, a nontechnical subscriber supplies supported business data and states the business question or objective. Analyst must choose the supported analytical operation, use only approved fields, perform calculations in the deterministic engine, expose evidence and limitations, and complete the work without asking the customer to configure schemas, algorithms, validation methods, feature engineering, statistical tests or other technical analytics choices.

Supported scope includes autonomous CSV/XLSX preparation, semantic field preparation, approved KPI calculations, grouping, period comparison, distributions, correlations, measured contribution analysis, business-attention review, anomaly detection, bounded forecasting, bounded predictive modeling, goals, alerts, proactive summaries, CSV evidence export, PDF business reporting and authenticated live JSON ingestion.

Multiple prepared datasets may be combined only through a verified governed relationship. Analyst discovers key candidates from approved non-metric fields, requires strong value overlap and semantic/name evidence, establishes cardinality, refuses many-to-many relationships, rejects unexpected row multiplication, and keeps the requested metric anchored to its native dataset so one-side values are not accidentally duplicated. If those conditions are not satisfied, cross-dataset analysis is refused rather than guessed. Unsupported causal claims, missing evidence, invented fields and requests outside the prepared data must likewise be refused or bounded.

## Release gate

Run:

`npm run analyst:acceptance`

The benchmark is fail-closed. It includes distinct deterministic intent-routing questions (reported separately from assertion count) plus independent numerical truth fixtures, safe-refusal checks, advanced-intent checks, anomaly/forecast checks and predictive-model validation checks.

A release candidate fails if any benchmark assertion fails. Critical numerical and safety checks are not averaged into a composite score.

The normal CI build must run this acceptance benchmark before the existing Phase 4 production simulation and production build.

## Predictive-model completion

Predictive modeling may execute asynchronously to keep interactive requests bounded. Completion is still autonomous: the worker validates the model and creates an in-product customer notification (with email delivery when transactional email is configured). The customer does not need to poll a technical worker or configure modeling.

## What requires environment evidence

Repository acceptance is not production certification. Production certification additionally requires the exact dependency lock, install, Prisma validation/generation/migrations, typecheck, complete test suite, acceptance benchmark, Phase 4 simulation, production build, persistent storage/backup checks, Stripe lifecycle checks, cron/worker execution, transactional notification behavior, load/security checks and deployed customer journey.

No release may claim 100% in-scope effectiveness until those executable gates pass on the exact release candidate.


## Analytical correctness

Segment and date filters must be applied or refused, never silently discarded. Bottom rankings retain ascending order. All time/group tools respect metric aggregation. Validated aggregate derived KPIs are available in direct questions, grouped comparisons and period comparisons without becoming physical data columns; row distributions, predictive outcomes and stored advanced forecasts still require observed fields. Share/contribution tools refuse non-additive averages and ratios. Missing months are not zeros, undated uploads are not monthly history, and open monthly periods are excluded from forecast/anomaly baselines. Forecast ranges remain explicitly heuristic. Related-dataset outputs disclose join coverage.

Diagnostics retain the six-step cap and may follow the largest measured contributor with a filtered trend. Summaries include measured values, required-evidence gaps and noncausal interpretation. A rejected hypothesis and a supported different hypothesis are not automatically a contradiction.

## Conversation acceptance

The conversation route carries the active analytical plan (measure, aggregation, segment/date filters and comparison periods) in the existing run record. Follow-ups revalidate that context against the current approved vocabulary and dataset version. Each response carries context forward, including clarifications. Older dataset results cannot silently become current evidence. Recent history is bounded to 24 messages; the customer sees the latest 100 messages in chronological order.

Supported conversational behavior includes asking for capabilities, exploring a dataset without specifying a tool, choosing a measure after clarification, explaining the previous numerical result, changing a segment, and requesting a breakdown without restating the measure. Broad exploration reports up to four approved metric calculations and observed date coverage; it does not invent business priorities. Unknown or ambiguous concepts require a focused clarification. A new independent question does not inherit an earlier segment accidentally.

Self-hosted language requests disable reasoning chatter, retain the loaded model, bound generated output and use a configurable 30-second default timeout (`ANALYST_LOCAL_MODEL_TIMEOUT_MS`, bounded to 1–60 seconds). Temporary failures trigger a short retry backoff instead of repeating a failed request at every processing stage. The UI reports limited conversational availability separately from data limitations. Configured model names alone are not proof of runtime readiness.

Investigations execute one baseline calculation, then may use the live local model to prioritize only the prevalidated candidate tool IDs using that measured result. Invalid selections fall back to governed ordering. The total executed step budget remains six, including the baseline and contributor follow-up. Existing deterministic calculations, approved-field checks and noncausal interpretation remain mandatory.

`tests/analyst-conversations.test.ts` exercises multi-turn numerical truth, pending clarification, independent questions, version isolation, scope preservation, runtime failure and invalid model-selected tool IDs. These tests use deterministic fixtures and simulated model responses; they do not establish live language-model quality.

Before certifying conversational readiness, run `npm run analyst:benchmark-local` in the actual deployment runtime. It must pass both language cases and the production-planner conversation sequence with measured numerical truth. The live test fails if a turn falls back to deterministic planning. No release should claim human-equivalent analytical judgment or arbitrary-question effectiveness from repository tests alone.
