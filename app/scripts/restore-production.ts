import { cp,rename,rm,stat } from "fs/promises";
import path from "path";
import { productionPathContract } from "../lib/production-paths";
import { restorePostgresDump,verifyBackupDirectory } from "../lib/backup";

async function main(){
  if(process.env.NODE_ENV!=="production")throw new Error("Restore must run with NODE_ENV=production.");
  if(process.env.RESTORE_CONFIRM!=="RESTORE_AVERIDI")throw new Error("Set RESTORE_CONFIRM=RESTORE_AVERIDI for an intentional restore.");
  const source=process.argv[2];if(!source)throw new Error("Usage: npm run restore:production -- /absolute/path/to/backup");
  const directory=path.resolve(source),manifest=await verifyBackupDirectory(directory),contract=productionPathContract();if(!contract.ready)throw new Error("Production database/storage configuration is not valid.");
  const stamp=new Date().toISOString().replace(/[:.]/g,"-"),uploadTarget=contract.uploadRoot,uploadStage=uploadTarget+".restore-"+stamp,uploadPrevious=uploadTarget+".pre-restore-"+stamp;
  await rm(uploadStage,{recursive:true,force:true});await cp(path.join(directory,"uploads"),uploadStage,{recursive:true,force:false});
  await restorePostgresDump(path.join(directory,manifest.database.file));
  try{await stat(uploadTarget);await rename(uploadTarget,uploadPrevious)}catch{}
  await rename(uploadStage,uploadTarget);
  console.log(JSON.stringify({ok:true,restoredFrom:directory,uploadsPrevious:uploadPrevious},null,2));
}
main().catch(error=>{console.error(error instanceof Error?error.message:error);process.exitCode=1});
