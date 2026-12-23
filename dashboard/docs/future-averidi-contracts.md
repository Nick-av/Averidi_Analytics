# Future Averidi connections — version 1.0, prepared and inactive

This defines Dashboard-owned contracts for future product-to-product customer identity, subscription/navigation summaries and signed events. Other Averidi products independently implement their adapters. Nothing here reads another application's database, session, storage or source.

## Activation boundary

The customer ecosystem contracts remain separately gated by `DASHBOARD_EXTERNAL_INTEGRATIONS_ENABLED`. Their resource handlers return versioned HTTP 503 `INTEGRATIONS_INACTIVE` before identity/JWKS access, database reads or network calls when that flag is off.

The website Dashboard administrator bridge is a separate, implemented integration. It is controlled only by `DASHBOARD_ADMIN_BRIDGE_ENABLED` and its dedicated issuer/audience/JWKS configuration. Enabling the administrator bridge does not activate these customer ecosystem routes. See `docs/central-administration.md` for the website server adapter, public JWKS endpoint, environment requirements and security boundary.

The public, data-free `GET /dashboard/app/api/integrations/v1/contracts` publishes `enabled:false`, the version, OpenAPI and JSON Schema while the customer ecosystem integration is inactive.

## Wire artifacts and compatibility

- `contracts/v1/openapi.json`: OpenAPI 3.1 operation/security inventory for the prepared read API and all existing administrative route paths.
- `contracts/v1/schemas.json`: Draft 2020-12 definitions generated from the actual runtime validators.
- `src/contracts/integration.ts`: strict identity, purpose-bound claims, subscription/navigation envelopes and signed event schemas.
- `src/contracts/administration.ts`: administrative operation inventory and shared request validators used by existing administrative implementations.

Run `npm run contracts:generate` after a reviewed schema change, and `npm run contracts:check` to detect artifact drift. Checking artifacts does not require database configuration. JSON Schema describes structural rules; OpenAPI runtime invariants and runtime parsers additionally enforce time/cross-field/URL bindings.

Consumers pin `contractVersion: "1.0"` and `X-Dashboard-Contract-Version: 1.0`. Unknown fields, versions and permission values fail closed. Any wire change needs a reviewed version/compatibility decision; breaking changes require a new major path and independent consumer acceptance.

The actual app base path remains `/dashboard/app`. The Word's `/api/dashboard/v1/*` is recorded as a planned external alias, not an implemented proxy or live website route.

## Identity and customer resource API

The future trusted identity provider must issue a dedicated asymmetric signed access JWT with exactly these claims:

```
iss, sub, aud, iat, exp, jti,
token_use: "access",
integration: "averidi-dashboard-ecosystem-v1",
dashboard_permissions: ["dashboard:subscription:read", "dashboard:navigation:read"],
workspace_ids: ["explicit-dashboard-workspace-id"]
```

An optional `nbf` is permitted. Tokens require a single exclusive audience, nonblank stable subject, unique token ID, supported RS256/ES256/PS256 signature, required expiry and a maximum five-minute lifetime/issuance age. JWKS must use HTTPS on the issuer origin. Permission arrays and workspace lists are bounded and unique. Configure the future independent `DASHBOARD_ECOSYSTEM_TOKEN_ISSUER`, `_AUDIENCE` and `_JWKS_URL` values; they are not populated here.

`issuer + subject` resolves an existing Dashboard user; email and client-supplied actor objects are never identity joins. There is no auto-provisioning or support impersonation. An explicit workspace claim and current Dashboard membership are required for every read; signed claims cannot replace membership. Customer tokens cannot access administration, and administrative bridge tokens cannot access customer integration resources. Customer browser sign-in uses Dashboard's local email/password authentication and Dashboard-owned sessions; no website cookie is forwarded or shared.

Prepared routes:

| Method and path (under `/dashboard/app`) | Required permission | Result |
|---|---|---|
| GET `/api/integrations/v1/workspaces/{workspaceId}/subscription` | `dashboard:subscription:read` | Dashboard-only entitlement decision, subscription state and period |
| GET `/api/integrations/v1/workspaces/{workspaceId}/navigation` | `dashboard:navigation:read` | Existing workspace chooser, workspace Studio and login paths |

They remain read-only, reject unexpected query inputs, use no-store, and respect the existing BETA/GENERAL workspace release gate after authorization. Active access still comes from Dashboard's database and catalog/period/hold rules; another product cannot grant it.

## Administrative contract

The machine-readable inventory covers each implemented administrative route and HTTP method, exact request schema where applicable, path parameters, list limits/cursors, and required read/manage grant. Existing response resource details and operational workflows are documented in `docs/central-administration.md` and `docs/subscriptions.md`.

## Billing and events

Billing overview is Dashboard-owned. No price, subscription or invoice state is accepted from the website or Analyst. Existing dedicated Stripe billing processing and receipts retain ownership of payment events. Shared checkout ownership, website pricing presentation, checkout creation and account registration remain separate integration decisions.

Prepared informational event types are `dashboard.subscription.changed.v1` and `dashboard.workspace.changed.v1`. Their envelopes bind product/version/event UUID/workspace/occurrence time to a strict payload. They contain no card data, provider secrets, raw datasets or other-product entitlements.

The offline-ready codec signs short-lived, audience-specific JWTs with `integration=averidi-dashboard-events-v1`, event ID as `jti`, and `sub=workspace:{workspaceId}`. Verification checks issuer/audience/signature, required claims and maximum lifetime, event/subject/ID bindings and future-time consistency. The codec does not emit or deliver events automatically.

`consumeDashboardEvent` verifies before invoking an `AtomicDashboardEventReceiver`. The receiver must atomically persist event ID + normalized semantic payload digest and its receiver effect in its own store. Identical deliveries acknowledge DUPLICATE; a changed payload under the same ID fails. No actual website/Analyst receiver, shared receipt store, sender queue or cross-application scheduler is installed.

## Failure isolation and conformance client

`createDashboardContractClient` is a Dashboard-owned server-side conformance helper, not a shared application library. It accepts only a configured HTTPS origin, fixed API paths, bounded resource IDs and a purpose-specific token provider. It omits cookies, refuses redirects, uses a three-second request deadline, caps response bodies at 64 KiB, validates version/content type and the full response, and rejects tenant mismatches.

Mock/provider outages cannot change Dashboard subscriptions. No live customer integration lookup is introduced into BI requests, worker execution, storage, billing entitlement evaluation or browser authentication. Real customer ecosystem issuer registration, receivers, sender queue and scheduled delivery remain later authorized work.
