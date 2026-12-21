import {NextResponse} from 'next/server';
import {readBoundedAuthJson} from '../../../../server/auth-request';
import {dashboardDb} from '../../../../server/db';
import {dashboardSameOrigin} from '../../../../server/request-origin';
import {normalizeEmail,validEmail,rateLimit,newToken,tokenHash,sendCredentialEmail,safeInvitationReturnPath} from '../../../../server/local-credentials';
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store'};
 if(!dashboardSameOrigin(request))return NextResponse.json({error:'INVALID_ORIGIN'},{status:403,headers});
 const parsed=await readBoundedAuthJson(request);if(!parsed.ok)return NextResponse.json({error:parsed.status===413?'REQUEST_TOO_LARGE':'INVALID_INPUT'},{status:parsed.status,headers});const body=parsed.value as {email?:unknown;next?:unknown},email=normalizeEmail(body.email),next=safeInvitationReturnPath(body.next);
 if(!validEmail(email))return NextResponse.json({error:'INVALID_INPUT'},{status:400,headers});
 if(!await rateLimit(request,'verify-email',email,4))return NextResponse.json({error:'RATE_LIMITED'},{status:429,headers});
 const response=()=>NextResponse.json({ok:true,message:'If verification is needed, a new link will be emailed.'},{headers});
 const user=await dashboardDb.dashboardUser.findUnique({where:{email},select:{id:true,emailVerifiedAt:true,passwordHash:true}});
 if(!user?.passwordHash||user.emailVerifiedAt)return response();
 const token=newToken();
 await dashboardDb.$transaction(async tx=>{
  await tx.dashboardCredentialToken.updateMany({where:{userId:user.id,kind:'VERIFY',consumedAt:null},data:{consumedAt:new Date()}});
  await tx.dashboardCredentialToken.create({data:{userId:user.id,kind:'VERIFY',tokenHash:tokenHash(token),expiresAt:new Date(Date.now()+86400000)}});
 });
 try{await sendCredentialEmail(request,email,'verify-reminder',token,next);}catch{return NextResponse.json({error:'EMAIL_UNAVAILABLE'},{status:503,headers});}
 return response();
}