import {NextResponse} from "next/server";
import {sameOrigin} from "@/lib/auth";
import {getAuthorizedOrder} from "@/lib/orders/authorization";
import {db} from "@/lib/db/prisma";

export async function DELETE(req:Request,{params}:{params:Promise<{paypalOrderId:string}>}){
 if(!sameOrigin(req))return NextResponse.json({error:"Invalid request origin."},{status:403});
 const {paypalOrderId}=await params;const body=await req.json().catch(()=>({})) as {orderId?:string};const orderId=String(body.orderId||"");
 const authorized=await getAuthorizedOrder(req,orderId,"");
 if(!authorized)return NextResponse.json({error:"Order not found."},{status:404});
 await db.order.updateMany({where:{id:authorized.order.id,paymentStatus:"PENDING",paymentSessionId:"PAYPAL-"+paypalOrderId},data:{paymentStatus:"UNPAID",paymentSessionId:null}});
 return NextResponse.json({ok:true});
}
