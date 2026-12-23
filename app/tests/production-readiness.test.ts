import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { productionReadiness } from "../lib/server-secrets";

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? routeFiles(path) : entry.name === "route.ts" ? [path] : [];
  });
}

test("all browser-authenticated mutation routes enforce same-origin requests",()=>{
  const exempt = new Set([
    "app/api/cron/monthly/route.ts",
    "app/api/cron/analyst/route.ts",
    "app/api/analyst/sources/[id]/ingest/route.ts",
    "app/api/cron/retention/route.ts",
    "app/api/cron/affiliate-commissions/route.ts",
    "app/api/payments/webhook/route.ts",
    "app/api/webhooks/stripe/route.ts",
    "app/api/webhooks/paypal/route.ts",
  ]);
  assert.match(readFileSync("app/api/webhooks/paypal/route.ts","utf8"),/verifyPayPalWebhook/);
  for(const path of routeFiles("app/api")){
    const source=readFileSync(path,"utf8");
    const mutates=/export\s+async\s+function\s+(POST|PATCH|PUT|DELETE)/.test(source);
    if(mutates&&!exempt.has(path.replaceAll("\\","/"))){
      assert.match(source,/sameOrigin\(/,path+" must enforce same-origin mutation requests");
    }
  }
});

test("production readiness covers every launch-critical integration without exposing secret values",()=>{
  const previous={...process.env};
  Object.assign(process.env,{
    NODE_ENV:"production",
    NEXT_PUBLIC_URL:"https://www.averidi.com",
    DATABASE_URL:"postgresql://averidi:test@127.0.0.1:5432/averidi?schema=public",
    STRIPE_SECRET_KEY:"sk_live_example",
    STRIPE_WEBHOOK_SECRET:"whsec_example",
    RESEND_API_KEY:"re_example",
    EMAIL_FROM:"Averidi <support@averidi.com>",
    ADMIN_EMAIL:"admin@averidi.com",
    ADMIN_PASSWORD:"a-strong-admin-password",
    ADMIN_TOKEN:"a".repeat(32),
    CRON_SECRET:"c".repeat(32),
    UPLOAD_ROOT:"/var/lib/averidi/uploads",
    BACKUP_ROOT:"/var/backups/averidi",
    PRODUCTION_MIGRATION_BASELINED:"true",
    PRODUCTION_SECURITY_REVIEWED:"true",
    LEGAL_CONTRACTING_ENTITY:"Averidi Test Entity",
    LEGAL_GOVERNING_LAW:"Test Law",
    LEGAL_VENUE:"Test Venue",
    ANALYST_ENABLED:"false",
  });
  const readiness=productionReadiness();
  assert.equal(readiness.ready,true);
  assert.equal(readiness.requiresPersistentFilesystem,true);
  assert.equal(readiness.storageModel,"postgresql-and-protected-filesystem");
  assert.deepEqual(Object.keys(readiness.checks).sort(),[
    "admin","analyst","backupStorage","canonicalUrl","cron","database","legal","migrationBaseline","protectedStorage","securityReview","stripe","stripeWebhook","transactionalEmail",
  ]);
  process.env=previous;
});

test("production readiness rejects development storage and missing integrations",()=>{
  const previous={...process.env};
  Object.assign(process.env,{NODE_ENV:"production"});
  process.env.NEXT_PUBLIC_URL="http://localhost:3000";
  process.env.DATABASE_URL="file:./dev.db";
  process.env.UPLOAD_ROOT=".";
  process.env.BACKUP_ROOT="./backups";
  process.env.PRODUCTION_MIGRATION_BASELINED="false";
  process.env.PRODUCTION_SECURITY_REVIEWED="false";
  delete process.env.LEGAL_CONTRACTING_ENTITY;delete process.env.LEGAL_GOVERNING_LAW;delete process.env.LEGAL_VENUE;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_FROM;
  delete process.env.ADMIN_EMAIL;
  delete process.env.ADMIN_PASSWORD;
  delete process.env.ADMIN_TOKEN;
  delete process.env.CRON_SECRET;
  const readiness=productionReadiness();
  assert.equal(readiness.ready,false);
  assert.equal(Object.values(readiness.checks).every(Boolean),false);
  assert.equal(readiness.checks.canonicalUrl,false);
  assert.equal(readiness.checks.database,false);
  assert.equal(readiness.checks.protectedStorage,false);
  assert.equal(readiness.checks.backupStorage,false);
  assert.equal(readiness.checks.migrationBaseline,false);
  assert.equal(readiness.checks.legal,false);
  assert.equal(readiness.checks.securityReview,false);
  process.env=previous;
});

test("support workflow preserves requester identity and is operable from admin",()=>{
  const schema=readFileSync("prisma/schema.prisma","utf8");
  const support=readFileSync("app/api/support/route.ts","utf8");
  const adminApi=readFileSync("app/api/admin/support/route.ts","utf8");
  const adminPage=readFileSync("app/admin/support/page.tsx","utf8");
  const adminHome=readFileSync("app/admin/page.tsx","utf8");
  assert.match(schema,/requesterName String\?/);
  assert.match(schema,/requesterEmail String\?/);
  assert.match(support,/consumeRateLimit\("support:"/);
  assert.match(support,/requesterEmail = normalizeEmail\(user\.email\)/);
  assert.match(support,/userId: user\?\.id/);
  assert.doesNotMatch(support,/normalizeEmail\(user\.email\) !== email/);
  assert.match(adminApi,/orderBy: \{ createdAt: "desc" \}/);
  assert.match(adminApi,/sameOrigin\(req\)/);
  assert.match(adminPage,/Support requests/);
  assert.match(adminHome,/href="\/admin\/support"/);
});

test("production auth does not create unverifiable signup accounts when email delivery is unavailable",()=>{
  const signup=readFileSync("app/api/auth/signup/route.ts","utf8");
  const notifications=readFileSync("lib/notifications.ts","utf8");
  assert.match(signup,/emailConfigReady\(\)/);
  assert.match(signup,/Verification email could not be sent/);
  assert.match(signup,/db\.user\.delete/);
  const sendEmailBody=notifications.slice(notifications.indexOf("export async function sendEmail("),notifications.indexOf("export async function sendEmailWithAttachment("));
  assert.match(sendEmailBody,/if\(!response\.ok\)/,"provider rejection must be handled");
  assert.match(sendEmailBody,/if\(!response\.ok\)[\s\S]*?return false;/,"provider rejection must report delivery failure");
  assert.match(sendEmailBody,/return true;/,"successful provider response must report delivery success");
  assert.match(sendEmailBody,/catch\(error\)[\s\S]*?return false;/,"transport exceptions must report delivery failure");
});

test("operations UI no longer puts admin credentials in backup URLs",()=>{
  const page=readFileSync("app/admin/billing/page.tsx","utf8");
  const backup=readFileSync("app/api/admin/backup/route.ts","utf8");
  assert.doesNotMatch(page,/adminToken/);
  assert.match(page,/\/api\/admin\/readiness/);
  assert.match(page,/\/api\/admin\/backup/);
  assert.match(backup,/averidi-database-backup\.dump/);
  assert.match(backup,/private, no-store/);
});

test("deployment contract requires persistent protected storage and production HTTPS",()=>{
  const env=readFileSync(".env.example","utf8");
  const readme=readFileSync("README.md","utf8");
  const nextConfig=readFileSync("next.config.ts","utf8");
  assert.match(env,/UPLOAD_ROOT="\.\/storage\/uploads"/);
  assert.match(env,/BACKUP_ROOT="\.\/storage\/backups"/);
  assert.match(env,/PRODUCTION_MIGRATION_BASELINED="false"/);
  assert.doesNotMatch(env,/FILE_RETENTION_DAYS/);
  assert.match(readme,/PostgreSQL/);
  assert.match(readme,/Do not deploy the protected-file configuration unchanged to an ephemeral\/serverless filesystem/);
  assert.match(nextConfig,/Strict-Transport-Security/);
  assert.match(nextConfig,/max-age=31536000; includeSubDomains/);
});


test("enabled production Averidi Analyst requires DeepInfra Qwen3-32B and subscription billing configuration",()=>{
  const previous={...process.env};
  Object.assign(process.env,{NODE_ENV:"production",ANALYST_ENABLED:"true"});delete process.env.DEEPINFRA_API_KEY;delete process.env.ANALYST_MODEL_ENABLED;delete process.env.STRIPE_ANALYST_PRICE_ID;
  assert.equal(productionReadiness().checks.analyst,false);
  process.env.ANALYST_MODEL_ENABLED="true";process.env.ANALYST_MODEL_URL="https://api.deepinfra.com/v1/openai";process.env.ANALYST_MODEL="Qwen/Qwen3-32B";process.env.DEEPINFRA_API_KEY="test-key";
  assert.equal(productionReadiness().checks.analyst,false);
  process.env.STRIPE_ANALYST_PRICE_ID="price_analyst_monthly";
  process.env.ANALYST_MONTHLY_QUESTION_LIMIT="10";process.env.ANALYST_MONTHLY_MODEL_RUN_LIMIT="2";process.env.ANALYST_DATASET_LIMIT="1";process.env.ANALYST_SOURCE_LIMIT="1";
  assert.equal(productionReadiness().checks.analyst,true);
  process.env.ANALYST_MODEL="Qwen/Qwen3-14B";
  assert.equal(productionReadiness().checks.analyst,false);
  process.env=previous;
});

