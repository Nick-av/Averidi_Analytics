# Averidi Analyst autonomous capability layer

Phase 2 connects the existing deterministic analytics, proactive analytics and bounded modeling systems to the paid-AI-free intelligence layer.

## Customer contract

The customer supplies business data and business intent. Averidi Analyst owns the technical workflow:

- ingest CSV/XLSX or authenticated JSON snapshots;
- normalize safe scalar formats while preserving ambiguous or materially uncertain values;
- infer analytical roles and metrics;
- calculate summaries, aggregations, grouped comparisons, distributions, correlations and contribution analysis;
- automatically refresh period comparisons, KPI alert evidence, anomaly evidence and eligible forecasts when new prepared data arrives;
- understand forecast and anomaly requests directly in the Analyst conversation;
- accept a business outcome for predictive modeling without asking for an algorithm, feature engineering, preprocessing or validation method;
- run predictive modeling in the isolated bounded model worker;
- preserve evidence, source-version lineage and limitations.

## Autonomy boundaries

Analyst does not invent a metric or modeling outcome when the business request is ambiguous. It asks for the business measure/outcome instead of exposing a technical configuration step.

Forecasts require at least six usable prepared periods. Predictive models remain subject to dataset size, leakage, baseline and validation safeguards. Anomaly flags and predictive relationships do not establish causation.

The optional self-hosted language model may improve interpretation of ordinary analytical questions, but all Phase-2 calculations, forecasts, anomaly checks and predictive modeling are implemented by Averidi code and do not require a paid/metred AI API.
