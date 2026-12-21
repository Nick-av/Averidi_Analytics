import {auditedWrite} from '../audit/service';
import {z} from 'zod';
import {dashboardDb as db} from '../../server/db';
import {hashPassword,validPassword,verifyPassword} from '../../server/local-credentials';
import type {VerifiedDashboardActor as Actor} from '../../server/workspace-access';
const displayName=z.string().trim().min(1).max(120).nullable();
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('PROFILE'),displayName,expectedDisplayName:displayName}).strict(),
 z.object({action:z.literal('REVOKE_SESSION'),id:z.string().min(1).max(128)}).strict(),
 z.object({action:z.literal('CHANGE_PASSWORD'),currentPassword:z.string().min(1).max(128),newPassword:z.string().refine(validPassword,'Password must be 12–128 characters'),confirmPassword:z.string().min(1).max(128)}).strict(),
]);
export async function readAccount(actor:Actor,currentSessionId?:string){
 const [profile,sessions]=await Promise.all([db.dashboardUser.findUniqueOrThrow({where:{id:actor.userId},select:{displayName:true}}),db.dashboardSession.findMany({where:{userId:actor.userId,revokedAt:null,expiresAt:{gt:new Date()}},select:{id:true,createdAt:true,expiresAt:true},orderBy:{createdAt:'desc'},take:100})]);
 return {erasureAvailable:process.env.DASHBOARD_ACCOUNT_ERASURE_ENABLED==='true',profile,sessions:sessions.map(s=>({...s,current:s.id===currentSessionId}))};
}
export async function updateAccount(actor:Actor,input:unknown,currentSessionId?:string){
 const p=schema.safeParse(input);if(!p.success)throw Error('INVALID_QUERY');const c=p.data;
 if(c.action==='PROFILE'){
  const changed=await auditedWrite(actor,tx=>tx.dashboardUser.updateMany({where:{id:actor.userId,displayName:c.expectedDisplayName},data:{displayName:c.displayName}}));if(!changed.count)throw Error('VERSION_CONFLICT');return {ok:true};
 }
 if(c.action==='REVOKE_SESSION'){
  const changed=await auditedWrite(actor,tx=>tx.dashboardSession.updateMany({where:{id:c.id,userId:actor.userId,revokedAt:null,expiresAt:{gt:new Date()}},data:{revokedAt:new Date()}}));if(!changed.count)throw Error('NOT_FOUND');return {ok:true};
 }
 if(!currentSessionId)throw Error('UNAUTHORIZED');
 if(c.newPassword!==c.confirmPassword)throw Error('PASSWORD_CONFIRMATION_MISMATCH');
 if(c.currentPassword===c.newPassword)throw Error('PASSWORD_UNCHANGED');
 const user=await db.dashboardUser.findUnique({where:{id:actor.userId},select:{passwordHash:true}});
 if(!user?.passwordHash||!await verifyPassword(c.currentPassword,user.passwordHash))throw Error('INVALID_CURRENT_PASSWORD');
 const passwordHash=await hashPassword(c.newPassword);
 const changed=await auditedWrite(actor,async tx=>{
  const updated=await tx.dashboardUser.updateMany({where:{id:actor.userId,passwordHash:user.passwordHash},data:{passwordHash}});
  if(!updated.count)throw Error('VERSION_CONFLICT');
  await tx.dashboardSession.updateMany({where:{userId:actor.userId,id:{not:currentSessionId},revokedAt:null},data:{revokedAt:new Date()}});
  await tx.dashboardCredentialToken.updateMany({where:{userId:actor.userId,kind:'RESET',consumedAt:null},data:{consumedAt:new Date()}});
  return updated;
 });
 if(!changed.count)throw Error('VERSION_CONFLICT');
 return {ok:true,passwordChanged:true,otherSessionsRevoked:true};
}
