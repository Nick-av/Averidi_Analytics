import path from "path";
import { getUploadRoot } from "@/lib/storage";

function isInside(parent:string,child:string){const rel=path.relative(parent,child);return rel!==""&&!rel.startsWith(".."+path.sep)&&rel!==".."&&!path.isAbsolute(rel)}
export function isPostgresDatabaseUrl(databaseUrl=process.env.DATABASE_URL??""){try{const protocol=new URL(databaseUrl).protocol;return protocol==="postgresql:"||protocol==="postgres:"}catch{return false}}
export function getBackupRoot(){return path.resolve(/* turbopackIgnore: true */ process.env.BACKUP_ROOT||path.join(process.cwd(),"storage","backups"))}
export function productionPathContract(){
  const databaseUrl=process.env.DATABASE_URL??"",uploadRoot=getUploadRoot(),backupRoot=getBackupRoot(),publicRoot=path.resolve(process.cwd(),"public"),production=process.env.NODE_ENV==="production";
  const checks={
    postgresqlDatabase:isPostgresDatabaseUrl(databaseUrl),
    absoluteUploadRoot:!production||!!process.env.UPLOAD_ROOT&&path.isAbsolute(process.env.UPLOAD_ROOT),
    absoluteBackupRoot:!production||!!process.env.BACKUP_ROOT&&path.isAbsolute(process.env.BACKUP_ROOT),
    protectedUploadRoot:!isInside(publicRoot,uploadRoot)&&uploadRoot!==publicRoot,
    protectedBackupRoot:!isInside(publicRoot,backupRoot)&&backupRoot!==publicRoot,
    separatedBackupRoot:backupRoot!==uploadRoot&&!isInside(uploadRoot,backupRoot)&&!isInside(backupRoot,uploadRoot),
  };
  return{checks,ready:Object.values(checks).every(Boolean),uploadRoot,backupRoot};
}
