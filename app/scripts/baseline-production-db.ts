import { readdirSync } from "fs";
import { spawnSync } from "child_process";
import path from "path";
import { db } from "../lib/db/prisma";
import { isPostgresDatabaseUrl } from "../lib/production-paths";

function run(args:string[]){const command=process.platform==="win32"?"npx.cmd":"npx",result=spawnSync(command,args,{stdio:"inherit",env:process.env});if(result.status!==0)throw new Error(command+" "+args.join(" ")+" failed.");}
async function main(){
  if(process.env.NODE_ENV!=="production")throw new Error("Production baseline must run with NODE_ENV=production.");
  if(process.env.ALLOW_PRODUCTION_BASELINE!=="BASELINE_EMPTY_DATABASE")throw new Error("Set ALLOW_PRODUCTION_BASELINE=BASELINE_EMPTY_DATABASE for the one-time empty production database baseline.");
  if(!isPostgresDatabaseUrl())throw new Error("The production baseline requires a PostgreSQL DATABASE_URL.");
  const rows=await db.$queryRawUnsafe<Array<{table_name:string}>>("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations' LIMIT 1");
  if(rows.length)throw new Error("Refusing to baseline a non-empty PostgreSQL database. This command is only for first production initialization before customer data.");
  await db.$disconnect();
  const root=path.join(process.cwd(),"prisma","migrations"),migrations=readdirSync(root,{withFileTypes:true}).filter(x=>x.isDirectory()).map(x=>x.name).sort();
  const baselines=migrations.filter(name=>name.endsWith("_postgresql_baseline"));
  if(baselines.length!==1||migrations[0]!==baselines[0])throw new Error("Production initialization requires exactly one reviewed PostgreSQL baseline migration, and it must be the first migration.");
  run(["prisma","migrate","deploy"]);
  run(["prisma","migrate","status"]);
  console.log(JSON.stringify({ok:true,databaseEngine:"postgresql",appliedBaseline:baselines[0],appliedMigrations:migrations},null,2));
}
main().catch(error=>{console.error(error instanceof Error?error.message:error);process.exitCode=1}).finally(()=>db.$disconnect());
