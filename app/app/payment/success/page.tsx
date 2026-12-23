import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { getServerOrderToken } from "@/lib/orders/access";
import { db } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth";
import { BRAND } from "@/lib/brand";
export default async function Page({searchParams}:{searchParams:Promise<{orderId?:string;token?:string;session_id?:string}>}){
 const {orderId,token,session_id}=await searchParams; if(!orderId)return <main className="shell"><div className="card"><h1>Payment received</h1><p>Your payment page returned without an order reference.</p></div></main>;
 if(token)redirect("/api/orders/"+orderId+"/access?token="+encodeURIComponent(token)+"&next="+encodeURIComponent("/payment/success?orderId="+orderId));
 const sessionUser=await getSessionUser();
 const accessToken=await getServerOrderToken(orderId);
 const accountOrder=sessionUser?await db.order.findFirst({where:{id:orderId,userId:sessionUser.id},select:{id:true}}):null;
 if(!accessToken&&!accountOrder)return <main className="shell"><div className="card"><h1>Payment received</h1><p>Open the payment link from your order confirmation.</p></div></main>;
 const order=accessToken
  ? await db.order.findFirst({where:{id:orderId,accessToken},include:{service:true}})
  : await db.order.findFirst({where:{id:orderId,userId:sessionUser!.id},include:{service:true}}); if(!order)return <main className="shell"><div className="card"><h1>Order not found</h1></div></main>;
 return <main className="transaction-shell"><div className="transaction-brand"><Image src={BRAND.logoPath} alt={BRAND.name} width={772} height={146}/><span>{BRAND.descriptor}</span></div><div className="success transaction-result"><p className="muted">Order #{order.number}</p><h1>{["PAID","PARTIALLY_REFUNDED","REFUNDED"].includes(order.paymentStatus)?"Payment settled":"Payment submitted"}</h1><p>{order.paymentStatus==="PAID"?"Your payment for "+order.service.name+" is confirmed. We’ll now review your project details and available data.":["PARTIALLY_REFUNDED","REFUNDED"].includes(order.paymentStatus)?"This order has a recorded refund status. No new one-time payment is due.":"Your payment is being confirmed. We will update the order when the payment provider confirms it."}</p><div className="row"><span>Payment status</span><b>{order.paymentStatus}</b></div><Link className="button" href={"/account"}>Open project workspace ↗</Link></div></main>;
}
