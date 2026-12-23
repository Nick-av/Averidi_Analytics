import {spawnSync} from 'node:child_process';
import {lstat,mkdir,readdir,readFile,realpath} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const fail=(condition,code)=>{if(!condition)throw Error(code);};

export function parseOffsiteRemote(value){
 fail(typeof value==='string'&&value.length<=1024,'BACKUP_OFFSITE_REMOTE_REQUIRED');
 const match=/^([A-Za-z0-9][A-Za-z0-9_.-]{0,63}):(.+)$/.exec(value);
 fail(!!match,'BACKUP_OFFSITE_REMOTE_INVALID');
 const segments=match[2].split('/');
 fail(segments.every(part=>part&&part!=='.'&&part!=='..'&&!part.includes('\\')),'BACKUP_OFFSITE_REMOTE_INVALID');
 return {name:match[1],base:value.replace(/\/+$/,'')};
}
function run(binary,args){
 const result=spawnSync(binary,args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:1024*1024,env:process.env});
 if(result.error||result.status!==0)throw Error('BACKUP_OFFSITE_TRANSFER_FAILED');
 return result.stdout.trim();
}
async function privateRoot(folder){
 fail(path.isAbsolute(folder)&&path.normalize(folder)===folder,'BACKUP_PATH_INVALID');
 const info=await lstat(folder);
 fail(await realpath(folder)===folder&&info.isDirectory()&&!info.isSymbolicLink()&&(info.mode&0o077)===0,'BACKUP_PATH_INVALID');
 return folder;
}
export async function completeBackupDirectories(folder){
 await privateRoot(folder);
 const found=[];
 for(const entry of await readdir(folder,{withFileTypes:true})){
  if(!entry.isDirectory()||!/^dashboard-backup-\d{8}T\d{6}Z-[0-9a-f-]{36}$/.test(entry.name))continue;
  const directory=path.join(folder,entry.name),info=await lstat(directory);
  fail(!info.isSymbolicLink()&&(info.mode&0o077)===0,'BACKUP_PATH_INVALID');
  const manifestPath=path.join(directory,'manifest.json');
  let manifestInfo;try{manifestInfo=await lstat(manifestPath);}catch(error){if(error.code==='ENOENT')continue;throw error;}
  fail(manifestInfo.isFile()&&!manifestInfo.isSymbolicLink()&&(manifestInfo.mode&0o077)===0,'BACKUP_MANIFEST_INVALID');
  const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
  if(manifest?.version===1&&manifest.status==='COMPLETE')found.push({name:entry.name,directory});
 }
 return found.sort((a,b)=>a.name.localeCompare(b.name));
}
async function replicate(){
 const remote=parseOffsiteRemote(process.env.DASHBOARD_BACKUP_OFFSITE_REMOTE);
 const source=await privateRoot(path.resolve(process.env.DASHBOARD_BACKUP_ROOT??''));
 const binary=process.env.DASHBOARD_RCLONE_BIN??'rclone';
 const remotes=run(binary,['listremotes']).split(/\r?\n/).filter(Boolean);
 fail(remotes.includes(remote.name+':'),'BACKUP_OFFSITE_REMOTE_NOT_CONFIGURED');
 run(binary,['mkdir',remote.base]);
 const existing=new Set(run(binary,['lsf',remote.base,'--dirs-only']).split('\n').filter(Boolean).map(value=>value.endsWith('/')?value.slice(0,-1):value));
 const backups=await completeBackupDirectories(source);
 fail(backups.length>0,'BACKUP_OFFSITE_NO_COMPLETE_BACKUPS');
 let copied=0;
 for(const backup of backups){
  const final=remote.base+'/'+backup.name;
  if(existing.has(backup.name)){
   run(binary,['copy',backup.directory,final,'--immutable','--checksum','--transfers=4','--checkers=8']);
   run(binary,['check',backup.directory,final,'--one-way','--download']);
   const remoteFiles=run(binary,['lsf',final]).split('\n').filter(Boolean);
   if(!remoteFiles.includes('.offsite-verified'))run(binary,['touch',final+'/.offsite-verified']);
   copied++;
   continue;
  }
  const staging=remote.base+'/.averidi-dashboard-staging/'+backup.name+'.'+randomUUID();
  let staged=false;
  try{
   run(binary,['copy',backup.directory,staging,'--immutable','--checksum','--transfers=4','--checkers=8']);
   staged=true;
   run(binary,['check',backup.directory,staging,'--one-way','--download']);
   run(binary,['copy',staging,final,'--immutable','--checksum','--transfers=4','--checkers=8']);
   run(binary,['check',backup.directory,final,'--one-way','--download']);
   run(binary,['touch',final+'/.offsite-verified']);
   run(binary,['purge',staging]);
   staged=false;
   copied++;
  }catch(error){
   if(staged){try{run(binary,['purge',staging]);}catch{}}
   throw error;
  }
 }
 console.log(JSON.stringify({status:'VERIFIED',remote:remote.name,backups:copied,localCopiesRetained:true}));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 replicate().catch(error=>{console.error(error instanceof Error&&/^[A-Z_]+$/.test(error.message)?error.message:'BACKUP_OFFSITE_REPLICATION_FAILED');process.exitCode=1;});
}
