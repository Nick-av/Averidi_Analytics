# Averidi Analyst self-hosted intelligence

## Architecture

Averidi Analyst does not require OpenAI or another paid/metred AI API. Verified calculations remain inside Averidi's deterministic analytics and modeling code.

Question flow:

1. approved dataset fields and metrics define the only allowed analytical vocabulary;
2. the self-hosted language model interprets ordinary business language and follow-ups;
3. the self-hosted language model may propose a constrained `AnalystPlan`;
4. application validation rejects invented fields, unsupported tools, invalid periods and malformed plans;
5. if the local model is disabled, unavailable or produces invalid structured output, Analyst degrades safely to deterministic language and planning;
6. `executeAnalystPlan` performs the numerical calculation;
7. the language model may add a short neutral explanation, while deterministic rendering supplies all figures and limitations;
8. explanation text containing numbers, directional claims or causal/recommendation language is rejected and the deterministic wording is used.

The language layer never receives permission to execute code, SQL, filesystem operations or arbitrary tools.

## Local model candidate

The initial candidate is Qwen3 4B, configured as `qwen3:4b` behind a local Ollama-compatible HTTP runtime. The application does not download the model and does not call a hosted inference provider. The runtime URL is restricted to loopback to prevent customer-controlled or configuration-driven SSRF to arbitrary hosts.

The model is a first-class language-understanding dependency, but never a numerical correctness dependency. If unavailable, Analyst degrades to conservative deterministic language handling while calculations and evidence safeguards remain intact.

## Configuration

```
ANALYST_ENABLED=true
ANALYST_LOCAL_MODEL_ENABLED=true
ANALYST_LOCAL_MODEL_URL=http://127.0.0.1:11434
ANALYST_LOCAL_MODEL=qwen3:4b
ANALYST_LOCAL_MODEL_THINKING=false
ANALYST_LOCAL_MODEL_CONTEXT_TOKENS=8192
ANALYST_LOCAL_MODEL_MAX_INPUT_CHARS=24000
```

The runtime bounds the context setting to 2,048–32,768 tokens and the serialized request to 4,000–96,000 characters. Defaults are 8,192 context tokens, 24,000 input characters, a 30-second request timeout and at most 2,048 generated tokens. Thinking mode is off by default; complex planning requests can use it only after `ANALYST_LOCAL_MODEL_THINKING=true` is explicitly set. Larger settings require a hardware benchmark; increasing them does not improve reasoning by itself.

Natural-language understanding is enabled by default unless `ANALYST_LOCAL_MODEL_ENABLED=false` is explicitly set. The example environment enables it. If the model runtime is unreachable, Analyst falls back to governed deterministic behavior and reports the degraded state. Set `ANALYST_LOCAL_MODEL_ENABLED=false` only when intentionally using that fallback mode.

Stripe remains the external billing provider and email remains the transactional communications provider. Neither performs Analyst reasoning or calculations.


## Conversation context

The API loads at most 24 recent messages from the active conversation and current dataset version. Before a request, the local runtime keeps the most recent eight context turns, shortens message text, compacts prior results, and limits field examples. Requests above the configured input-character budget fall back to deterministic handling. The runtime sends an explicit context window and output limit to Ollama.

This allows natural follow-ups such as "why?", "what about West?", "last year?", "that metric", and "dig deeper" to be interpreted against the preceding analysis. Context never crosses conversations, workspaces, or dataset versions.

Stored assistant runs may contribute compacted governed intent, result and limitations as context. They are not treated as a new source of numerical truth: any new analytical answer still has to execute through Averidi's validated deterministic analytics, forecasting, anomaly, modeling or cross-dataset paths. For standard calculations, a short model-written explanation can make the response more natural; exact values and caveats still come from the deterministic renderer. Explanations are discarded if they contain figures, directional claims, causal language or recommendations.

Structured findings, unresolved questions and investigation state are carried in the existing versioned working-memory record; older free-form conversation text is bounded and summarized by the request compactor. Superseded dataset versions are excluded from active evidence.

## Runtime diagnostics

Each Analyst run records Ollama's reported prompt and completion token counts when available, cumulative model-call latency, request outcomes, and the safe fallback reason. The monthly usage row aggregates measured tokens. Health verification checks that the configured model is installed and can return a valid structured JSON response; the result is cached briefly to avoid repeated probe generation. No prompts or model output are written to application logs.

Run `npm run analyst:benchmark-local` on the model host to compare the configured model with thinking mode off and on. The benchmark exercises intent classification and a multi-turn numerical-scope conversation and reports accuracy and latency. Thinking remains disabled in normal operation until the selected model and host have passed this comparison; the production launch check also requires a hardware and concurrency benchmark.


## Deep data understanding and business ontology

Phases 3 and 4 enrich the existing autonomous semantic model rather than creating a parallel interpretation system. Ingestion profiles now retain unique-rate and bounded top-value evidence alongside type, missingness and numeric distribution evidence.

Prepared fields are assigned governed business concepts such as time, revenue, cost, profit, quantity, price, rate, order, customer, product, geography, channel, category and status. The semantic model also records unit hints and entity roles where the evidence supports them.

Each prepared version stores a versioned business ontology inside the existing semanticJson evidence. It records the inferred dataset grain, primary date, business entities, measures and evidence-backed concept relationships. Ontology relationships describe analytical possibilities; they do not invent formulas. For example, observing revenue and cost makes profitability analysis relevant but does not assert that a particular profit field equals revenue minus cost.

The ingestion response exposes this business understanding so later reasoning phases can consume the same governed ontology. Derived KPI formulas remain a separate validation problem for Phase 5.


## Validated derived metrics

Phase 5 adds deterministic derived-metric intelligence on top of the governed semantic model. Candidate KPIs are created only from recognized business concepts and explicit formula families owned by Averidi: ratio of sums, sum differences, distinct entity counts and aggregate value per distinct entity.

Current governed candidates include derived profit, profit margin, average selling price, order count, customer count and average order value when their required concepts are present with sufficient coverage. When the dataset already contains a field that appears to represent the same concept, Averidi requires strong observed agreement before accepting the candidate relationship; a contradictory observed field prevents that formula from being validated.

Derived definitions are stored with the versioned semantic evidence, including inputs, formula family, confidence, coverage and agreement evidence. They are intentionally not inserted into AnalystMetric because AnalystMetric currently represents a physical source field consumed by series, forecasting and proactive analytics. Treating a formula as a physical field would violate that contract.

Phase 5 validates definitions and provides a deterministic evaluator. Later analytical-tool and reasoning phases can expose these validated KPIs conversationally without allowing a language model to invent formulas.


## Question understanding and decomposition

Phase 6 introduces a governed question-understanding object between language classification and analytical execution. It identifies the business objective, resolves bounded conversational references, records approved metrics and fields implicated by the question, decomposes complex requests into analytical subquestions, and specifies the evidence types required to answer them.

Supported objective classes are describe, measure, compare, explain change, diagnose, forecast, detect anomaly and predict outcome. Evidence requirements are expressed as governed analytical capabilities rather than free-form executable instructions.

The local language model may propose this structure, but application validation rejects unknown objectives, evidence types, metrics and fields. Ambiguous required concepts must be marked for clarification rather than guessed. The decomposition layer cannot calculate results, execute tools, invent formulas or assert causes.

Phase 6 does not yet execute every subquestion recursively. It creates the validated objective/evidence contract that the later Investigation Planner and Iterative Reasoning Loop will consume. Existing deterministic execution remains the numerical source of truth.


## Expanded deterministic analytical toolkit

Phase 7 broadens the governed calculation layer rather than asking the language model to perform analytics. The existing summary, aggregation, grouping, period comparison, distribution, correlation and contribution tools remain intact.

The deterministic engine now also supports monthly trends, seasonality summaries, robust relative change-point flags, concentration analysis, Pareto analysis, business mix and period variance by dimension. These tools use only approved fields and continue through the same plan validation and evidence path.

Governed cohort-retention and funnel primitives are also available for the upcoming investigation planner. Funnel analysis intentionally does not infer stage order from arbitrary labels; conversion rates require an explicitly governed order. Change points and variance identify measured movements, not causes.

This phase expands what Averidi can calculate reliably. It does not yet turn a decomposed question into a recursive sequence of tools; that is the responsibility of the Investigation Planner and Iterative Reasoning phases.


## Governed investigation planner

Phase 8 turns the validated question understanding into a bounded analytical investigation blueprint. A plan contains an objective, ordered analytical steps, dependencies, clarification state, stop conditions and a hard maximum of six steps.

For diagnostic and explain-change questions, the deterministic planner can establish the directly requested evidence, add historical trend context, inspect a bounded set of approved business dimensions and check for unusually large changes. Comparison questions may add historical context. Every step is an existing governed AnalystPlan and therefore remains subject to approved-field and deterministic execution rules.

The planner stops rather than guessing when a consequential concept cannot be grounded. Its explicit stopping rules also prevent association, contribution, variance and change-point evidence from being promoted to causal conclusions.

Phase 8 deliberately plans but does not recursively execute. The current conversation answer path remains unchanged while the investigation blueprint is stored in run intent and evidence. The next iterative-reasoning phase will execute and evaluate steps under bounded controls rather than introducing an unrestricted agent.


## Bounded hypothesis and iterative reasoning

Phase 9 executes governed Phase 8 investigation plans for single-dataset diagnose and explain-change questions. Execution is bounded by the plan's six-step ceiling and dependency graph. A failed prerequisite causes dependent work to be skipped rather than improvised.

Deterministic results may generate narrow evidence hypotheses such as segment concentration, unusual shifts and sustained movement. Every hypothesis is classified as supported, contradicted or inconclusive and retains the step IDs that produced its evidence. These labels describe measured patterns only; they are not causal findings.

The reasoning outcome records every completed, failed and skipped step, merged limitations, hypotheses and an explicit stop reason. It is persisted with conversation evidence and run intent while the established interpreted answer remains the primary response. This preserves auditability before the later synthesis phase learns to turn multi-step evidence into a richer customer-facing explanation.

The loop does not use unbounded recursion, does not invent new fields or tools at runtime, and does not yet run across cross-dataset joins, forecast jobs, anomaly jobs or predictive-model jobs. Those execution families retain their existing governance boundaries.


## Cross-signal intelligence

Phase 10 correlates independent analytical evidence after a bounded diagnostic investigation. Investigation hypotheses can be compared with already-governed anomaly and forecast evidence for the same approved metric.

The correlation layer classifies findings as convergent, conflicting or single-source. It tracks analytical families rather than treating every observation as an independent vote, preventing closely related evidence from inflating confidence. Conflicting signals are retained explicitly rather than averaged away.

Cross-signal confidence is evidential, not causal. Agreement between trend, anomaly, forecast, concentration or modeled evidence does not prove why a business outcome occurred. The output therefore preserves source evidence IDs, independent signal families and limitations.

This phase reads existing advanced evidence; it does not automatically launch new forecasts, anomaly jobs or predictive models during a diagnostic request. That keeps usage, latency and governance boundaries intact while allowing existing independent evidence to strengthen or challenge an investigation.


## Autonomous dataset discovery

Phase 11 lets diagnostic and explain-change investigations discover other prepared datasets that may provide additional evidence. Discovery is restricted to the same Analyst workspace, active datasets, approved prepared versions and relationships already verified at 80% confidence or higher.

Candidates are ranked by relationship confidence plus bounded analytical utility from available approved dimensions and metrics. This ranking is a technical evidence ranking, not a claim that one dataset is more important to the business.

Relationship direction remains part of the safety decision. A verified relationship is marked safe for primary-metric enrichment only when joining the candidate cannot multiply records in the primary metric dataset. Unsafe many-side candidates may be surfaced as available evidence but are not approved for autonomous enrichment.

Discovery itself never performs a join. Existing cross-dataset execution remains the only governed join path and retains its cardinality, confidence and record-multiplication checks. The discovery result is persisted with diagnostic run evidence so later planning phases can decide whether additional verified data is relevant rather than requiring the customer to know which file to choose manually.


## Materiality and priority intelligence

Phase 12 adds an evidence-weighted materiality layer for proactive reviews and diagnostic investigations. Priority can combine relative period movement, distance from an explicitly configured goal, stored anomaly strength and independent cross-signal evidence.

The engine deliberately does not equate the largest percentage movement with the most important business issue. A large movement without a configured business target, anomaly evidence or corroborating signal may rank below a smaller movement with stronger contextual evidence.

Scores are relative evidence priorities, not estimates of money lost, ROI, urgency or causal impact. Without explicit value, cost, margin or risk weights, Averidi does not manufacture economic materiality. Conflicting cross-signal evidence is discounted rather than hidden.

The existing Business Pulse now exposes the materiality ranking alongside its legacy descriptive priorities and largest movements. Diagnostic evidence also retains the materiality outcome after investigation and cross-signal correlation. No new persistence schema is required because the evidence is stored with the governed run.


## Evidence and epistemic intelligence

Phase 13 introduces a governed evidence ledger for every Analyst run. The ledger preserves epistemic class instead of flattening every analytical artifact into a generic fact.

Evidence may be classified as observation, deterministic calculation, hypothesis, projection, conflict, contextual priority or limitation. Each item carries provenance, source/evidence IDs, confidence where appropriate and limitations. Deterministic confidence describes certainty in a governed calculation from the supplied prepared data; hypothesis and cross-signal confidence describe evidential support, not probability that an explanation is true.

Contradicted and conflicting evidence remains visible. Materiality rankings remain contextual rather than factual business impact, and related-dataset discovery remains relationship evidence rather than analytical proof.

The ledger is stored inside the existing run/message evidence structures, so Phase 13 requires no new database schema. This creates the contract required by the later synthesis and recommendation layers: they can explain what is known, calculated, supported, disputed, projected and still uncertain without allowing language generation to silently upgrade weaker evidence into fact.


## Interpretation and synthesis intelligence

Phase 14 turns the Phase 13 evidence ledger into a coherent diagnostic explanation without creating new analytical facts. The synthesis engine is downstream-only: it has no database access, calculation engine or model call.

For diagnostic and explain-change investigations, synthesis separates what was deterministically calculated, what hypotheses are supported, what evidence conflicts, the highest relative evidence priority, what remains unknown and which verified related datasets are available for a guarded follow-up. Confidence is reduced when evidence conflicts and remains limited when no supported explanatory pattern exists.

The customer-facing diagnostic answer is now rendered from this governed synthesis instead of only the original single-tool interpretation. Evidence IDs and limitations remain attached to the run for auditability.

Synthesis cannot establish causation from association, contribution, anomaly, forecast or cross-signal agreement. It explicitly retains causal uncertainty unless an appropriate causal design exists. It also does not silently analyze discovered related datasets; it can only identify them as available follow-up evidence.

During Phase 14 integration, a literal escaped newline introduced in the Phase 13 route patch was corrected so the route contains valid source text before the evidence object.


## Recommendation and decision-support intelligence

Phase 15 converts governed synthesis into bounded decision support. Recommendations retain an action, rationale, supporting evidence IDs, confidence, risk and an explicit validation step.

Recommendation strength is gated by evidence quality. Conflicting evidence produces an investigation recommendation rather than an operational prescription. Limited or unsupported evidence produces monitoring/data-collection guidance. Supported, non-conflicting evidence with material priority can recommend a small reversible business test, but observational evidence is not treated as proof that the tested intervention will work.

The recommendation engine does not autonomously make business decisions or invent missing commercial assumptions. It cannot manufacture expected ROI, financial impact, budget changes, staffing changes, pricing changes or other concrete interventions from descriptive analytics alone. Those decisions require appropriate business context and evidence.

Diagnostic responses now append the governed recommendation to the Phase 14 synthesis, while the structured recommendation outcome is persisted with run evidence and intent for auditability.


## Working memory and self-correction

Phase 16 adds bounded analytical working memory across conversation turns. Memory is built only from governed analytical artifacts: supported findings, unresolved conflicts, recommendations and explicit limitations. Assistant prose is never promoted into memory as truth.

Each memory item retains evidence IDs, confidence, source run when available and the dataset version that produced it. When the active prepared dataset version changes, previously active findings are marked superseded. Superseded findings may help interpret a follow-up, but they cannot be treated as current numerical evidence without re-analysis.

The most recent structured memories are merged into a bounded twelve-item context and supplied to both natural-language understanding and question decomposition alongside the existing eight-turn conversation context. This lets questions such as “dig deeper,” “what about that issue?” or “did the recommendation still hold?” resolve against governed prior analytical state instead of relying only on assistant wording.

New diagnostic runs generate a fresh working-memory artifact and persist it inside the existing run intent/evidence structures. This creates a self-correction path: newer evidence can supersede older-version findings, while conflicts remain unresolved rather than being silently forgotten. No new database schema is required.


## Integration verification and hardening

Phase 17 is the cross-phase hardening gate after the sixteen intelligence phases. It does not add a new analytical capability; it verifies that later phases have not invalidated earlier contracts and fixes integration defects at their source.

The first hardening pass removed brittle tests that depended on the exact adjacency/order of fields in the diagnostic evidence object. Those tests now verify durable feature boundaries, allowing later evidence fields to be added without falsely reporting that an earlier phase disappeared.

Working-memory context is now explicitly typed in the shared ConversationContext contract rather than passed through `any` casts. Natural-language understanding and question decomposition consume the same bounded governed-memory type.

Self-correction precedence was also corrected. When the same structured memory statement appears in chronological memories, the newer governed state replaces the older one even when the older item had a higher confidence score. Confidence is not allowed to make stale evidence immortal.

Repository execution verification remains a separate gate: `npm run typecheck`, `npm test` and `npm run build` must all pass in an environment with the repository and dependencies available before the Analyst branch is production-verified.


## Executable verification gate

Phase 18 makes the production verification contract executable through `npm run analyst:verify`. The gate runs lint, TypeScript checking, the complete test suite, Analyst defined-scope acceptance, the deterministic production simulation and the Next.js production build in sequence. Any failure stops the gate.

The existing GitHub Build workflow already performs these checks and additionally validates production dependencies, Prisma schema generation and committed migrations against PostgreSQL.

During Phase 18 the integration branch's GitHub Build runs were inspected. The latest inspected run failed before checkout with zero job steps and no runner assignment, so it did not execute application verification. That state must not be represented as a code/test failure or as a successful verification. Production verification requires either a GitHub runner that actually starts or execution of `npm run analyst:verify` in the repository environment.


## Analytical correctness hardening

Phase 19 fixes correctness debt found by re-inspecting the deterministic business-tool layer rather than adding another intelligence surface.

Pareto analysis now computes the number of groups required to reach 80% of the metric across every observed group. The customer-facing value list remains bounded to the top twenty groups, but display truncation can no longer change the 80% calculation. The result reports both total group count and displayed group count and explicitly states that the threshold uses all observed groups.

The business-tool type no longer advertises a separate `growth` tool that had no executor. Growth/change questions continue through the governed trend and period-comparison capabilities that are actually implemented. This keeps the advertised analytical contract aligned with executable behavior.

These changes do not alter the Analyst architecture or database schema.


## Evidence provenance and version integrity

Phase 20 hardens diagnostic evidence against stale prepared-data versions.

Cross-signal anomaly and forecast adapters now retain their dataset-version provenance. Diagnostic retrieval explicitly selects anomaly and forecast records whose `datasetVersionId` matches the active approved dataset version. A second signal-level guard rejects a signal when its recorded source versions do not include the current version.

This prevents a diagnostic on newly prepared data from being strengthened, contradicted or prioritized using advanced evidence generated for an older version of that dataset. Missing current-version advanced evidence remains missing rather than silently falling back to stale evidence.

The phase also repairs a route source regression introduced while wiring working memory: a literal escaped newline between TypeScript statements was replaced with an actual source newline. Regression tests lock both the provenance constraint and the repaired route syntax.

No database migration is required because forecasts and anomalies already store dataset-version provenance.


## Evidence sufficiency and adaptive stopping

Phase 21 turns question-understanding evidence requirements into an executable investigation contract.

Each deterministic investigation tool maps to one or more governed evidence families such as summary, aggregate, breakdown, period comparison, distribution, correlation, drivers or anomaly evidence. After completed investigation steps, the reasoning loop assesses which required evidence families have actually been covered and which remain missing.

The loop remains bounded by the existing six-step investigation plan and may execute only tools already present in that plan. It cannot invent a new analytical step, bypass dependencies or expand the plan. When all required evidence available to the bounded investigation has been collected, execution can stop instead of mechanically running every remaining descriptive step.

The investigation outcome records a structured evidence-sufficiency state: `SUFFICIENT`, `PARTIAL`, `CONFLICTED` or `INSUFFICIENT`, together with required, covered and missing evidence families. Supporting and contradicting hypotheses remain visible rather than being averaged into a false conclusion.

This makes the planner's existing “stop when required evidence is collected” rule operational rather than documentary.


## Relevance-aware investigation planning

Phase 22 makes bounded investigation planning responsive to the fields actually resolved from the customer's question.

Previously, diagnostic planning selected the first approved date field and the first three dimensions in dataset order. That was deterministic but could spend the six-step investigation budget on irrelevant dimensions. The planner now ranks approved dimensions using the structured question understanding first: explicitly resolved fields receive highest priority, followed by source-name, label and semantic-key matches in the resolved business question. Original field order remains the deterministic tie-breaker.

Time-based investigation follows the same principle. An explicitly understood approved date field is preferred; otherwise the governed transaction-date semantic key is preferred before falling back to another approved date field.

This changes field ordering only. It does not let the language model execute tools, invent fields, expand the plan or bypass the six-step maximum. The planner remains deterministic and execution remains in the governed analytics engine.


## Rolling governed working memory

Phase 23 closes the retention gap in analytical working memory.

Previously, each diagnostic run persisted only the governed memory generated by that run. The next request could recover memories only from the last eight conversation messages, so an older supported finding could disappear after enough unrelated turns even though it had not been invalidated.

Diagnostic runs now persist a rolling memory composed of prior governed memory plus the fresh evidence-derived memory. Each subsequent diagnostic run therefore carries the bounded analytical state forward inside the existing run intent JSON.

The memory remains capped at twelve structured items. Exact duplicate statements resolve to the newer governed state, and active findings from an older dataset version become `SUPERSEDED` before they can enter current analytical context. Assistant prose is still not promoted to memory or numerical evidence.

This requires no database schema change and does not create unbounded conversation history.


## Sufficiency-aware synthesis confidence

Phase 24 connects the evidence-sufficiency contract to customer-facing synthesis and decision support.

Previously, one supported hypothesis with confidence of at least 0.8 could produce a HIGH synthesis confidence even when the investigation had not collected all evidence required by question understanding. That could also allow the recommendation layer to treat an incomplete investigation as sufficiently established for a validation recommendation.

Synthesis now receives the structured evidence-sufficiency result from the bounded investigation. HIGH confidence requires sufficient required evidence in addition to strong supported evidence. PARTIAL evidence can support a measured pattern but is capped below HIGH. CONFLICTED or INSUFFICIENT evidence produces LIMITED confidence. Missing evidence families are surfaced explicitly in what remains unknown.

Because recommendations consume synthesis confidence, incomplete evidence can no longer reach the higher-confidence recommendation path through a single strong hypothesis. No new calculation or probabilistic confidence model is introduced; the change enforces the existing epistemic contract.
