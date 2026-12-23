# Specific service finder

The finder recommends individual catalogue services and preserves the customer's chosen combination into the existing individual-service order form. This change is based on website order-form Phase 1 (`codex/phase1-order-form-ux`), including its support for multiple options within the same service group. It does not integrate or replace the separate website navigation/button or Analyst audit branches.

## Customer behavior

1. Customers choose specific business needs, or explicitly choose “I'm not sure”. Up to eight needs can be selected; uncertainty is exclusive of specific needs.
2. Relevant data questions ask about availability, historical records for forecasting/modeling, known quality issues and separately requested dataset deliverables. File formats do not determine recommendations.
3. Results name individual services, explain each recommendation and show exact catalogue prices. Normal preparation and quality checks do not automatically add another paid service. Separate cleaning/consolidation is suggested only for an explicitly requested dataset deliverable. Repeated suggestions are deduplicated.
4. Missing/uncertain historical records lead to one Data & Business Check recommendation instead of an unqualified forecasting/modeling purchase. When business data is unavailable or its availability is unknown, the finder provides next-step guidance without recommending a paid purchase.
5. Customers choose which recommendations to carry forward. One-time and monthly fees remain separate, and the existing eight-service order limit applies. Multiple options in one group are preserved. URL selections contain service identities only; validated catalogue values determine prices.
6. Input validation, accessible checkboxes/radios, actual progress, focus/scroll management and back controls resolve the earlier blank-input, stale-result and mobile-result issues. Changes to answers invalidate the previous recommendations.

## Verification

```sh
npm ci --legacy-peer-deps
npx prisma generate
npx prisma migrate deploy
npm run lint
npm run typecheck
npm test
npm run analyst:acceptance
npm run phase4:analyst-simulation
npm run security:audit
npm run build
npx playwright install --with-deps chromium
npm run test:service-finder-browser
```

Use Node 22 and an isolated migrated PostgreSQL database. The browser suite starts the actual production Next server and uses the real finder and order pages, rather than mocked components. It checks missing answers, same-group combinations, catalogue prices, separate monthly fees, selected/deselected recommendations, reload persistence, conditional preparation, changed answers, historical-data limitations, no-data guidance, malformed links, keyboard selection, the eight-service limit and existing single-service option links. Results are checked at 375, 768 and 1440 pixels for horizontal overflow; mobile result focus and visibility are verified. Optional `SERVICE_FINDER_QA_DIR` saves screenshots, and `CHROMIUM_EXECUTABLE_PATH` supplies a locally installed browser.

Local validation passed 563 regression tests (including seven new finder/preselection tests), 168 analytics acceptance cases, deterministic simulation, lint, typecheck and production build. The production dependency audit found zero vulnerabilities. Local browser checks use Chromium and a migrated PGlite PostgreSQL wire harness; GitHub CI repeats the build and browser journey on PostgreSQL 17.

Published service names, prices, normal scope, billing and Analyst calculations are unchanged. Existing service-option links retain their behavior. No order is submitted by the browser suite; it creates no customer account, payment or outgoing message. The pull request is for review and is not merged or deployed by this work.
