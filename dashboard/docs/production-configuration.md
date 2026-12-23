# Hosted production configuration — implementation-plan item 8

**Repository:** `Nick-av/Averidi-dashboard`  
**Branch:** `app-creation`  
**Purpose:** define the secure production configuration contract for the independent hosted Dashboard and the exact operator procedure to create and validate it.

This document prepares the production configuration. It does not provision a database, object-storage account, mail account, host, DNS record or TLS certificate. It does not contain real credentials. Production activation and deployment remain later, separately authorized work.

## 1. Configuration ownership and file locations

The hosted release supervisor already uses a private host directory, separate from the immutable application release directories:

- `runtime.json`: web and worker runtime settings and Dashboard-only runtime environment variables.
- `migration.json`: the one migration-owner database credential, used only for controlled migrations and grants.
- The release supervisor injects production Node settings, forces the worker on, clears the migration URL from the runtime environment, and keeps the cross-product integration/admin bridge flags disabled.

Do not put production credentials in the repository, `.env`, `.env.example`, a release artifact, a build argument, a GitHub commit, or a customer-accessible directory. The release inventory explicitly rejects `.env*` files.

The host directory and both JSON files must be owned by the dedicated Dashboard service account. The host directory must be mode `0700`; `runtime.json` and `migration.json` must be regular non-symlink files with mode `0600`. The existing host code enforces ownership and rejects group/world-readable configuration files.

Initialize an empty host directory on the eventual Linux host, using Node.js 22 and the dedicated service account:

```sh
node scripts/dashboard-release.mjs init /absolute/path/to/dashboard-host
```

The command creates the private host directory and its release subdirectory. It does not install or activate an application release.

## 2. Runtime configuration contract

The following is a **template only**. Replace every placeholder with values provisioned for the Dashboard environment before saving it as the host's `runtime.json`. Never commit the populated file.

```json
{
  "port": 3002,
  "readyTimeoutSeconds": 60,
  "stopTimeoutSeconds": 45,
  "env": {
    "DASHBOARD_DATABASE_URL": "postgresql://dashboard_runtime:URL_ENCODED_PASSWORD@DB_HOST:5432/dashboard_prod?schema=public&sslmode=verify-full",
    "DASHBOARD_STORAGE_BACKEND": "object",
    "DASHBOARD_OBJECT_ENDPOINT": "https://OBJECT_STORAGE_ENDPOINT",
    "DASHBOARD_OBJECT_BUCKET": "DASHBOARD_PRIVATE_BUCKET",
    "DASHBOARD_OBJECT_REGION": "OBJECT_REGION",
    "DASHBOARD_OBJECT_ACCESS_KEY_ID": "DASHBOARD_ONLY_ACCESS_KEY",
    "DASHBOARD_OBJECT_SECRET_ACCESS_KEY": "DASHBOARD_ONLY_SECRET_KEY",
    "DASHBOARD_PUBLIC_URL": "https://www.averidi.com",
    "DASHBOARD_PUBLIC_ORIGIN": "https://www.averidi.com",
    "DASHBOARD_SESSION_SECRET": "GENERATE_64_LOWERCASE_HEX_CHARACTERS",
    "DASHBOARD_SESSION_VERSION": "1",
    "RESEND_API_KEY": "re_REPLACE_WITH_DASHBOARD_RESEND_KEY",
    "EMAIL_FROM": "Averidi Dashboard <accounts@YOUR_VERIFIED_SENDING_DOMAIN>",
    "DASHBOARD_STORAGE_BACKUP_KEY": "GENERATE_A_SEPARATE_64_LOWERCASE_HEX_KEY",
    "DASHBOARD_RELEASE_MODE": "OFF",
    "DASHBOARD_EXTERNAL_INTEGRATIONS_ENABLED": "false",
    "DASHBOARD_ADMIN_BRIDGE_ENABLED": "false",
    "DASHBOARD_BILLING_ENABLED": "false",
    "DASHBOARD_BILLING_SELF_SERVICE_ENABLED": "false",
    "DASHBOARD_DATA_CONNECTORS_ENABLED": "false",
    "DASHBOARD_RATE_LIMIT_API_PER_MINUTE": "600",
    "DASHBOARD_RATE_LIMIT_AUTH_PER_MINUTE": "30",
    "DASHBOARD_RATE_LIMIT_TRUST_PROXY": "true",
    "DASHBOARD_RATE_LIMIT_IP_HEADER": "x-dashboard-client-ip"
  }
}
```

The release validator requires complete Stripe and PayPal configuration whenever `DASHBOARD_BILLING_ENABLED` is `true`. Stripe `test` must be paired with PayPal `sandbox`; Stripe `live` must be paired with PayPal `live`. Partial or mixed-mode configuration is rejected before the web and worker processes start. Keep both billing flags `false` until the corresponding dedicated provider credentials, products/plans and webhook endpoints have been provisioned for the target environment.

The template uses the object-storage option to illustrate the supported remote backend. For that backend, `DASHBOARD_STORAGE_ROOT` is not used and may be omitted. If the production decision is private local filesystem storage instead, set `DASHBOARD_STORAGE_BACKEND` to `local`, remove the `DASHBOARD_OBJECT_*` entries, and set `DASHBOARD_STORAGE_ROOT` to a durable absolute private directory outside the host/release directory. Do not use an ephemeral release directory.

The internal port `3002` matches the website’s existing `DASHBOARD_UPSTREAM_URL` default (`http://127.0.0.1:3002`). It is a private loopback listener, not a public port. Keep the Dashboard listener on port `3002` so the existing website route works without changing the website. If the hosting environment requires another private port, coordinate that deployment change separately; the website configuration remains unchanged under the current integration rule.

## 3. Migration-owner configuration

Save a separate `migration.json` in the same private host directory:

```json
{
  "DASHBOARD_MIGRATION_DATABASE_URL": "postgresql://dashboard_migration_owner:URL_ENCODED_PASSWORD@DB_HOST:5432/dashboard_prod?schema=public&sslmode=verify-full"
}
```

The runtime and migration URLs must identify the same PostgreSQL host, port, database and schema, but use different database usernames and credentials. **Both production URLs must contain exactly one `sslmode` parameter set to `verify-ca` or `verify-full`.** The production release validator rejects a missing mode, duplicate mode, `require`, `prefer`, `allow` or `disable`, because encryption without certificate verification is not sufficient for production. Use `sslmode=verify-full` where the database provider presents a certificate trusted by the host; this verifies both the certificate chain and server hostname. `verify-ca` verifies the certificate chain without hostname matching.

- `DASHBOARD_DATABASE_URL` is the restricted non-owner runtime role used by the web and worker processes.
- `DASHBOARD_MIGRATION_DATABASE_URL` is the separate owner role used only for controlled migration and grant operations.
- Never add the migration URL to `runtime.json`. The release host rejects migration/dev/test variables in runtime configuration and clears the migration URL before launching the web and worker processes.
- The production runtime role must not own application tables or have superuser, database-creation, role-creation, replication or bypass-RLS privileges. The actual database preflight verifies the connected role and schema privileges.
- Use a dedicated Dashboard database and credentials. Do not use website, Analyst, shared, or default PostgreSQL database credentials. The release validator rejects known shared/default database names.

Database credentials in URLs must be URL-encoded. The production release validator enforces an explicit TLS mode on both runtime and migration URLs before accepting the host configuration. Configure the database provider/network to require encrypted connections as well, and restrict inbound access to the Dashboard host and approved operators. Configuration validation confirms the declared client TLS mode; it does not prove the provider's TLS policy, complete a live TLS handshake, validate firewall policy or establish database availability. Those require checks against the provisioned database.

## 4. Secrets and credentials

Generate secrets on the protected production host or in the approved secrets manager. Do not generate or store production secret values in this repository or in chat.

For the two 32-byte hexadecimal keys required by the current release validator:

```sh
openssl rand -hex 32
openssl rand -hex 32
```

Use a different generated value for each setting:

- `DASHBOARD_SESSION_SECRET`: unique 32-byte signing secret, represented as 64 lowercase hexadecimal characters. Never reuse another Averidi application's session or signing key.
- `DASHBOARD_STORAGE_BACKUP_KEY`: unique 32-byte storage-backup encryption key, represented as 64 lowercase hexadecimal characters. Retain it securely for recovery; do not reuse the session key.
- `DASHBOARD_DATABASE_BACKUP_KEY`: a third, separate 32-byte hexadecimal key for encrypted PostgreSQL backups. It belongs in the restricted backup-operator environment, not `runtime.json`.
- `DASHBOARD_BACKUP_DATABASE_URL`: a separate read-only database role for backup, not the application runtime or migration-owner role.
- Object-storage credentials must be Dashboard-only and restricted to the dedicated private bucket and required operations.
- `RESEND_API_KEY` must be a Dashboard-owned Resend API key in the `re_` format accepted by the existing release validator. The sender address in `EMAIL_FROM` must belong to a verified sending domain in that provider.
- Billing and connector features may be enabled in the hosted runtime only after dedicated Dashboard credentials are provisioned. Billing requires a valid Stripe mode, matching secret key and webhook secret; customer self-service additionally requires billing enabled. PayPal settings are optional when PayPal is not activated, but if any PayPal setting is supplied the complete mode/client ID/client secret/webhook ID set must validate. Connectors require a separate 64-character hexadecimal encryption key; each OAuth provider client ID/secret must be supplied as a pair. Provider credentials are checked again when a customer connects that provider. Never copy illustrative placeholders into production.

Increment `DASHBOARD_SESSION_VERSION` only when intentionally invalidating existing Dashboard browser sessions. It must be a positive integer string.

## 5. Domain, HTTPS and reverse-proxy settings

The canonical customer URL is:

`https://www.averidi.com/dashboard/app`

The application configuration uses the **origin only** for both `DASHBOARD_PUBLIC_URL` and `DASHBOARD_PUBLIC_ORIGIN`:

`https://www.averidi.com`

Do not append `/dashboard/app` to either environment variable. The Next.js application already defines `basePath: "/dashboard/app"`; the full customer URL is the origin plus that base path.

Before enabling customer access, the separately managed edge/reverse proxy must:

1. Serve the canonical `www.averidi.com` hostname with a valid publicly trusted TLS certificate.
2. Redirect HTTP requests to HTTPS and reject invalid/expired certificate configurations.
3. Route `/dashboard/app` and its subpaths to the configured Dashboard loopback listener, preserving the path expected by Next.js.
4. Prevent public access to the internal application port; only the proxy should reach the loopback listener.
5. Forward the correct public host and HTTPS request context without weakening the Dashboard's same-origin checks.
6. For production, the trusted ingress must overwrite `x-dashboard-client-ip` with the actual client IP and block direct access to the application listener. Set both `DASHBOARD_RATE_LIMIT_TRUST_PROXY=true` and `DASHBOARD_RATE_LIMIT_IP_HEADER=x-dashboard-client-ip`. The production release validator now refuses to start without this exact configuration. Do not pass through a client-supplied value. The application deliberately ignores forwarded IP headers unless this explicit trust contract is configured.

The Dashboard's production security-header configuration adds HSTS with a one-year max-age and does not set `includeSubDomains` or `preload`, so it does not impose a policy on other Averidi services.

DNS, certificate issuance/renewal, reverse-proxy routing and external TLS verification are infrastructure tasks. They cannot be established by committing application configuration, and they have not been claimed as configured by this stage.

## 6. Application and feature settings

The release validator distinguishes cross-product integrations from Dashboard's own paid and data-connector capabilities.

These two cross-product settings must remain `false` in the independent Dashboard release:

- `DASHBOARD_EXTERNAL_INTEGRATIONS_ENABLED`
- `DASHBOARD_ADMIN_BRIDGE_ENABLED`

The release supervisor forces both off, and the configuration validator rejects attempts to enable them. The versioned ecosystem contract remains informational and disabled until a separately approved integration and real consumer are ready.

Dashboard billing and data connectors are configurable features; they are not hard-coded off by the release validator:

- Keep `DASHBOARD_BILLING_ENABLED` and `DASHBOARD_BILLING_SELF_SERVICE_ENABLED` false until dedicated Dashboard Stripe and PayPal credentials, matching test/sandbox or live modes, provider products/plans, webhook endpoints and provider acceptance are ready. When billing is enabled, both Stripe and PayPal must be completely configured and their modes must match. Self-service cannot be enabled without billing.
- Keep `DASHBOARD_DATA_CONNECTORS_ENABLED` false until a separate 64-character hexadecimal connector-encryption key and the credentials for each provider being launched are provisioned. Client ID/secret values must be supplied as pairs. Run `npm run connectors:production-check` with `DASHBOARD_CONNECTOR_LAUNCH_PROVIDERS` set to the providers being activated, a non-OFF release mode and the actual environment credentials. This is a read-only configuration preflight; provider registration, OAuth consent, live account access, quota and refresh acceptance remain separate launch checks.

Use `DASHBOARD_RELEASE_MODE=OFF` while preparing and validating the hosted environment. The supported modes are `OFF`, `BETA` and `GENERAL`; BETA additionally requires a non-empty explicit workspace allowlist. Changing release mode to expose the application to customers is a release decision, not a configuration-preparation shortcut.

The release supervisor injects `NODE_ENV=production`, disables Next telemetry/checkpointing, sets `DASHBOARD_WORKER_ENABLED=true`, sets the release mode default if absent, forces the external integration/admin bridge flags off, and blanks `DASHBOARD_MIGRATION_DATABASE_URL` for the runtime processes. Do not add non-Dashboard variables such as `NODE_ENV`, `DATABASE_URL`, `PORT`, or migration/dev/test settings to the `runtime.json` environment object; the current validator accepts only `DASHBOARD_*` keys and explicitly rejects sensitive development/migration keys.

## 7. Backup-operator settings

The combined backup process requires additional values that are not web/worker runtime configuration. Store them in a separate, restricted backup-operator environment file or secrets manager:

- `DASHBOARD_BACKUP_DATABASE_URL`: read-only role on the same Dashboard database, with a different username from the runtime role.
- `DASHBOARD_DATABASE_BACKUP_KEY`: separate 32-byte hex key for the encrypted database dump.
- `DASHBOARD_STORAGE_BACKUP_KEY`: the storage backup key configured for the Dashboard host.
- `DASHBOARD_BACKUP_ROOT`: absolute private backup destination on a dedicated encrypted volume or restricted remote vault, separate from active storage.
- `DASHBOARD_BACKUP_WORKER_UNIT`: the actual worker service unit name installed on the host.
- `DASHBOARD_BACKUP_RETENTION_DAYS`, `DASHBOARD_BACKUP_RPO_MINUTES` and `DASHBOARD_BACKUP_RTO_MINUTES`: approved operational values. The existing initial targets are 30-day retention, 24-hour RPO and 4-hour RTO; they are not a customer SLA and must be validated against actual data volume and restore performance.

Do not claim that a backup schedule or off-host disaster-recovery destination exists until it has been provisioned and a successful backup and isolated restore have been observed. See [backup and recovery operations](backup-recovery.md).

## 8. File permissions and operator validation

After creating the host directory and both JSON files as the dedicated service account, enforce the required permissions:

```sh
chmod 0700 /absolute/path/to/dashboard-host
chmod 0600 /absolute/path/to/dashboard-host/runtime.json
chmod 0600 /absolute/path/to/dashboard-host/migration.json
```

The directory and files must be owned by the account that runs the release supervisor. Do not make these files group-readable to simplify deployment.

The repository already contains a standalone configuration check, exposed by the existing package script:

```sh
npm run release:config:check -- /absolute/path/to/dashboard-host
```

This invokes `scripts/verify-production-config.mjs`, which reuses the release host's `validateProductionConfiguration` implementation. It checks:

- host-directory identity and private permissions;
- existence, ownership, type and private permissions of `runtime.json` and `migration.json`;
- runtime JSON shape and permitted environment-variable names;
- required production settings and their current format/allowlist constraints;
- HTTPS origin format and equality of public URL/origin;
- session and storage-backup key format;
- email API key/sender format;
- supported release mode and disabled feature flags;
- local/object storage configuration shape;
- PostgreSQL URL shape and prohibited shared/default database names;
- matching migration/runtime database host, port, database and schema, with distinct database usernames.

The command prints only non-secret metadata. It does not print connection URLs, passwords, API keys or encryption keys.

**Important validation boundary:** this is a configuration and file-permission check, not a live infrastructure test. It does not connect to PostgreSQL, prove the database role's actual privileges, access the object-storage provider, send email, validate DNS, inspect the TLS certificate, test the reverse proxy, run a migration, or verify backup restoration. Those checks require the actual provisioned environment and belong to the later database/storage, security, operations and hosted acceptance stages.

## 9. Item 8 completion status and handoff

The repository now has a documented production configuration contract aligned with the existing release validator and hosted architecture. The existing standalone verifier and package command are reused; no duplicate validator or new production secret file is introduced.

The following values/resources remain intentionally unpopulated because they must be created in the actual hosting environment: production database endpoint and credentials, object-storage provider/bucket and credentials (or the final local-storage decision), Resend key and verified sender, generated encryption/session keys, host runtime files, DNS/TLS certificate and reverse-proxy configuration.

**Item 8 is prepared in the development repository, but production configuration cannot be marked independently verified until those real values are provisioned on the isolated production-like host and `npm run release:config:check` passes there.** No live production resources have been accessed or changed, no migration has run, and no release has been deployed.
