# Analyst audit Phase 3: reporting and customer usability

This implements Phase 3 of the October 8, 2026 analytics audit on top of the Phase 2 reliability branch. It addresses CSV exports (#17), PDF Unicode (#19), silent calculation omissions (#20), undisclosed PDF scope (#21), and customer-facing infrastructure terminology.

## Resulting behavior

- Overview, PDF and CSV use one summary calculation and stable selection: dataset name, metric name, then metric ID. The overview selects 20 metrics, the PDF selects 30, and the CSV includes every approved active metric on an active dataset.
- PDF coverage reports selected, total, omitted, failed and unavailable counts. Failed calculations retain a labeled entry with a safe explanation. Unapproved latest versions show preparing status instead of presenting earlier data as current. Empty data is explicit. Anomalies and forecasts from older dataset versions are excluded. Signal sections disclose their separate 20-item limits and ordering.
- CSV retains the original first eight columns and adds format, calculation status, notes and source lineage. UTF-8 BOM, CRLF records and proper escaping preserve international labels and quoted/multiline fields. Spreadsheet formula prefixes are neutralized in text cells, while numeric negative values stay numeric. Both downloads use private, no-store responses and existing workspace access checks.
- PDFs embed regular and bold Noto Sans and Noto Sans Japanese fonts through the compatible Cantoo font engine. Latin accents, Greek, Cyrillic and Japanese are covered. Unsupported glyphs use explicit Unicode code-point labels and a font-coverage disclosure; the original text remains in CSV. Grapheme-aware wrapping and line-level pagination preserve long labels and reserve footer space. Font assets are explicitly included in deployment tracing.
- Percentage values and targets are displayed as percentages, while relative change remains a separate percentage. Percentage target editing accepts the displayed percentage and stores the existing fractional representation. PDF and CSV downloads show progress, disable parallel clicks and display recoverable failures without navigating away. Overview loading failures offer retry. Long labels and controls fit phone, tablet and desktop widths.
- Customer capability messages describe available calculations and conversational understanding without self-hosting or provider terminology. Dataset status distinguishes readiness, preparation and preparation failure.

## Reproduction

Use Node 22, the committed lockfile and an isolated migrated PostgreSQL database:

```sh
npm ci --legacy-peer-deps
npx prisma generate
npx prisma migrate deploy
npm run lint
npm run typecheck
npm test
NODE_ENV=test npm run test:analyst-phase1
NODE_ENV=test npm run test:analyst-phase2
NODE_ENV=test npm run test:analyst-phase3
npx playwright install --with-deps chromium
npm run test:analyst-phase3-browser
npm run analyst:acceptance
npm run phase4:analyst-simulation
npm run security:audit
npm run build
```

The reporting integration suite uses real Next request context, authentication and Prisma operations. A fixture with 34 metrics, a broken metric, an unapproved latest version, Unicode names and stale stored signals verifies exact numeric outputs, selection, disclosure, source lineage, anonymous denial, tenant isolation and safe whole-export errors. It generates multi-page PDFs and exercises long unbroken Unicode labels and unsupported glyphs.

The browser suite bundles the real overview component and CSS, with controlled API fixtures. It verifies initial failure/retry, percentage display and target editing, PDF failure/recovery, download filenames, busy controls and absence of horizontal overflow at 375, 768 and 1440 pixels. These browser checks do not claim live production or provider execution.

GitHub Build runs all three database suites on PostgreSQL 17 plus the reporting browser checks and existing regression, acceptance, simulation, security and production build gates. Optional `ANALYST_PHASE3_QA_DIR` writes PDF and browser inspection artifacts. A local Chromium executable can be supplied through `CHROMIUM_EXECUTABLE_PATH`.

Local gates passed: 554 regression tests, 23 Phase 1 integration tests, 20 Phase 2 integration tests, 12 Phase 3 reporting integration tests, 168 analytics acceptance cases, reporting browser checks, deterministic simulation, lint, typecheck and production build. Production dependency audit found zero vulnerabilities.

## Verification boundary

Local verification uses a migrated PGlite PostgreSQL wire harness, Node 22 and Chromium. The generated PDFs were rendered with Poppler and inspected visually; extracted text confirmed Unicode labels, percentage values, failure/preparing entries, omissions and unsupported-character disclosure. The native PostgreSQL 17 CI run is the database release check.

This phase does not change the provider configuration or analytics algorithms. A live DeepInfra benchmark remains the documented Phase 2 release prerequisite because this workspace has no live provider credentials. The stacked pull request targets Phase 2; this work does not merge or deploy any phase.
