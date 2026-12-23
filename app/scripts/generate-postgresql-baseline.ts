import { mkdir,readdir,readFile,rename,rm,writeFile } from "fs/promises";
import { spawnSync } from "child_process";
import path from "path";

const MIGRATIONS=path.join(process.cwd(),"prisma","migrations");
const ARCHIVE=path.join(process.cwd(),"prisma","legacy-sqlite-migrations");
const BASELINE="20260930050000_postgresql_baseline";

function prismaDiff(){
  const command=process.platform==="win32"?"npx.cmd":"npx";
  const result=spawnSync(command,["prisma","migrate","diff","--from-empty","--to-schema-datamodel","prisma/schema.prisma","--script"],{encoding:"utf8",env:process.env});
  if(result.status!==0)throw new Error(result.stderr||"Prisma PostgreSQL baseline generation failed.");
  if(!result.stdout.includes('CREATE TABLE'))throw new Error("Prisma did not generate a complete PostgreSQL baseline.");
  if(/\bDATETIME\b|\bREAL\b/.test(result.stdout))throw new Error("Generated baseline contains SQLite-specific column types.");
  return result.stdout;
}
async function main(){
  const lock=await readFile(path.join(MIGRATIONS,"migration_lock.toml"),"utf8");
  if(!/provider = "postgresql"/.test(lock))throw new Error("migration_lock.toml must use PostgreSQL before baseline generation.");
  const entries=(await readdir(MIGRATIONS,{withFileTypes:true})).filter(x=>x.isDirectory()).map(x=>x.name).sort();
  if(entries.includes(BASELINE))throw new Error("PostgreSQL baseline already exists.");
  if(!entries.length)throw new Error("No legacy SQLite migration history was found to archive.");
  const sql=prismaDiff();
  await mkdir(ARCHIVE,{recursive:true});
  for(const name of entries){
    const source=path.join(MIGRATIONS,name),target=path.join(ARCHIVE,name);
    await rm(target,{recursive:true,force:true});await rename(source,target);
  }
  const baselineDir=path.join(MIGRATIONS,BASELINE);await mkdir(baselineDir,{recursive:true});
  await writeFile(path.join(baselineDir,"migration.sql"),sql,{encoding:"utf8",mode:0o600});
  await writeFile(path.join(ARCHIVE,"README.md"),[
    "# Legacy SQLite migration history",
    "",
    "These migrations are retained for historical traceability only. They are not part of the active Prisma migration chain after the PostgreSQL migration.",
    "Git history remains authoritative for the commits in which they were originally applied.",
    "",
    "The active PostgreSQL baseline is generated directly from prisma/schema.prisma with Prisma migrate diff.",
    "",
  ].join("\n"));
  console.log(JSON.stringify({ok:true,baseline:BASELINE,archived:entries},null,2));
}
main().catch(error=>{console.error(error instanceof Error?error.message:error);process.exitCode=1});
