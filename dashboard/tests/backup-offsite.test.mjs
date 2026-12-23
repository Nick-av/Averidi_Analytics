import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,chmod,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {parseOffsiteRemote,completeBackupDirectories} from '../scripts/replicate-dashboard-backups.mjs';

test('off-site target must be a named configured remote and a safe non-root path',()=>{
 assert.deepEqual(parseOffsiteRemote('averidi-vault:dashboard/production'),{name:'averidi-vault',base:'averidi-vault:dashboard/production'});
 assert.throws(()=>parseOffsiteRemote('/mnt/backup'),/BACKUP_OFFSITE_REMOTE_INVALID/);
 assert.throws(()=>parseOffsiteRemote('averidi-vault:'),/BACKUP_OFFSITE_REMOTE_INVALID/);
 assert.throws(()=>parseOffsiteRemote('averidi-vault:dashboard/../other'),/BACKUP_OFFSITE_REMOTE_INVALID/);
 assert.throws(()=>parseOffsiteRemote('averidi-vault:dashboard\\\\other'),/BACKUP_OFFSITE_REMOTE_INVALID/);
});

test('replication selects only private, complete Dashboard backup directories',async()=>{
 const folder=await mkdtemp(path.join(tmpdir(),'averidi-offsite-'));
 await chmod(folder,0o700);
 const complete='dashboard-backup-20261207T020000Z-12345678-1234-1234-1234-123456789abc';
 const incomplete='dashboard-backup-20261207T030000Z-12345678-1234-1234-1234-123456789abc';
 try{
  await mkdir(path.join(folder,complete),{mode:0o700});
  await writeFile(path.join(folder,complete,'manifest.json'),JSON.stringify({version:1,status:'COMPLETE'}),{mode:0o600});
  await mkdir(path.join(folder,incomplete),{mode:0o700});
  await writeFile(path.join(folder,incomplete,'manifest.json'),JSON.stringify({version:1,status:'IN_PROGRESS'}),{mode:0o600});
  assert.deepEqual((await completeBackupDirectories(folder)).map(item=>item.name),[complete]);
 }finally{await rm(folder,{recursive:true,force:true});}
});
