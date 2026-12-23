import { constants } from "fs";
import { access,mkdir,open,unlink } from "fs/promises";
import path from "path";
import { db } from "@/lib/db/prisma";
import { productionPathContract } from "@/lib/production-paths";
import { localIntelligenceHealth } from "@/lib/analyst/intelligence";

async function writableDirectory(dir:string){
  try{await mkdir(dir,{recursive:true});await access(dir,constants.R_OK|constants.W_OK);const probe=path.join(dir,".averidi-write-probe-"+process.pid+"-"+Date.now());const f=await open(probe,"wx",0o600);await f.writeFile("ok");await f.close();await unlink(probe);return true}catch{return false}
}
export async function runtimeReadiness(){
  const contract=productionPathContract();let database=false;
  try{await db.$queryRawUnsafe("SELECT 1 AS ok");database=true}catch{}
  const [protectedStorage,backupStorage,intelligence]=await Promise.all([writableDirectory(contract.uploadRoot),writableDirectory(contract.backupRoot),localIntelligenceHealth()]);
  const analystIntelligence=process.env.ANALYST_ENABLED!=="true"||intelligence.ok;
  return{ready:contract.ready&&database&&protectedStorage&&backupStorage&&analystIntelligence,checks:{paths:contract.ready,database,protectedStorage,backupStorage,analystIntelligence}};
}
