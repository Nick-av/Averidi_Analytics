# Dashboard administration integration

Dashboard retains ownership of its administrative APIs, authorization decisions, database access, billing workflows and audit records. The Averidi website provides the administrator entry point and a server-side adapter; it never connects directly to the Dashboard database.

## Website administrator bridge

The website's existing administrator session remains the source of website admin authentication. The website server validates that session on every adapter request, then issues a short-lived RS256 access JWT for the specific Dashboard operation. The browser never receives the JWT or private signing key, and website cookies are never forwarded to Dashboard.

The website implementation is in the website repository:

- `lib/dashboard-admin-bridge.ts` issues four-minute, purpose-bound tokens.
- `/.well-known/dashboard-admin-jwks.json` publishes only the matching public RSA key.
- `/api/admin/dashboard/*` is the server-side adapter. It allowlists the documented Dashboard admin routes, checks same-origin requests for mutations, bounds JSON request bodies, omits cookies and browser Origin headers, refuses redirects and forwards no-store responses.
- The website administrator left navigation links to `/dashboard/app/admin`.

Configure the website server with:

- `DASHBOARD_ADMIN_BRIDGE_ISSUER=https://www.averidi.com`
- `DASHBOARD_ADMIN_BRIDGE_AUDIENCE=averidi-dashboard-admin`
- `DASHBOARD_ADMIN_BRIDGE_KID` (a stable key identifier)
- `DASHBOARD_ADMIN_BRIDGE_PRIVATE_KEY` (RSA PKCS#8 PEM, server secret)
- `DASHBOARD_ADMIN_BRIDGE_PUBLIC_KEY` (matching RSA SPKI PEM)
- `DASHBOARD_UPSTREAM_URL` (private Dashboard origin; defaults to local loopback port 3002)

The public and private keys must be a matching RSA key pair of at least 2048 bits. Keep the private key only in the website server's secret store. Never put either PEM value in client-side environment variables or source control.

Configure the Dashboard server with:

- `DASHBOARD_ADMIN_BRIDGE_ENABLED=true`
- `DASHBOARD_ADMIN_BRIDGE_ISSUER=https://www.averidi.com`
- `DASHBOARD_ADMIN_BRIDGE_AUDIENCE=averidi-dashboard-admin`
- `DASHBOARD_ADMIN_BRIDGE_JWKS_URL=https://www.averidi.com/.well-known/dashboard-admin-jwks.json`

For local Codespaces development only, keep the issuer set to the HTTPS website origin, set `DASHBOARD_ADMIN_BRIDGE_JWKS_URL=http://127.0.0.1:3000/.well-known/dashboard-admin-jwks.json`, and explicitly set `DASHBOARD_ADMIN_BRIDGE_ALLOW_LOOPBACK_JWKS=true` in the Dashboard app's local environment. Dashboard permits this loopback HTTP JWKS URL only when `NODE_ENV` is not `production` and the opt-in is set; it does not permit non-loopback HTTP JWKS endpoints. Production continues to require HTTPS JWKS on the exact issuer origin.

The admin bridge has its own activation switch. It does **not** require `DASHBOARD_EXTERNAL_INTEGRATIONS_ENABLED` and must not be used to activate the separate customer ecosystem integration contracts.

## Independently verified authority

Dashboard verifies the signature and exact issuer/audience using the configured JWKS endpoint (HTTPS on the issuer origin in production; loopback HTTP is permitted only for local development). Tokens require `iss/sub/aud/iat/exp/jti`, `token_use=access`, `integration=averidi-dashboard-admin-v1`, and explicit `dashboard:read` or `dashboard:manage` permission. The verifier accepts RS256, ES256 or PS256, enforces a maximum five-minute token age/lifetime and rejects unknown claims. Read operations require `dashboard:read`; mutations require `dashboard:manage`. Management permission also permits reads.

Customer OWNER membership, customer sessions, unsigned headers, website cookies and client-supplied roles never grant administrator authority. Dashboard API handlers remain the authorization boundary. Mutations continue to be audited by Dashboard. The bridge has no impersonation capability.

## Resource inventory

All paths below are under `/dashboard/app/api/admin/v1`.

| Resource | Operations |
|---|---|
| `/overview` | Workspace/user/dataset/view counts, job/subscription statuses, billing bindings, open support count |
| `/workspaces`, `/workspaces/{id}` | Inventory, scoped summary and audited rename |
| `/workspaces/{id}/usage` | Aggregate datasets, views, members, jobs and source-version bytes |
| `/users`, `/jobs` | Bounded identity/membership/session metadata and job metadata |
| `/connectors` | Provider, enabled/status/refresh/cooldown metadata and credential availability |
| `/operations`, `/mutations`, `/audit` | Operational events, mutation metadata and administrator audit records |
| `/plans`, `/discounts`, `/billing/events` | Plan mapping, discount and billing event administration |
| `/workspaces/{id}/subscription`, `/subscription/hold`, `/billing`, `/billing/reconcile`, `/billing/checkout`, `/invoices` | Dashboard-owned subscription and billing administration |
| `/support`, `/support/{caseId}` | Support inventory, case detail and audited conflict-safe transitions |
| `/configuration` | Read/update explicitly allowlisted operational settings |
| `/account-erasures`, `/account-erasures/{requestId}` | Erasure status and controlled billing reconciliation |

Lists use bounded cursors, at most 100 rows. Connector responses do not expose credentials, scopes, tokens or secret references. Configuration changes cannot write secrets, release settings, authentication settings, integration activation or billing credentials.

## Website administration interface

The Dashboard application provides an administration landing page with overview, workspace, user, job, connector, operations, billing-event, support, configuration, audit, mutation and account-erasure sections. The existing Dashboard billing page is routed through the website server adapter for plans and discounts. Workspace rename, support transitions, allowlisted configuration updates and account-erasure billing reconciliation use the existing Dashboard-owned APIs.

## Security and operational boundaries

- The website adapter forwards no browser cookies, admin session values or Origin headers to Dashboard.
- Mutating adapter requests require a same-origin browser request.
- Adapter route/method allowlisting follows the Dashboard administration operation inventory.
- Request JSON is capped at 1 MiB; Dashboard retains its own request validation and authorization.
- Upstream requests have an eight-second deadline, do not follow redirects and use no-store caching.
- Website admin logout/session expiry prevents subsequent adapter requests.
- Dashboard customer login and sessions remain separate.
- The Dashboard engine, customer entitlements and customer-facing routes are not changed by this administrator integration.
- Production activation requires the website and Dashboard environment values above and a working private upstream connection. No production secrets are stored in source control.
