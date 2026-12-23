import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { getServerOrderToken } from "@/lib/orders/access";
import { db } from "@/lib/db/prisma";
import { BRAND } from "@/lib/brand";
export default async function Page({searchParams}:{searchParams:Promise<{orderId?:string;token?:string}>}){
 const {orderId,token}=await searchParams; if(!orderId)return <main className="shell"><div className="card"><h1>Payment not completed</h1><p>Return to your order payment link to try again.</p></div></main>;
 if(token)redirect("/api/orders/"+orderId+"/access?token="+encodeURIComponent(token)+"&next="+encodeURIComponent("/payment/failed?orderId="+orderId));
 const accessToken=await getServerOrderToken(orderId); const order=accessToken?await db.order.findFirst({where:{id:orderId,accessToken},include:{service:true}}):null;
 if(!order)return <main className="shell"><div className="card"><h1>Payment not completed</h1><p>Return to your order payment link to try again.</p></div></main>;
 return <main className="transaction-shell"><div className="transaction-brand"><Image src={BRAND.logoPath} alt={BRAND.name} width={772} height={146}/><span>{BRAND.descriptor}</span></div><div className="card transaction-result"><p className="muted">Order #{order.number}</p><h1>Payment not completed</h1><p>Your order is saved. You can return to payment whenever you are ready.</p><div className="row"><span>Payment status</span><b>{order.paymentStatus==="FAILED"?"FAILED":"UNPAID"}</b></div><Link className="button" href={"/checkout/"+order.id}>Return to payment</Link></div></main>;
}
