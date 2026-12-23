# Averidi Dashboard integration plan

**Status:** Planning baseline — code implementation and production activation are not complete.  
**Branch:** `averidi-integration`  
**Scope:** Serve the existing standalone Averidi Dashboard through the canonical website path and make the website's “Use the web app” and “Install the browser app” links lead to a working hosted application.

## 1. Product and change boundaries

This plan covers the **Averidi Dashboard application**, not Averidi Analyst.

- Keep the website, Dashboard and Analyst as separate application/runtime boundaries.
- Keep the Dashboard database, database roles, storage, secrets, sessions, worker and release lifecycle independent from the website and Analyst.
- Do not rewrite Dashboard metrics, ingestion, data processing, dashboard-generation or billing logic as part of routing integration.
- Do not assume website login sessions or account records are shared with the Dashboard. The existing Dashboard authentication and workspace authorization remain authoritative.
- Do not enable cross-product integrations, the admin bridge, SSO, billing or general customer access merely to make the route work. Each requires its own explicit configuration and approval.
- Preserve the user's existing local change to `Averidi-Dashboard-Applications/tsconfig.json`.

## 2. Inspected implementation and documentation

| Area | Evidence in the current `averidi-integration` branch | Finding |
|---|---|---|
| Website access links | `app/dashboard/page.tsx` (previously inspected for this issue) | Both web-app and browser-install links use the canonical `/dashboard/app/` path. Keep that URL. |
| Website routing | Root `next.config.ts` | A rewrite now forwards `/dashboard/app/:path*` to `DASHBOARD_UPSTREAM_URL`, defaulting to `http://127.0.0.1:3002`. |
| Website configuration | Root `.env.example` | Documents the upstream setting. Production must set it to the actual private service address when the default does not match the deployment. |
| Dashboard path | `Averidi-Dashboard-Applications/next.config.ts` | `basePath: "/dashboard/app"` is already set. The path must be preserved by the proxy. |
| Dashboard development launcher | `Averidi-Dashboard-Applications/scripts/averidi-start.mjs`, `AVERIDI-SETUP.md` | This is a Codespaces/local review launcher. It builds and starts a web process plus worker and has a development-specific port arrangement; it is not the production release procedure. |
| Dashboard production host | `Averidi-Dashboard-Applications/scripts/dashboard-release.mjs`, `docs/production-configuration.md`, `docs/hosted-application-architecture.md` | A separate release supervisor manages the web process and worker. The production configuration example uses a private loopback listener on port 3000, not the development launcher's port 3002. |
| Worker lifecycle | `Averidi-Dashboard-Applications/docs/hosted-background-processing.md` | The worker must be supervised separately with the web process, from the same verified release, and readiness must include its health. |
| Health endpoints | `Averidi-Dashboard-Applications/src/app/api/health/route.ts`, `src/app/api/health/ready/route.ts` | Liveness is `/dashboard/app/api/health`; readiness is `/dashboard/app/api/health/ready`. Readiness checks configured dependencies and can return 503. |
| Production environment | `Averidi-Dashboard-Applications/.env.example`, `docs/production-configuration.md` | Dashboard requires its own database, storage, session secret, public origin, release mode and provider configuration. Production secrets belong in the private host configuration, not committed files. |
| Hosted readiness | `Averidi-Dashboard-Applications/docs/hosted-application-acceptance.md`, `docs/architecture-infrastructure-status.md` | Source and local verification do not prove that hosted infrastructure is provisioned or that the canonical-domain route works. |
| Existing deployment guidance | Root `docs/production-operations.md`, `docs/production-launch-checklist.md` | The website's current route-proxy note assumes port 3002. This conflicts with the Dashboard's production release configuration example, which uses port 3000. Resolve this before configuring or activating production routing. |

## 3. Architecture decision

The intended request path is:

```text
Browser
  -> https://www.averidi.com/dashboard/app/...
  -> Averidi website Next.js route rewrite
  -> private Dashboard production listener
  -> Dashboard Next.js application
  -> Dashboard-only PostgreSQL and storage
```

The Dashboard web process and its background worker must be deployed from the same reviewed Dashboard release and supervised by the existing Dashboard release host. The Dashboard listener must be private (loopback when co-located), not directly exposed to the internet. The website rewrite must preserve the full `/dashboard/app` prefix because that is the Dashboard's configured Next.js base path.

### Required decision before implementation

**Reconcile the upstream port and hosting topology.** The website currently defaults to port 3002, while the Dashboard's production release configuration documents a configurable loopback port with 3000 as its example. The Codespaces launcher also uses 3002 as a public entry port, but that is a development arrangement. Do not assume that the development port is the production listener.

Inspect the deployed host/service topology and then choose one of these coherent configurations:

1. **Co-located services:** set the website's `DASHBOARD_UPSTREAM_URL` to the actual private Dashboard listener managed by the Dashboard release supervisor; or
2. **Separate private hosts/services:** set it to the private, network-reachable Dashboard origin, and configure network policy so only the website/approved ingress can reach it.

Use the same chosen address in the deployment configuration and operations documentation. Do not expose the listener publicly or create a second unmanaged Dashboard/website process.

## 4. Implementation phases

| Phase | Work | Completion evidence |
|---|---|---|
| 1. Confirm deployment topology | Identify the actual production host(s), process supervisor, reverse proxy, private network route, and where the website and Dashboard will run. Decide whether the services are co-located. | Written topology decision; no assumed port or host. |
| 2. Align route and configuration | Match `DASHBOARD_UPSTREAM_URL` to the real Dashboard production listener. Align root `docs/production-operations.md` and `.env.example` with the Dashboard release configuration and actual deployment. Preserve the base path. | Website and Dashboard configuration agree on host, port, path and HTTPS origin. |
| 3. Prepare Dashboard production service | Follow the Dashboard's existing release workflow in `scripts/dashboard-release.mjs` and `docs/production-configuration.md`. Provision its dedicated PostgreSQL database, runtime/migration roles, durable private storage, secrets, verified email sender and required provider configuration. Keep release mode `OFF` during preparation. | Private host config is permission-restricted; database/storage/provider readiness evidence is recorded. No secrets committed. |
| 4. Deploy and supervise web + worker | Install the reviewed Dashboard release through the existing release supervisor. Ensure web and worker use the same release, Dashboard-only runtime identity, and independent persistent resources. Do not use `npm run averidi:start` as the production service manager. | Both processes are supervised; readiness requires database, storage and worker health. |
| 5. Integrate the canonical website route | Apply the agreed upstream setting to the website's production environment and deploy through the website's existing release procedure. Keep both access links on `https://www.averidi.com/dashboard/app/`. | Canonical path reaches Dashboard pages and APIs through the website origin, with the prefix intact. |
| 6. Verify route and PWA boundary | In staging, inspect health/readiness, signup/login, session-protected navigation, static assets, manifest, service worker scope, uploads and redirects through the canonical path. Confirm the worker controls only the Dashboard scope and never the public website. | Recorded staging acceptance results for routing, authentication, API paths, PWA scope and data isolation. |
| 7. Production release gate | Complete the Dashboard hosted-acceptance procedure and the website production preflight/release process. Confirm backups, restore readiness, monitoring, DNS/TLS and rollback procedure before customer access. | Explicit release approval based on actual hosted evidence; release mode changed only as part of the approved release. |

## 5. Security, data and lifecycle requirements

- Preserve the Dashboard's existing local email/password account and session flow. No website cookie copying, client-supplied role trust or silent account merging.
- Keep the Dashboard database, migration-owner credentials, runtime credentials, storage, backup destination and encryption keys independent from website and Analyst resources.
- Use `DASHBOARD_PUBLIC_URL` and `DASHBOARD_PUBLIC_ORIGIN` according to the Dashboard production configuration contract; do not set them to a Codespaces URL for production.
- Preserve the existing release-channel rules. Do not install a development or preview release into production.
- Keep internal Dashboard ports private. Trust forwarded client-IP headers only if the actual trusted ingress overwrites the configured header and direct access to the listener is blocked.
- Keep billing, connectors, cross-product contracts, SSO and central administration disabled unless separately provisioned and approved.
- Do not run production database migrations or change live customer data as part of route wiring without the applicable release and migration procedures.

## 6. Acceptance checklist (run in staging; not yet claimed as passed)

- [ ] `https://www.averidi.com/dashboard/app/` reaches the intended Dashboard release.
- [ ] `/dashboard/app/api/health` returns liveness from the Dashboard service through the canonical route.
- [ ] `/dashboard/app/api/health/ready` reports ready only when the required Dashboard dependencies and worker are healthy.
- [ ] Signup, verification, login, logout and session-protected routes work under the canonical origin.
- [ ] Next.js assets, API requests, redirects, manifest, icons and service-worker script remain under `/dashboard/app`.
- [ ] The PWA service worker cannot control or cache the public website, authenticated API responses or customer data.
- [ ] Workspace authorization and database/storage isolation remain intact; no website or Analyst credentials are used.
- [ ] The website's “Use the web app” and “Install the browser app” links both reach the intended hosted experience.
- [ ] A stopped or unhealthy Dashboard produces a diagnosable upstream failure; the operations process identifies the Dashboard service/configuration as the repair point.
- [ ] Monitoring, backups, restore procedure and rollback are documented and operational for the actual host.
- [ ] All results are recorded from the actual staging deployment; source inspection alone is not marked as hosted acceptance.

## 7. Documentation to keep aligned

Implementation must update these documents if the actual deployment decision changes any assumptions:

- Website: `docs/production-operations.md`, root `.env.example`, and `docs/production-launch-checklist.md`.
- Dashboard: `Averidi-Dashboard-Applications/docs/production-configuration.md`, `hosted-application-architecture.md`, `hosted-application-acceptance.md`, `hosted-background-processing.md`, and `operational-infrastructure-readiness.md`.
- Route and application boundaries: `Averidi-Dashboard-Applications/docs/app-integration-handoff.md`, `README.md`, and `next.config.ts` in each application.

## 8. Current status

- Website route rewrite and environment-variable documentation: **implemented in source; production upstream not yet reconciled with the Dashboard release port**.
- Dashboard base path, independent application architecture, worker lifecycle and health endpoints: **present in source**.
- Production host, private listener address, persistent production database/storage, production secrets/provider configuration and public route acceptance: **not evidenced as provisioned or passed by the inspected documentation**.
- This plan is a development coordination artifact. It does not itself deploy the Dashboard, fix the live 404, run tests, or authorize customer release.

## Source documents

- [Website production operations](production-operations.md)
- [Website production launch checklist](production-launch-checklist.md)
- [Dashboard integration handoff](../Averidi-Dashboard-Applications/docs/app-integration-handoff.md)
- [Dashboard hosted architecture](../Averidi-Dashboard-Applications/docs/hosted-application-architecture.md)
- [Dashboard production configuration](../Averidi-Dashboard-Applications/docs/production-configuration.md)
- [Dashboard hosted acceptance](../Averidi-Dashboard-Applications/docs/hosted-application-acceptance.md)
- [Dashboard worker operations](../Averidi-Dashboard-Applications/docs/hosted-background-processing.md)
- [Dashboard infrastructure status](../Averidi-Dashboard-Applications/docs/architecture-infrastructure-status.md)
