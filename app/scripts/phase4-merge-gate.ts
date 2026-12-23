import { existsSync,readFileSync } from "fs";
import { execFileSync } from "child_process";
import path from "path";
import { validatePhase4Evidence } from "../lib/phase4-gate";

function git(args:string[]){return execFileSync("git",args,{encoding:"utf8"}).trim()}
function main(){
  const evidenceFile=path.resolve(process.env.PHASE4_EVIDENCE_FILE||"artifacts/phase4-evidence.json");
  if(!existsSync("package-lock.json"))throw new Error("Merge gate blocked: package-lock.json is not committed.");
  if(!existsSync(evidenceFile))throw new Error("Merge gate blocked: Phase 4 evidence file does not exist.");
  const evidence=JSON.parse(readFileSync(evidenceFile,"utf8")),validation=validatePhase4Evidence(evidence);
  if(!validation.ok)throw new Error("Merge gate blocked:\n- "+validation.errors.join("\n- "));
  const branch=git(["branch","--show-current"]),head=git(["rev-parse","HEAD"]);
  if(!["feature/averidi-analyst","integration/averidi-analyst"].includes(branch))throw new Error("Merge gate must run from the Analyst feature or integration branch.");
  if(head!==evidence.candidateCommit)throw new Error("Evidence commit does not match the current candidate commit.");
  const dirty=git(["status","--porcelain"]);if(dirty)throw new Error("Merge gate requires a clean working tree.");
  execFileSync("git",["merge-base","--is-ancestor","main","HEAD"],{stdio:"ignore"});
  console.log(JSON.stringify({ok:true,branch,commit:head,productionUrl:evidence.productionUrl,checks:"all Phase 4 evidence passed"},null,2));
}
try{main()}catch(error){console.error(error instanceof Error?error.message:error);process.exitCode=1}
