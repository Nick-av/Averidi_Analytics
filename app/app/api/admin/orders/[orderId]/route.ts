import { sameOrigin } from "@/lib/auth";
import{NextResponse}from"next/server";import{projectDataRetentionDueAt}from"@/lib/data-retention";import{db}from"@/lib/db/prisma";import{isAdmin}from"../../auth";import{notifyOrder}from"@/lib/notifications";const statuses=new Set(["DATA_REQUIRED","DATA_REVIEW","ANALYSIS","QUALITY_REVIEW","DELIVERED","COMPLETED","WAITING_FOR_CUSTOMER","REVISION_REQUESTED","ON_HOLD","CANCELLED"]);
export async function GET(req:Request,{params}:{params:Promise<{orderId:string}>}){
 if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
 const{orderId}=await params;
 const o=await db.order.findUnique({where:{id:orderId},include:{user:true,service:true,items:{orderBy:{createdAt:"asc"},include:{subscription:{include:{cycles:{orderBy:{periodStart:"desc"},include:{files:{orderBy:{createdAt:"asc"}}}}}}}},files:true,messages:{orderBy:{createdAt:"asc"},include:{file:true}},deliverables:{orderBy:{version:"desc"}},revisions:{orderBy:{createdAt:"desc"}},deadlineExtensions:{orderBy:{requestedAt:"desc"}},dataDeletionRequests:{orderBy:{requestedAt:"desc"}},refundRequests:{orderBy:{createdAt:"desc"}}}});
 if(!o)return NextResponse.json({error:"Order not found."},{status:404});
 const{accessToken:_accessToken,user,...safeOrder}=o;
 const{passwordHash:_passwordHash,...safeUser}=user;
 return NextResponse.json({...safeOrder,user:safeUser});
}
export async function PATCH(req:Request,{params}:{params:Promise<{orderId:string}>}){
 if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
 if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
 const{orderId}=await params;const b=await req.json();
 if(typeof b.workStatus!=="string"||!statuses.has(b.workStatus))return NextResponse.json({error:"Invalid work status."},{status:400});
 const before=await db.order.findUnique({where:{id:orderId}});if(!before)return NextResponse.json({error:"Order not found."},{status:404});
 const activeStatuses=new Set(["DATA_REVIEW","ANALYSIS","QUALITY_REVIEW"]);
 if(activeStatuses.has(b.workStatus)&&!before.commencedAt)return NextResponse.json({error:"Commence the project before moving it into active analytical work."},{status:409});
 const o=await db.$transaction(async tx=>{const now=new Date();const closing=b.workStatus==="COMPLETED"||b.workStatus==="CANCELLED";const reopening=(before.workStatus==="COMPLETED"||before.workStatus==="CANCELLED")&&!closing;if(reopening&&before.projectDataDeletedAt)throw new Error("Project data has already been deleted; this closed project cannot be reopened.");const closureAt=b.workStatus==="COMPLETED"?(before.completedAt??now):(before.cancelledAt??now);const lifecycle=closing?{completedAt:b.workStatus==="COMPLETED"?closureAt:before.completedAt,cancelledAt:b.workStatus==="CANCELLED"?closureAt:before.cancelledAt,projectDataRetentionDueAt:before.projectDataDeletedAt?null:projectDataRetentionDueAt(closureAt)}:reopening?{completedAt:null,cancelledAt:null,projectDataRetentionDueAt:null,projectDataRetentionHoldAt:null,projectDataRetentionHoldReason:null}:{};const updated=await tx.order.update({where:{id:orderId},data:{workStatus:b.workStatus,...lifecycle}});if(before.workStatus!==b.workStatus)await tx.auditLog.create({data:{userId:before.userId,orderId,actorRole:"ADMIN",action:"WORK_STATUS_CHANGED",metadata:JSON.stringify({from:before.workStatus,to:b.workStatus,projectDataRetentionDueAt:updated.projectDataRetentionDueAt?.toISOString()??null})}});return updated});
 if(before.workStatus!==b.workStatus)await notifyOrder(orderId,"STATUS_CHANGED","Order status updated","Your order status is now "+b.workStatus.replaceAll("_"," ").toLowerCase()+".");
 const{accessToken:_accessToken,...safeOrder}=o;
 return NextResponse.json({ok:true,order:safeOrder});
}