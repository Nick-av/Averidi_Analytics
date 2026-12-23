import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");

test("hosted Dashboard and PWA stay confined to the /dashboard/app route", async () => {
  const [nextConfig, manifest, registration, worker] = await Promise.all([
    read("next.config.ts"),
    read("src/app/manifest.ts"),
    read("src/components/pwa/PwaServiceWorkerRegistration.tsx"),
    read("public/dashboard/app/sw.js")
  ]);

  assert.match(nextConfig, /basePath:\s*["']\/dashboard\/app["']/);
  assert.match(manifest, /start_url:\s*["']\.\/["']/);
  assert.match(manifest, /scope:\s*["']\.\/["']/);
  assert.match(registration, /\.register\(["']\/dashboard\/app\/sw\.js["']/);
  assert.match(registration, /scope:\s*["']\/dashboard\/app\/["']/);
  assert.match(worker, /const APP_SCOPE = ["']\/dashboard\/app\/["']/);
  assert.match(worker, /if \(!isAllowlistedStaticAsset\(request, url\)\) return;/);
  assert.match(worker, /request\.method !== "GET"/);
});

test("Dashboard service worker caches only same-origin immutable static assets", async () => {
  const worker = await read("public/dashboard/app/sw.js");
  assert.match(worker, /url\.origin === self\.location\.origin/);
  assert.match(worker, /url\.pathname\.startsWith\(APP_SCOPE \+ "_next\/static\/"\)/);
  assert.match(worker, /credentials: "omit"/);
  assert.doesNotMatch(worker, /new URL\(["']\/["'],\s*self\.location\.origin\)/);
});

test("public account pages pass through the Dashboard release gate", async () => {
  const proxy = await read("src/proxy.ts");
  const matcher = proxy.match(/export const config\s*=\s*\{\s*matcher:\s*\[([^\]]+)\]/);
  assert.ok(matcher, "Dashboard proxy matcher must be declared");
  for (const route of ["/login", "/signup", "/forgot-password", "/verify", "/reset-password"]) {
    assert.ok(matcher[1].includes(`"${route}"`), `proxy matcher must include ${route}`);
  }
});

test("website proxy mounts the Dashboard at the same base path and upstream port", async () => {
  // This test intentionally runs in the integrated sales_solutions repository.
  // It reads the website configuration but does not modify website files.
  const websiteConfig = await readFile(new URL("../../next.config.ts", import.meta.url), "utf8");
  const dashboardConfig = await read("next.config.ts");

  assert.match(dashboardConfig, /basePath:\s*["']\/dashboard\/app["']/);
  assert.match(websiteConfig, /source:\s*["']\/dashboard\/app\/:path\*["']/);
  assert.match(websiteConfig, /const dashboardUpstream = \(process\.env\.DASHBOARD_UPSTREAM_URL \|\| ["']http:\/\/127\.0\.0\.1:3002["']\)/);
  assert.match(websiteConfig, /destination:\s*`\$\{dashboardUpstream\}\/dashboard\/app\/:path\*`/);
});

test("all hosted local-auth JSON endpoints enforce the bounded request reader", async () => {
  const routes = [
    "src/app/api/auth/password-login/route.ts",
    "src/app/api/auth/signup/route.ts",
    "src/app/api/auth/verify/route.ts",
    "src/app/api/auth/password-reset/route.ts",
    "src/app/api/auth/resend-verification/route.ts"
  ];
  for (const route of routes) {
    const source = await read(route);
    assert.match(source, /readBoundedAuthJson/);
    assert.match(source, /REQUEST_TOO_LARGE/);
  }
});
