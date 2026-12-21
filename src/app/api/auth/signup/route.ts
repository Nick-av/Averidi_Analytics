import {randomUUID} from 'node:crypto';
import {readBoundedAuthJson} from '../../../../server/auth-request';
import {NextResponse} from 'next/server';
import {dashboardDb} from '../../../../server/db';
import {dashboardSameOrigin} from '../../../../server/request-origin';
import {normalizeEmail,validEmail,validPassword,hashPassword,newToken,tokenHash,rateLimit,sendCredentialEmail,credentialEmailConfigured,safeInvitationReturnPath} from '../../../../server/local-credentials';
import {enqueueDashboardAffiliateDelivery,verifyDashboardAffiliateReferralToken,deliverPendingDashboardAffiliateDeliveries} from '../../../../features/affiliate/attribution';
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store'};if(!dashboardSameOrigin(request))return NextResponse.json({error:'INVALID_ORIGIN'},{status:403,headers});if(!credentialEmailConfigured())return NextResponse.json({error:'EMAIL_NOT_CONFIGURED'},{status:503,headers});
 try{
  const parsed=await readBoundedAuthJson(request);if(!parsed.ok)return NextResponse.json({error:parsed.status===413?'REQUEST_TOO_LARGE':'INVALID_INPUT'},{status:parsed.status,headers});
  const body=parsed.value as {email?:unknown;password?:unknown;name?:unknown;next?:unknown;affiliateReferralToken?:unknown},email=normalizeEmail(body.email),password=body.password,name=String(body.name??'').trim(),next=safeInvitationReturnPath(body.next);
  if(!validEmail(email)||!validPassword(password)||name.length<2||name.length>100)return NextResponse.json({error:'INVALID_INPUT'},{status:400,headers});if(!await rateLimit(request,'signup',email,5))return NextResponse.json({error:'RATE_LIMITED'},{status:429,headers});
  if(await dashboardDb.dashboardUser.findUnique({where:{email},select:{id:true}}))return NextResponse.json({error:'ACCOUNT_EXISTS'},{status:409,headers});
  const id=randomUUID(),token=newToken(),passwordHash=await hashPassword(password),affiliateReferralToken=verifyDashboardAffiliateReferralToken(body.affiliateReferralToken)?body.affiliateReferralToken as string:null;
  await dashboardDb.$transaction(async tx=>{
   await tx.dashboardUser.create({data:{id,externalSubject:'dashboard-local|'+id,email,displayName:name,passwordHash,affiliateReferralToken,credentialTokens:{create:{kind:'VERIFY',tokenHash:tokenHash(token),expiresAt:new Date(Date.now()+86400000)}}}});
   if(affiliateReferralToken)await enqueueDashboardAffiliateDelivery(tx,'dashboard-signup:'+id,{eventType:'CUSTOMER_REGISTERED',dashboardUserId:id,clickToken:affiliateReferralToken});
  });
  try{await sendCredentialEmail(request,email,'verify',token,next);}catch{await dashboardDb.$transaction(async tx=>{await tx.dashboardAffiliateDelivery.deleteMany({where:{eventKey:'dashboard-signup:'+id}});await tx.dashboardUser.deleteMany({where:{id,emailVerifiedAt:null}});});return NextResponse.json({error:'EMAIL_UNAVAILABLE'},{status:503,headers});}
  await deliverPendingDashboardAffiliateDeliveries().catch(()=>undefined);return NextResponse.json({ok:true},{status:201,headers});
 }catch{return NextResponse.json({error:'REGISTRATION_UNAVAILABLE'},{status:503,headers});}
}
