import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Prisma and CI use PostgreSQL",()=>{
  const schema=readFileSync("prisma/schema.prisma","utf8"),lock=readFileSync("prisma/migrations/migration_lock.toml","utf8"),ci=readFileSync(".github/workflows/build.yml","utf8");
  assert.match(schema,/provider = "postgresql"/);assert.doesNotMatch(schema,/provider = "sqlite"/);
  assert.match(lock,/provider = "postgresql"/);
  assert.match(ci,/image: postgres:17/);assert.match(ci,/DATABASE_URL: "postgresql:/);assert.doesNotMatch(ci,/file:\.\/ci\.db/);
});
test("production readiness requires PostgreSQL rather than a database file",()=>{
  const paths=readFileSync("lib/production-paths.ts","utf8"),secrets=readFileSync("lib/server-secrets.ts","utf8");
  assert.match(paths,/postgresqlDatabase/);assert.doesNotMatch(paths,/sqliteDatabasePath|rawSqlitePath/);
  assert.match(secrets,/postgresql-and-protected-filesystem/);assert.doesNotMatch(secrets,/stateful-local-sqlite/);
});
test("production database backup and restore use native PostgreSQL tools without putting DATABASE_URL in argv",()=>{
  const backup=readFileSync("lib/backup.ts","utf8"),restore=readFileSync("scripts/restore-production.ts","utf8");
  assert.match(backup,/pg_dump/);assert.match(backup,/pg_restore/);assert.match(backup,/PGPASSWORD/);
  assert.doesNotMatch(backup,/VACUUM INTO|createSqliteSnapshot|createTemporarySqliteSnapshot/);
  assert.match(restore,/restorePostgresDump/);assert.doesNotMatch(restore,/databasePath/);
});
test("guarded baseline refuses non-empty PostgreSQL databases",()=>{
  const baseline=readFileSync("scripts/baseline-production-db.ts","utf8");
  assert.match(baseline,/information_schema\.tables/);assert.match(baseline,/Refusing to baseline a non-empty PostgreSQL database/);
  assert.match(baseline,/migrate","deploy/);assert.match(baseline,/exactly one reviewed PostgreSQL baseline migration/);
});

test("PostgreSQL baseline generator archives SQLite history and uses Prisma diff",()=>{
  const generator=readFileSync("scripts/generate-postgresql-baseline.ts","utf8"),pkg=JSON.parse(readFileSync("package.json","utf8"));
  assert.match(generator,/prisma","migrate","diff"/);assert.match(generator,/--from-empty/);assert.match(generator,/--to-schema-datamodel/);
  assert.match(generator,/legacy-sqlite-migrations/);assert.match(generator,/DATETIME/);assert.match(generator,/REAL/);
  assert.equal(pkg.scripts["db:baseline:generate:postgresql"],"tsx scripts/generate-postgresql-baseline.ts");
});

test("local development contract uses PostgreSQL consistently",()=>{
  const compose=readFileSync("compose.dev.yml","utf8");
  const env=readFileSync(".env.development","utf8");
  const docs=readFileSync("docs/analyst-development-environment.md","utf8");
  const pkg=JSON.parse(readFileSync("package.json","utf8"));
  assert.match(compose,/image: postgres:17/);
  assert.match(env,/DATABASE_URL="postgresql:\/\//);
  assert.doesNotMatch(env,/DATABASE_URL="file:/);
  assert.doesNotMatch(docs,/DATABASE_URL="file:/);
  assert.equal(pkg.scripts["db:dev:up"],"docker compose -f compose.dev.yml up -d --wait");
  assert.equal(pkg.scripts["db:dev:down"],"docker compose -f compose.dev.yml down");
  assert.match(pkg.scripts["db:dev:migrate"],/DATABASE_URL=postgresql:\/\/averidi:averidi_dev@127\.0\.0\.1:5433\/averidi_dev/);
  assert.match(pkg.scripts["db:dev:seed"],/DATABASE_URL=postgresql:\/\/averidi:averidi_dev@127\.0\.0\.1:5433\/averidi_dev/);
  assert.match(pkg.scripts.dev,/DATABASE_URL=postgresql:\/\/averidi:averidi_dev@127\.0\.0\.1:5433\/averidi_dev/);
  assert.match(pkg.scripts.dev,/env -u ADMIN_EMAIL -u ADMIN_PASSWORD -u ADMIN_TOKEN/);
  const adminEmailLine=env.split("\n").find((line)=>line.trim().startsWith("ADMIN_EMAIL="));
  assert.ok(adminEmailLine,"local development must configure ADMIN_EMAIL");
  const adminEmail=adminEmailLine.split("=").slice(1).join("=").trim().replaceAll(String.fromCharCode(34),"");
  assert.match(adminEmail,/^[^\s@]+@[^\s@]+\.[^\s@]+$/,"ADMIN_EMAIL must be a valid configurable email address");
  assert.match(env,/ADMIN_PASSWORD="averidi-local-admin"/);
  assert.match(env,/ADMIN_TOKEN="averidi-local-admin-session-signing-key"/);
});

