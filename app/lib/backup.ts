import { createHash } from "crypto";
import { spawn } from "child_process";
import { cp,lstat,mkdir,readdir,readFile,rename,rm,stat,writeFile } from "fs/promises";
import path from "path";
import os from "os";
import { getBackupRoot,productionPathContract,isPostgresDatabaseUrl } from "@/lib/production-paths";
import { getUploadRoot } from "@/lib/storage";

async function sha256(file:string){const data=await readFile(file);return createHash("sha256").update(data).digest("hex")}
async function rejectSymlinks(root:string,current=root):Promise<void>{for(const name of await readdir(current).catch(()=>[])){const item=path.join(current,name),info=await lstat(item);if(info.isSymbolicLink())throw new Error("Backup refused because protected storage contains a symbolic link.");if(info.isDirectory())await rejectSymlinks(root,item)}}
async function fileManifest(root:string,current=root):Promise<Array<{path:string;size:number;sha256:string}>>{const out:Array<{path:string;size:number;sha256:string}>=[];for(const name of (await readdir(current).catch(()=>[])).sort()){const item=path.join(current,name),info=await lstat(item);if(info.isDirectory())out.push(...await fileManifest(root,item));else if(info.isFile())out.push({path:path.relative(root,item).replaceAll(path.sep,"/"),size:info.size,sha256:await sha256(item)})}return out}
function run(command:string,args:string[],env=process.env){return new Promise<void>((resolve,reject)=>{const child=spawn(command,args,{stdio:["ignore","ignore","pipe"],env});let stderr="";child.stderr.on("data",chunk=>stderr+=String(chunk));child.on("error",reject);child.on("close",code=>code===0?resolve():reject(new Error(command+" failed: "+stderr.trim())));})}
function postgresCliConfig(){const raw=process.env.DATABASE_URL??"";if(!isPostgresDatabaseUrl(raw))throw new Error("PostgreSQL DATABASE_URL is required.");const url=new URL(raw),database=decodeURIComponent(url.pathname.replace(/^\//,""));if(!database)throw new Error("PostgreSQL DATABASE_URL must include a database name.");return{args:["--host",url.hostname,"--port",url.port||"5432","--username",decodeURIComponent(url.username),"--dbname",database],env:{...process.env,PGPASSWORD:decodeURIComponent(url.password)}}}
export async function createPostgresDump(destination:string){
  const cli=postgresCliConfig();
  await mkdir(path.dirname(destination),{recursive:true});await rm(destination,{force:true});
  await run("pg_dump",["--format=custom","--no-owner","--no-privileges","--file",destination,...cli.args],cli.env);
  const info=await stat(destination);if(!info.isFile()||info.size===0)throw new Error("PostgreSQL dump was not created.");return destination;
}
export async function createTemporaryPostgresDump(){
  const dir=await import("fs/promises").then(x=>x.mkdtemp(path.join(os.tmpdir(),"averidi-db-"))),file=path.join(dir,"averidi-database-backup.dump");
  await createPostgresDump(file);return{file,cleanup:()=>rm(dir,{recursive:true,force:true})};
}
export async function createProductionBackup(){
  const contract=productionPathContract();if(!contract.ready)throw new Error("Production storage/database configuration does not satisfy the durable-storage contract.");
  const backupRoot=getBackupRoot(),uploadRoot=getUploadRoot(),stamp=new Date().toISOString().replace(/[:.]/g,"-"),finalDir=path.join(backupRoot,stamp),staging=finalDir+".partial";
  await rm(staging,{recursive:true,force:true});await mkdir(staging,{recursive:true});
  try{await rejectSymlinks(uploadRoot);const databaseFile=path.join(staging,"database.dump");await createPostgresDump(databaseFile);const uploadsDir=path.join(staging,"uploads");await mkdir(uploadsDir,{recursive:true});await cp(uploadRoot,uploadsDir,{recursive:true,force:false,errorOnExist:false});const manifest={version:2,databaseEngine:"postgresql",createdAt:new Date().toISOString(),database:{file:"database.dump",size:(await stat(databaseFile)).size,sha256:await sha256(databaseFile)},uploads:await fileManifest(uploadsDir)};await writeFile(path.join(staging,"manifest.json"),JSON.stringify(manifest,null,2),{mode:0o600});await rename(staging,finalDir);return{directory:finalDir,manifest}}catch(error){await rm(staging,{recursive:true,force:true});throw error}
}
export async function verifyBackupDirectory(directory:string){
  const manifest=JSON.parse(await readFile(path.join(directory,"manifest.json"),"utf8")) as {version:number;databaseEngine?:string;database:{file:string;size:number;sha256:string};uploads:Array<{path:string;size:number;sha256:string}>};
  if(manifest.version!==2||manifest.databaseEngine!=="postgresql")throw new Error("Unsupported backup manifest version or database engine.");
  const dbFile=path.join(directory,manifest.database.file),dbInfo=await stat(dbFile);if(dbInfo.size!==manifest.database.size||await sha256(dbFile)!==manifest.database.sha256)throw new Error("Backup database checksum verification failed.");
  for(const expected of manifest.uploads){const file=path.resolve(directory,"uploads",expected.path);if(!file.startsWith(path.resolve(directory,"uploads")+path.sep))throw new Error("Invalid backup manifest path.");const info=await stat(file);if(info.size!==expected.size||await sha256(file)!==expected.sha256)throw new Error("Backup upload checksum verification failed: "+expected.path)}
  return manifest;
}
export async function restorePostgresDump(file:string){
  const cli=postgresCliConfig();
  await run("pg_restore",["--clean","--if-exists","--no-owner","--no-privileges",...cli.args,file],cli.env);
}
