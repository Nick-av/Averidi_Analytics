import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("legal copy matches the hosted DeepInfra Analyst architecture",()=>{
  const terms=readFileSync("app/terms/page.tsx","utf8");
  const privacy=readFileSync("app/privacy/page.tsx","utf8");
  assert.match(terms,/hosted language-model provider/);
  assert.match(terms,/deterministic analytics and modeling code/);
  assert.match(privacy,/hosted language-model provider/);
  assert.match(privacy,/Raw dataset rows and records are excluded/);
});

test("unexpected upload failures do not expose raw exception messages",()=>{
  const orderUpload=readFileSync("app/api/files/upload/route.ts","utf8");
  const analystUpload=readFileSync("app/api/analyst/datasets/route.ts","utf8");
  assert.match(orderUpload,/caught instanceof FileValidationError/);
  assert.match(orderUpload,/Upload failed\. Please try again\./);
  assert.doesNotMatch(orderUpload,/caught instanceof Error \? caught\.message/);
  assert.match(analystUpload,/error instanceof AnalystIngestValidationError/);
  assert.match(analystUpload,/analystFailure\(error,"dataset-upload"/);
  assert.doesNotMatch(analystUpload,/console.error\([^;]+error\)/);
});

test("rate-limit decision and increment run in one database transaction",()=>{
  const auth=readFileSync("lib/auth.ts","utf8");
  assert.match(auth,/return db\.\$transaction\(async\(tx\)=>/);
  assert.match(auth,/tx\.authRateLimit\.findUnique/);
  assert.match(auth,/tx\.authRateLimit\.update/);
});

test("baseline response security includes a content security policy",()=>{
  const config=readFileSync("next.config.ts","utf8");
  assert.match(config,/Content-Security-Policy/);
  assert.match(config,/default-src 'self'/);
  assert.match(config,/frame-ancestors 'none'/);
  assert.match(config,/object-src 'none'/);
  assert.match(config,/Strict-Transport-Security/);
});

test("public readiness endpoint does not expose internal readiness checks",()=>{
  const ready=readFileSync("app/api/health/ready/route.ts","utf8");
  assert.match(ready,/\{ok,status:ok\?"ready":"not-ready"\}/);
  assert.doesNotMatch(ready,/checks:\{configuration:/);
  assert.match(ready,/"Cache-Control":"no-store"/);
});

test("admin API bearer access uses a secret separate from admin session signing",()=>{
  const adminApiAuth=readFileSync("app/api/admin/auth.ts","utf8");
  const adminSession=readFileSync("lib/admin-session.ts","utf8");
  const example=readFileSync(".env.example","utf8");
  assert.match(adminApiAuth,/process\.env\.ADMIN_API_TOKEN/);
  assert.doesNotMatch(adminApiAuth,/process\.env\.ADMIN_TOKEN/);
  assert.match(adminApiAuth,/value\.length>=32/);
  assert.match(adminSession,/process\.env\.ADMIN_TOKEN/);
  assert.match(example,/ADMIN_API_TOKEN=""/);
});

test("CI enforces linting and production dependency auditing",()=>{
  const pkg=readFileSync("package.json","utf8");
  const workflow=readFileSync(".github/workflows/build.yml","utf8");
  assert.match(pkg,/"lint": "eslint \. --max-warnings=0"/);
  assert.match(pkg,/"security:audit": "npm audit --audit-level=high --omit=dev"/);
  assert.match(workflow,/npm run lint/);
  assert.match(workflow,/npm run security:audit/);
});
