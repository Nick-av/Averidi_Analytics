import { mkdir,writeFile } from "fs/promises";
import path from "path";
import { PHASE4_REQUIRED_CHECKS } from "../lib/phase4-gate";
async function main(){
  const output=path.resolve(process.env.PHASE4_EVIDENCE_FILE||"artifacts/phase4-evidence.json"),now=new Date().toISOString();
  const checks=Object.fromEntries(PHASE4_REQUIRED_CHECKS.map(id=>[id,{status:"BLOCKED",evidence:"Not yet verified for this production candidate.",verifiedAt:now}]));
  const evidence={version:1,candidateCommit:process.env.PHASE4_CANDIDATE_COMMIT||"0000000000000000000000000000000000000000",productionUrl:process.env.PHASE4_BASE_URL||"https://www.averidi.com",environment:"production-candidate",checks};
  await mkdir(path.dirname(output),{recursive:true});await writeFile(output,JSON.stringify(evidence,null,2));console.log("Created "+output+" with every Phase 4 gate blocked until evidence is recorded.");
}
main().catch(error=>{console.error(error instanceof Error?error.message:error);process.exitCode=1});
