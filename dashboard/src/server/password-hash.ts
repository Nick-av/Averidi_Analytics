import {randomBytes,scrypt as scryptCb,timingSafeEqual} from 'node:crypto';

function deriveKey(password:string,salt:Buffer,options:{N:number;r:number;p:number;maxmem:number}){
 return new Promise<Buffer>((resolve,reject)=>scryptCb(password,salt,64,options,(error,key)=>error?reject(error):resolve(key as Buffer)));
}
const SCRYPT={N:131072,r:8,p:1,maxmem:256*1024*1024};

export async function hashPassword(password:string){
 const salt=randomBytes(16);
 const key=await deriveKey(password,salt,SCRYPT);
 return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('hex')}$${key.toString('hex')}`;
}

export function passwordHashNeedsUpgrade(stored:string){
 const parts=stored.split('$');
 return parts.length!==6||parts[0]!=='scrypt'||parts[1]!==String(SCRYPT.N)||parts[2]!==String(SCRYPT.r)||parts[3]!==String(SCRYPT.p);
}

export async function verifyPassword(password:string,stored:string){
 const parts=stored.split('$');
 let salt:string,hash:string,options:{N:number;r:number;p:number;maxmem:number};
 if(parts.length===3&&parts[0]==='scrypt'&&/^[a-f0-9]{32}$/.test(parts[1])&&/^[a-f0-9]{128}$/.test(parts[2])){
  // Existing accounts remain verifiable and are upgraded after their next successful login.
  salt=parts[1];hash=parts[2];options={N:16384,r:8,p:1,maxmem:64*1024*1024};
 }else if(parts.length===6&&parts[0]==='scrypt'&&parts[1]===String(SCRYPT.N)&&parts[2]===String(SCRYPT.r)&&parts[3]===String(SCRYPT.p)&&/^[a-f0-9]{32}$/.test(parts[4])&&/^[a-f0-9]{128}$/.test(parts[5])){
  salt=parts[4];hash=parts[5];options=SCRYPT;
 }else return false;
 const actual=await deriveKey(password,Buffer.from(salt,'hex'),options);
 return timingSafeEqual(actual,Buffer.from(hash,'hex'));
}
