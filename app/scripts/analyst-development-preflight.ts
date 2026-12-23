import { readFileSync } from "node:fs";
import { localIntelligenceConfiguration,localIntelligenceHealth } from "../lib/analyst/intelligence";
import { productionPathContract } from "../lib/production-paths";

function mark(ok:boolean,detail:string){return{ok,detail}}
function loadDevelopmentEnvironment(){
  const content=readFileSync(".env.development","utf8");
  for(const line of content.split(/\r?\n/)){
    const trimmed=line.trim();
    if(!trimmed||trimmed.startsWith("#"))continue;
    const match=trimmed.match(/^([A-Z0-9_]+)=(.*)$/);
    if(!match)continue;
    const [,key,raw]=match;
    const value=raw.trim();
    process.env[key]=value.length>=2&&((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))?value.slice(1,-1):value;
  }
}
async function main(){
  loadDevelopmentEnvironment();
  const paths=productionPathContract(),intelligence=localIntelligenceConfiguration(),health=await localIntelligenceHealth();
  const development=process.env.NODE_ENV!=="production";
  const checks={
    mode:mark(development,"Run this diagnostic in development; production uses production:preflight."),
    database:mark(!!process.env.DATABASE_URL,"DATABASE_URL is "+(process.env.DATABASE_URL?"configured.":"missing.")),
    analyst:mark(process.env.ANALYST_ENABLED==="true","ANALYST_ENABLED must be true to exercise the customer Analyst workflow."),
    paths:mark(paths.checks.postgresqlDatabase&&paths.checks.protectedUploadRoot&&paths.checks.protectedBackupRoot&&paths.checks.separatedBackupRoot,"Development storage must use PostgreSQL and keep uploads/backups protected, separated and outside public."),
    intelligence:mark(health.ok,health.detail),
    localModel:mark(intelligence.valid&&(!intelligence.enabled||health.ok),intelligence.enabled?health.detail:"Self-hosted natural-language enhancement is disabled; deterministic Analyst mode is available."),
  };
  const ready=Object.values(checks).every(x=>x.ok);
  console.log(JSON.stringify({ready,checks,paths:{database:"PostgreSQL",uploadRoot:paths.uploadRoot,backupRoot:paths.backupRoot},intelligence:{enabled:intelligence.enabled,model:intelligence.model||null}},null,2));
  if(!ready)process.exitCode=1;
}
main().catch(error=>{console.error(error instanceof Error?error.message:error);process.exitCode=1});
