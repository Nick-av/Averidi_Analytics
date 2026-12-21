# Dashboard hosting and reverse-proxy deployment

This configuration publishes the independently hosted Dashboard at:

- Public URL: `https://www.averidi.com/dashboard/app/`
- Private upstream: `http://127.0.0.1:3002`
- Next.js base path: `/dashboard/app`

It does not require changing the website application source code. The Nginx file under `deploy/nginx/` is a Dashboard-owned location snippet intended to be included inside the existing HTTPS virtual host for `www.averidi.com`. It is not a complete replacement server configuration and must not replace existing website locations, TLS settings, redirects, or routing.

## 1. Install the location snippet

On the production proxy host, copy:

```text
Averidi-Dashboard-Applications/deploy/nginx/averidi-dashboard-location.conf
```

to a protected Nginx configuration directory, then include it inside the existing HTTPS `server { ... }` block for `www.averidi.com`:

```nginx
include /etc/nginx/snippets/averidi-dashboard-location.conf;
```

Do not put the include inside another `location` block. Preserve the website's existing server configuration. The snippet only claims the exact Dashboard path and its descendants.

The exact `/dashboard/app` path redirects to the slash-terminated path. The Dashboard location proxies without stripping or rewriting the prefix; this is required because `next.config.ts` sets `basePath: "/dashboard/app"`.

## 2. Keep the upstream private

The Dashboard release host starts Next.js bound to `127.0.0.1` on port `3002` by default. Keep that binding. Do not expose port 3002 through a public firewall, public load balancer, or separate public listener. Permit access only from the local reverse proxy (or a deliberately designed private proxy network if the proxy is on another host).

The web and worker processes remain Dashboard-owned. Do not route website requests or unrelated application paths to this upstream.

## 3. Forwarded headers and client IP

The snippet sets the original host and scheme and overwrites `X-Dashboard-Client-IP` with Nginx's `$remote_addr`. This deliberately prevents a caller from supplying a spoofed value for the application's trusted-proxy rate limiter.

The production Dashboard runtime must contain:

- `DASHBOARD_RATE_LIMIT_TRUST_PROXY=true`
- `DASHBOARD_RATE_LIMIT_IP_HEADER=x-dashboard-client-ip`

If a CDN or external load balancer sits in front of Nginx, configure Nginx's real-IP module separately with only that provider's published, verified source CIDRs. Do not enable broad `set_real_ip_from 0.0.0.0/0` or trust arbitrary forwarded headers. With no trusted upstream real-IP configuration, `$remote_addr` will correctly represent the immediate peer, which may be the CDN/load balancer rather than the end customer.

## 4. TLS, uploads and timeouts

The existing public virtual host must already terminate valid HTTPS for `www.averidi.com` and redirect HTTP to HTTPS. The Dashboard runtime validator independently requires matching HTTPS values for `DASHBOARD_PUBLIC_URL` and `DASHBOARD_PUBLIC_ORIGIN`.

The snippet sets Nginx's request-body ceiling to 26 MiB, matching the application's default 25 MiB file limit plus multipart framing with a small margin. If `DASHBOARD_MAX_FILE_MB` is raised above 25 (the application permits up to 250), increase `client_max_body_size` to at least that configured number of MiB plus 64 KiB of multipart overhead. Do not raise it without considering host capacity and application limits.

Longer proxy read/send timeouts support larger uploads and longer Dashboard responses. Response buffering is disabled to preserve streaming.

## 5. Apply safely

1. Confirm the Dashboard release host is configured and healthy on `127.0.0.1:3002`.
2. Install the snippet and include it only in the existing HTTPS `www.averidi.com` server block.
3. Run `sudo nginx -t`. Do not reload if the syntax check fails.
4. Review the complete Nginx configuration to ensure no broader website location shadows the Dashboard prefix and no conflicting exact location overrides it.
5. Reload Nginx using the host's normal service manager only after the syntax check succeeds.
6. Verify locally on the proxy host that `127.0.0.1:3002/dashboard/app/api/health/ready` returns a healthy Dashboard response.
7. Verify through the public HTTPS origin: `/dashboard/app` redirects to `/dashboard/app/`; the application shell, static assets, login, authenticated API calls, upload flow and logout all work; unrelated website routes remain unchanged.
8. Verify the Dashboard upstream is not reachable from an external network and confirm rate-limit logs use the Nginx-overwritten client-IP header.
9. Record the deployed Nginx configuration revision and successful checks in the production change record.

## Production status boundary

Committing this application-owned proxy snippet and its tests does not install it on the production host, create or renew TLS certificates, change DNS/firewall settings, or prove public routing. Those actions require access to the actual hosting/proxy infrastructure. Item 2 must remain operationally pending until the live configuration is installed and the public-path checks above have passed.
