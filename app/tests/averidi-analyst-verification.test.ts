import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const migrationRoot="prisma/migrations";
const baselineName="20260930050000_postgresql_baseline";
const analystAccessOverrideMigration="20260930120000_add_analyst_access_override";
const customerMessageReadStateMigration="20260930130000_add_customer_message_read_state";
const notificationReadStateMigration="20260930140000_normalize_message_notification_read_state";
const risingCostsInsightMigration="20261015063000_add_rising_costs_insight";
const risingCostsWordingMigration="20261015130000_cleanup_rising_costs_wording";
const analyticsSampleWordingMigration="20261015140000_refine_analytics_sample_wording";
const risingCostsFeaturedImageMigration="20261016072000_backfill_rising_costs_featured_image";
const coreSmallBusinessInsightsMigration="20261016162000_restore_core_small_business_insights";
const baseline=()=>readFileSync(join(migrationRoot,baselineName,"migration.sql"),"utf8");

test("active Prisma history is the reviewed native PostgreSQL baseline",()=>{
  const present=readdirSync(migrationRoot,{withFileTypes:true}).filter(x=>x.isDirectory()).map(x=>x.name).sort();
  assert.deepEqual(present,[baselineName,analystAccessOverrideMigration,customerMessageReadStateMigration,notificationReadStateMigration,risingCostsInsightMigration,risingCostsWordingMigration,analyticsSampleWordingMigration,risingCostsFeaturedImageMigration,coreSmallBusinessInsightsMigration,"20261021000000_add_revenue_hiring_insight","20261022090000_publish_revenue_hiring_insight","20261122161000_add_affiliate_foundation","20261122173000_affiliate_commission_engine","20261122174500_classify_affiliate_subscription_service","20261122190000_affiliate_refund_dispute_adjustments","20261122191500_affiliate_adjustment_source_amount","20261122201500_affiliate_terms_acceptance_v2","20261123090000_affiliate_independent_auth","20261123110000_affiliate_payout_credit_accounting","20261123130000_affiliate_email_verification_registration","20261125010000_expand_insights_editorial_controls","20261125020000_make_rising_costs_insight_admin_managed"]);
  const sql=baseline();
  for(const table of ["AnalyticsWorkspace","AnalyticsDataset","AnalyticsDatasetVersion","AnalyticsField","AnalystMetric","AnalystConversation","AnalystMessage","AnalystRun","AnalystUsage","AnalystInsight","AnalystAlertRule","AnalystAlertEvent","AnalystSummarySchedule","AnalystSummary","AnalystForecast","AnalystScenario","AnalystAnomaly","AnalystPredictiveModel","AnalystModelJob","AnalystDataSource","AnalystDataReceipt","AnalystGoal","AnalystDatasetRelationship"])assert.match(sql,new RegExp('CREATE TABLE "'+table+'"'),table+" must be covered by the PostgreSQL baseline");
  assert.doesNotMatch(sql,/\bDATETIME\b|\bREAL\b/i);
  assert.doesNotMatch(sql,/\bDROP\s+(?:TABLE|COLUMN|INDEX)\b|\bDELETE\s+FROM\b/i);
  const overrideSql=readFileSync(join(migrationRoot,analystAccessOverrideMigration,"migration.sql"),"utf8");
  assert.match(overrideSql,/ALTER TABLE "User" ADD COLUMN "analystAccessOverride" TEXT NOT NULL DEFAULT 'DEFAULT'/);
  assert.doesNotMatch(overrideSql,/\bDROP\s+(?:TABLE|COLUMN|INDEX)\b|\bDELETE\s+FROM\b/i);
  const messageReadSql=readFileSync(join(migrationRoot,customerMessageReadStateMigration,"migration.sql"),"utf8");
  assert.match(messageReadSql,/ALTER TABLE "Message" ADD COLUMN "customerReadAt" TIMESTAMP\(3\)/);
  assert.match(messageReadSql,/CREATE INDEX "Message_orderId_senderRole_customerReadAt_idx"/);
  assert.doesNotMatch(messageReadSql,/\bDROP\s+(?:TABLE|COLUMN|INDEX)\b|\bDELETE\s+FROM\b/i);
  const notificationReadSql=readFileSync(join(migrationRoot,notificationReadStateMigration,"migration.sql"),"utf8");
  assert.match(notificationReadSql,/ALTER TABLE "Message" ADD COLUMN "adminReadAt" TIMESTAMP\(3\)/);
  assert.match(notificationReadSql,/ALTER TABLE "AdminNotification" ADD COLUMN "supportTicketId" TEXT/);
  assert.doesNotMatch(notificationReadSql,/\bDROP\s+(?:TABLE|COLUMN|INDEX)\b|\bDELETE\s+FROM\b/i);
  assert.match(readFileSync(join(migrationRoot,"migration_lock.toml"),"utf8"),/provider = "postgresql"/);
});

test("legacy SQLite migration history is archived outside active Prisma migrations",()=>{
  const archiveRoot="prisma/legacy-sqlite-migrations";
  const archived=readdirSync(archiveRoot,{withFileTypes:true}).filter(x=>x.isDirectory()).map(x=>x.name);
  for(const name of ["20260928180000_add_averidi_analyst","20260928190000_add_analyst_proactive","20260928203000_add_analyst_advanced","20260928220000_make_analyst_standalone_autonomous","20260929190000_harden_analyst_phase1","20260929203000_harden_analyst_phase2","20260930010000_add_analyst_summary_cadence","20260930020000_add_analyst_dataset_relationships"])assert.ok(archived.includes(name),name+" must remain archived for historical traceability");
});

test("Prisma schema retains all standalone Analyst migration targets",()=>{
  const schema=readFileSync("prisma/schema.prisma","utf8");
  for(const target of ["retentionDueAt DateTime?","sourcePath     String?","cleaningJson   String","semanticJson   String","modelRuns    Int","problemType      String","featureFieldsJson String","modelCardJson    String","model AnalystGoal","cadence     String","dayOfWeek   Int","model AnalystDatasetRelationship"])assert.ok(schema.includes(target),"schema is missing "+target);
});

test("CI keeps PostgreSQL migrations, Prisma, typecheck, tests and production build as hard gates",()=>{
  const workflow=readFileSync(".github/workflows/build.yml","utf8");
  assert.match(workflow,/workflow_dispatch:/);assert.match(workflow,/postgres:17/);assert.match(workflow,/npx prisma validate/);assert.match(workflow,/npx prisma generate/);assert.match(workflow,/npx prisma migrate deploy/);assert.doesNotMatch(workflow,/npx prisma db push/);assert.match(workflow,/npm run typecheck/);assert.match(workflow,/npm test/);assert.match(workflow,/npm run build/);assert.doesNotMatch(workflow,/continue-on-error:\s*true/);
});
