import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp,mkdir,writeFile,rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { verifyBackupDirectory } from "../lib/backup";
import { productionPathContract } from "../lib/production-paths";

test("production path contract requires absolute separated durable locations",()=>{
  const previous={...process.env};
  Object.assign(process.env,{NODE_ENV:"production",DATABASE_URL:"postgresql://averidi:test@127.0.0.1:5432/averidi?schema=public",UPLOAD_ROOT:"/srv/averidi/uploads",BACKUP_ROOT:"/srv/averidi-backups"});
  const good=productionPathContract();assert.equal(good.ready,true);assert.equal(good.checks.postgresqlDatabase,true);
  process.env.UPLOAD_ROOT="./storage/uploads";assert.equal(productionPathContract().checks.absoluteUploadRoot,false);
  process.env=previous;
});

test("production readiness exposes liveness and runtime readiness without secrets",()=>{
  const live=readFileSync("app/api/health/live/route.ts","utf8"),ready=readFileSync("app/api/health/ready/route.ts","utf8");
  assert.match(live,/status:"live"/);assert.match(ready,/runtimeReadiness/);assert.match(ready,/status:ok\?200:503/);
  assert.doesNotMatch(ready,/STRIPE_SECRET_KEY|OPENAI_API_KEY|RESEND_API_KEY|CRON_SECRET/);
});

test("production backups use a PostgreSQL dump and checksum manifest",()=>{
  const backup=readFileSync("lib/backup.ts","utf8"),admin=readFileSync("app/api/admin/backup/route.ts","utf8");
  assert.match(backup,/pg_dump/);assert.match(backup,/sha256/);assert.match(backup,/manifest\.json/);assert.match(backup,/symbolic link/);
  assert.match(admin,/createTemporaryPostgresDump/);assert.match(admin,/averidi-database-backup\.dump/);
});

test("backup manifest verification detects tampered protected data",async()=>{
  const root=await mkdtemp(path.join(os.tmpdir(),"averidi-backup-test-")),uploads=path.join(root,"uploads");await mkdir(uploads);
  const database=Buffer.from("postgres-dump"),file=Buffer.from("customer-data");await writeFile(path.join(root,"database.dump"),database);await writeFile(path.join(uploads,"a.csv"),file);
  const digest=(value:Buffer)=>createHash("sha256").update(value).digest("hex");
  await writeFile(path.join(root,"manifest.json"),JSON.stringify({version:2,databaseEngine:"postgresql",database:{file:"database.dump",size:database.length,sha256:digest(database)},uploads:[{path:"a.csv",size:file.length,sha256:digest(file)}]}));
  await verifyBackupDirectory(root);await writeFile(path.join(uploads,"a.csv"),"tampered");
  await assert.rejects(()=>verifyBackupDirectory(root),/checksum verification failed/);await rm(root,{recursive:true,force:true});
});

test("backup restore is guarded and preserves pre-restore state",()=>{
  const restore=readFileSync("scripts/restore-production.ts","utf8");
  assert.match(restore,/RESTORE_CONFIRM/);assert.match(restore,/verifyBackupDirectory/);assert.match(restore,/pre-restore/);assert.match(restore,/NODE_ENV!=="production"/);
});

test("first production database baseline is explicitly one-time and empty-only",()=>{
  const baseline=readFileSync("scripts/baseline-production-db.ts","utf8"),lock=readFileSync("prisma/migrations/migration_lock.toml","utf8");
  assert.match(baseline,/ALLOW_PRODUCTION_BASELINE/);assert.match(baseline,/Refusing to baseline a non-empty PostgreSQL database/);assert.match(baseline,/migrate","deploy/);assert.match(baseline,/migrate","status/);assert.match(baseline,/exactly one reviewed PostgreSQL baseline migration/);assert.match(lock,/provider = "postgresql"/);
});

test("external verification checks Stripe webhook, Analyst intelligence and verified email domain",()=>{
  const verify=readFileSync("lib/integration-verification.ts","utf8"),route=readFileSync("app/api/admin/integrations/verify/route.ts","utf8");
  assert.match(verify,/webhookEndpoints\.list/);assert.match(verify,/matching\.length!==1/);assert.match(verify,/stripe\.balance\.retrieve/);assert.doesNotMatch(verify,/prices\.retrieve/);assert.match(verify,/localIntelligenceHealth/);assert.doesNotMatch(verify,/api\.openai\.com/);assert.match(verify,/api\.resend\.com\/domains/);assert.match(verify,/status==="verified"/);
  assert.match(route,/sameOrigin\(req\)/);assert.match(route,/isAdmin\(req\)/);
});

test("production preflight requires configuration, runtime and provider verification",()=>{
  const preflight=readFileSync("scripts/production-preflight.ts","utf8"),pkg=JSON.parse(readFileSync("package.json","utf8"));
  assert.match(preflight,/package-lock\.json/);assert.match(preflight,/productionReadiness/);assert.match(preflight,/runtimeReadiness/);assert.match(preflight,/verifyExternalIntegrations/);
  assert.equal(pkg.scripts["production:preflight"],"tsx scripts/production-preflight.ts");assert.equal(pkg.scripts["db:migrate:deploy"],"prisma migrate deploy");assert.equal(pkg.scripts["backup:production"],"tsx scripts/backup-production.ts");
});

test("cron invocation remains authenticated and host-agnostic",()=>{
  const cron=readFileSync("scripts/invoke-cron.ts","utf8");
  assert.match(cron,/NEXT_PUBLIC_URL/);assert.match(cron,/CRON_SECRET/);assert.match(cron,/authorization:"Bearer "/);assert.match(cron,/monthly","retention","analyst/);
});

test("legal production values are required instead of guessed",()=>{
  const terms=readFileSync("app/terms/page.tsx","utf8"),env=readFileSync(".env.example","utf8"),secrets=readFileSync("lib/server-secrets.ts","utf8");
  assert.doesNotMatch(terms,/LEGAL_CONTRACTING_ENTITY/);assert.match(terms,/LEGAL_GOVERNING_LAW/);assert.match(terms,/LEGAL_VENUE/);assert.match(terms,/Commercial Disclosure/);assert.doesNotMatch(terms,/Governing law, venue and any entity-specific contracting details should be stated/);
  assert.match(env,/LEGAL_CONTRACTING_ENTITY=""/);assert.match(secrets,/LEGAL_CONTRACTING_ENTITY/);assert.match(secrets,/legal:/);
});

test("security review is a hard production configuration gate",()=>{
  const env=readFileSync(".env.example","utf8"),secrets=readFileSync("lib/server-secrets.ts","utf8"),checklist=readFileSync("docs/production-launch-checklist.md","utf8"),pkg=JSON.parse(readFileSync("package.json","utf8"));
  assert.match(env,/PRODUCTION_SECURITY_REVIEWED="false"/);assert.match(secrets,/securityReview:/);assert.ok(checklist.includes("pinned to "+pkg.dependencies.next),"production checklist must match the Next.js version pinned in package.json");
});

test("Analyst data-preparation documentation matches retained duplicate rows",()=>{
  const ingest=readFileSync("lib/analyst/ingest.ts","utf8"),readme=readFileSync("README.md","utf8");
  assert.match(ingest,/EXACT_DUPLICATE_FLAG/);assert.match(ingest,/Rows were retained/);assert.match(readme,/flags exact duplicate rows without deleting them/);
});
