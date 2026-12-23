import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";
import { getServerOrderToken } from "@/lib/orders/access";
import { db } from "@/lib/db/prisma";
import OrderWorkspace from "@/components/order/OrderWorkspace";
import { BRAND } from "@/lib/brand";
import AccountPortalShell from "@/components/account/AccountPortalShell";
import { getServiceOptionFromResponses } from "@/lib/orders/display";
import MarkOrderMessagesRead from "@/components/account/MarkOrderMessagesRead";
export default async function Page({params,searchParams}:{params:Promise<{orderId:string}>;searchParams:Promise<{token?:string}>}){
 const {orderId}=await params; const {token}=await searchParams;
 if(token) redirect("/api/orders/"+orderId+"/access?token="+encodeURIComponent(token)+"&next="+encodeURIComponent("/orders/"+orderId));
 const sessionContext=await getSessionContext();
 const sessionUser=sessionContext?.user;
 const accessToken=await getServerOrderToken(orderId);
 const accountOrder=sessionUser?await db.order.findFirst({where:{id:orderId,userId:sessionUser.id},select:{id:true}}):null;
 if(!accessToken&&!accountOrder)return <main className="shell"><div className="card"><h1>Order link incomplete</h1><p>Open your order from the secure link provided after ordering.</p></div></main>;
 const order=accessToken
  ? await db.order.findFirst({where:{id:orderId,accessToken},include:{service:true,items:{orderBy:{createdAt:"asc"},include:{subscription:{select:{id:true,status:true,amount:true,currency:true,currentPeriodStart:true,currentPeriodEnd:true,cancelAtPeriodEnd:true,cancelRequestedAt:true,cancelEffectiveAt:true,cancelledAt:true,cycles:{orderBy:{periodStart:"desc"},select:{id:true,periodStart:true,periodEnd:true,status:true,dataReceivedAt:true,waitingForCustomerAt:true,deliveredAt:true,serviceIssueAt:true,serviceIssueReason:true,resolutionType:true,resolutionNote:true,resolutionRecordedAt:true,resolutionCompletedAt:true,notes:true,files:{where:{role:"DELIVERABLE"},orderBy:{version:"desc"},select:{id:true,name:true,size:true,mimeType:true,version:true,createdAt:true}}}}}}}},files:{orderBy:{createdAt:"asc"}},messages:{orderBy:{createdAt:"asc"},include:{file:true}},deliverables:{orderBy:{version:"desc"}},revisions:{orderBy:{createdAt:"desc"}},deadlineExtensions:{orderBy:{requestedAt:"desc"}},dataDeletionRequests:{orderBy:{requestedAt:"desc"}},refundRequests:{orderBy:{createdAt:"desc"},select:{id:true,reason:true,status:true,paidAmountCents:true,policyPercentage:true,policyAmountCents:true,approvedAmountCents:true,refundedAmountCents:true,decisionReason:true,exceptionReason:true,resolvedAt:true,createdAt:true}}}})
  : await db.order.findFirst({where:{id:orderId,userId:sessionUser!.id},include:{service:true,items:{orderBy:{createdAt:"asc"},include:{subscription:{select:{id:true,status:true,amount:true,currency:true,currentPeriodStart:true,currentPeriodEnd:true,cancelAtPeriodEnd:true,cancelRequestedAt:true,cancelEffectiveAt:true,cancelledAt:true,cycles:{orderBy:{periodStart:"desc"},select:{id:true,periodStart:true,periodEnd:true,status:true,dataReceivedAt:true,waitingForCustomerAt:true,deliveredAt:true,serviceIssueAt:true,serviceIssueReason:true,resolutionType:true,resolutionNote:true,resolutionRecordedAt:true,resolutionCompletedAt:true,notes:true,files:{where:{role:"DELIVERABLE"},orderBy:{version:"desc"},select:{id:true,name:true,size:true,mimeType:true,version:true,createdAt:true}}}}}}}},files:{orderBy:{createdAt:"asc"}},messages:{orderBy:{createdAt:"asc"},include:{file:true}},deliverables:{orderBy:{version:"desc"}},revisions:{orderBy:{createdAt:"desc"}},deadlineExtensions:{orderBy:{requestedAt:"desc"}},dataDeletionRequests:{orderBy:{requestedAt:"desc"}},refundRequests:{orderBy:{createdAt:"desc"},select:{id:true,reason:true,status:true,paidAmountCents:true,policyPercentage:true,policyAmountCents:true,approvedAmountCents:true,refundedAmountCents:true,decisionReason:true,exceptionReason:true,resolvedAt:true,createdAt:true}}}});
 if(!order)return <main className="shell"><div className="card"><h1>Order not found</h1></div></main>;
 const {accessToken:_accessToken,projectDataRetentionHoldReason:_holdReason,...customerOrder}=order;
 const workspace=<OrderWorkspace order={{...customerOrder,serviceOption:getServiceOptionFromResponses(order.questionnaireResponses)}}/>;
 if(accountOrder&&sessionUser){
  const unread=await db.message.count({where:{order:{userId:sessionUser.id},senderRole:"ADMIN",customerReadAt:null}});
  return <AccountPortalShell unread={unread} impersonating={sessionContext?.impersonating===true} customerName={sessionUser.name}><MarkOrderMessagesRead orderId={order.id}/><main className="order-workspace-page"><div className="order-workspace-nav"><a href="/account/orders">← All orders</a><span>Order #{order.number}</span></div>{workspace}</main></AccountPortalShell>;
 }
 return <main className="shell"><header className="top"><b className="brand">{BRAND.name}</b><span className="muted">Order #{order.number}</span><a className="muted" href="/account">My orders</a></header>{workspace}</main>;
}
