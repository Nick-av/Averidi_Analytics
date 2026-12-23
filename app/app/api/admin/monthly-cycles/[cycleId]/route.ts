import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { isAdmin } from "../../auth";
import { notifyUser } from "@/lib/notifications";

const workStatuses=new Set(["DATA_REQUESTED","DATA_RECEIVED","WAITING_FOR_CUSTOMER","ANALYSIS","QUALITY_REVIEW","DELIVERED"]);
const resolutionTypes=new Set(["REFUND_TO_BE_PROCESSED","CREDIT_TO_BE_APPLIED","OTHER"]);

export async function POST(req:Request,{params}:{params:Promise<{cycleId:string}>}){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
  const{cycleId}=await params;
  const body=await req.json();
  const action=String(body.action??"");
  const cycle=await db.monthlyCycle.findUnique({
    where:{id:cycleId},
    include:{files:{where:{role:"DELIVERABLE"}},subscription:{include:{orderItem:{select:{orderId:true}}}}},
  });
  if(!cycle)return NextResponse.json({error:"Monthly cycle not found."},{status:404});
  const orderId=cycle.subscription.orderItem?.orderId??null;
  const now=new Date();

  if(action==="SET_STATUS"){
    const status=String(body.status??"");
    const note=String(body.note??"").trim().slice(0,3000);
    if(!workStatuses.has(status))return NextResponse.json({error:"Invalid monthly-cycle status."},{status:400});
    if(cycle.deliveredAt&&status!=="DELIVERED")return NextResponse.json({error:"A delivered monthly cycle cannot be reopened through a status change."},{status:409});
    if(status==="DELIVERED"&&!cycle.files.length)return NextResponse.json({error:"Upload the monthly deliverable before marking this cycle delivered."},{status:409});
    if(status==="WAITING_FOR_CUSTOMER"&&!note)return NextResponse.json({error:"Record what data or information is needed from the customer."},{status:400});
    const updated=await db.monthlyCycle.update({
      where:{id:cycle.id},
      data:{
        status,
        notes:note||cycle.notes,
        waitingForCustomerAt:status==="WAITING_FOR_CUSTOMER"?(cycle.waitingForCustomerAt??now):(status==="DATA_RECEIVED"?null:cycle.waitingForCustomerAt),
        deliveredAt:status==="DELIVERED"?(cycle.deliveredAt??now):cycle.deliveredAt,
      },
    });
    await db.auditLog.create({
      data:{
        userId:cycle.subscription.userId,orderId,actorRole:"ADMIN",action:"MONTHLY_CYCLE_STATUS_CHANGED",
        metadata:JSON.stringify({cycleId:cycle.id,from:cycle.status,to:status,note:note||null}),
      },
    });
    if(status==="WAITING_FOR_CUSTOMER"){
      await notifyUser(cycle.subscription.userId,"MONTHLY_WAITING_FOR_CUSTOMER","Monthly Analytics needs customer information","This Monthly Analytics cycle is waiting for customer data or information. "+note,orderId??undefined);
    }else if(status==="DELIVERED"){
      await notifyUser(cycle.subscription.userId,"MONTHLY_CYCLE_DELIVERED","Monthly Analytics cycle delivered","This Monthly Analytics cycle has been marked delivered.",orderId??undefined);
    }
    return NextResponse.json({ok:true,cycle:updated});
  }

  if(action==="FLAG_SERVICE_ISSUE"){
    if(cycle.deliveredAt)return NextResponse.json({error:"A delivered monthly cycle cannot be reclassified as non-performance."},{status:409});
    const reason=String(body.reason??"").trim().slice(0,3000);
    if(!reason)return NextResponse.json({error:"Record why Averidi cannot provide the agreed monthly cycle."},{status:400});
    const updated=await db.monthlyCycle.update({
      where:{id:cycle.id},
      data:{status:"SERVICE_ISSUE",serviceIssueAt:cycle.serviceIssueAt??now,serviceIssueReason:reason,resolutionType:null,resolutionNote:null,resolutionRecordedAt:null,resolutionCompletedAt:null},
    });
    await db.auditLog.create({
      data:{userId:cycle.subscription.userId,orderId,actorRole:"ADMIN",action:"MONTHLY_SERVICE_ISSUE_FLAGGED",metadata:JSON.stringify({cycleId:cycle.id,reason})},
    });
    await notifyUser(cycle.subscription.userId,"MONTHLY_SERVICE_ISSUE","Monthly Analytics service issue","Averidi has recorded an issue affecting this Monthly Analytics cycle and will resolve it case by case. Reason: "+reason,orderId??undefined);
    return NextResponse.json({ok:true,cycle:updated});
  }

  if(action==="RESOLVE_SERVICE_ISSUE"){
    if(cycle.status!=="SERVICE_ISSUE")return NextResponse.json({error:"This cycle is not currently marked as a service issue."},{status:409});
    const resolutionType=String(body.resolutionType??"");
    const resolutionNote=String(body.resolutionNote??"").trim().slice(0,3000);
    if(!resolutionTypes.has(resolutionType))return NextResponse.json({error:"Choose a valid service-issue resolution."},{status:400});
    if(!resolutionNote)return NextResponse.json({error:"Record the resolution details."},{status:400});
    const updated=await db.monthlyCycle.update({
      where:{id:cycle.id},
      data:{resolutionType,resolutionNote,resolutionRecordedAt:now,resolutionCompletedAt:null},
    });
    await db.auditLog.create({
      data:{userId:cycle.subscription.userId,orderId,actorRole:"ADMIN",action:"MONTHLY_SERVICE_ISSUE_RESOLVED",metadata:JSON.stringify({cycleId:cycle.id,resolutionType,resolutionNote})},
    });
    await notifyUser(cycle.subscription.userId,"MONTHLY_SERVICE_ISSUE_RESOLVED","Monthly Analytics service issue updated","A resolution has been recorded for the affected Monthly Analytics cycle. "+resolutionNote,orderId??undefined);
    return NextResponse.json({ok:true,cycle:updated});
  }

  if(action==="COMPLETE_RESOLUTION"){
    if(cycle.status!=="SERVICE_ISSUE"||!cycle.resolutionRecordedAt||!cycle.resolutionType){
      return NextResponse.json({error:"Record the service-issue resolution before marking it completed."},{status:409});
    }
    if(cycle.resolutionCompletedAt)return NextResponse.json({ok:true,cycle});
    const completionNote=String(body.completionNote??"").trim().slice(0,3000);
    if(!completionNote)return NextResponse.json({error:"Record how the refund, credit or other remedy was actually completed."},{status:400});
    const updated=await db.monthlyCycle.update({
      where:{id:cycle.id},
      data:{resolutionCompletedAt:now,notes:completionNote},
    });
    await db.auditLog.create({
      data:{userId:cycle.subscription.userId,orderId,actorRole:"ADMIN",action:"MONTHLY_SERVICE_ISSUE_RESOLUTION_COMPLETED",metadata:JSON.stringify({cycleId:cycle.id,resolutionType:cycle.resolutionType,completionNote})},
    });
    await notifyUser(cycle.subscription.userId,"MONTHLY_SERVICE_ISSUE_COMPLETED","Monthly Analytics service issue resolved","The recorded remedy for the affected Monthly Analytics cycle has been completed. "+completionNote,orderId??undefined);
    return NextResponse.json({ok:true,cycle:updated});
  }

  return NextResponse.json({error:"Invalid action."},{status:400});
}
