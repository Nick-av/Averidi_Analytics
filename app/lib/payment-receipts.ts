import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "@cantoo/pdf-lib";
import { promises as fs } from "fs";
import path from "path";
import { createHash } from "crypto";
import { db } from "@/lib/db/prisma";
import { BRAND } from "@/lib/brand";
import { sendEmailWithAttachments } from "@/lib/notifications";

type ReceiptInput={
  providerPaymentId:string;
  subscriptionId:string;
  userId:string;
  customerName:string;
  companyName:string|null;
  email:string;
  productName:string;
  amountCents:number;
  currency:string;
  periodStart:Date|null;
  periodEnd:Date|null;
  paidAt:Date;
  paymentMethod:string;
};

const W=612,H=792,M=54,BLACK=rgb(.09,.09,.09),MUTED=rgb(.38,.38,.38),LINE=rgb(.84,.84,.84);
function ascii(v:unknown){return String(v??"").replace(/[–—]/g,"-").replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/…/g,"...").replace(/[^\x20-\x7E\n]/g,"?")}
function money(cents:number,currency:string){return new Intl.NumberFormat("en-US",{style:"currency",currency:currency.toUpperCase()}).format(cents/100)}
function date(v:Date|null){return v?new Intl.DateTimeFormat("en-US",{year:"numeric",month:"long",day:"numeric",timeZone:"UTC"}).format(v):"-"}
function receiptNumber(providerId:string){return "RCT-"+createHash("sha256").update(providerId).digest("hex").slice(0,12).toUpperCase()}
function wrap(text:string,font:PDFFont,size:number,width:number){const words=ascii(text).replace(/\s+/g," ").trim().split(" ").filter(Boolean);const lines:string[]=[];let current="";for(const word of words){const candidate=current?current+" "+word:word;if(font.widthOfTextAtSize(candidate,size)<=width)current=candidate;else{if(current)lines.push(current);current=word}}if(current)lines.push(current);return lines.length?lines:[""]}

async function logo(pdf:PDFDocument){try{return await pdf.embedPng(await fs.readFile(path.join(process.cwd(),"public",BRAND.logoPath.replace(/^\//,""))))}catch{return null}}

async function buildReceipt(input:ReceiptInput,number:string){
  const pdf=await PDFDocument.create();const regular=await pdf.embedFont(StandardFonts.Helvetica);const bold=await pdf.embedFont(StandardFonts.HelveticaBold);const image:PDFImage|null=await logo(pdf);let page!:PDFPage;let y=0;
  const newPage=()=>{page=pdf.addPage([W,H]);y=H-M;if(image){const scale=Math.min(160/image.width,44/image.height);page.drawImage(image,{x:M,y:y-34,width:image.width*scale,height:image.height*scale})}else page.drawText("AVERIDI",{x:M,y:y-22,size:22,font:bold,color:BLACK});page.drawText(ascii(BRAND.descriptor),{x:W-M-170,y:y-10,size:8,font:bold,color:MUTED});page.drawText("www.averidi.com",{x:W-M-170,y:y-23,size:8,font:regular,color:MUTED});y-=58;page.drawLine({start:{x:M,y},end:{x:W-M,y},thickness:.8,color:LINE});y-=28};
  const ensure=(h:number)=>{if(y-h<M+34)newPage()};
  const row=(label:string,value:string)=>{const lines=wrap(value,regular,9,W-M*2-162);const h=Math.max(19,lines.length*12+6);ensure(h);page.drawText(ascii(label),{x:M,y,size:8.5,font:bold,color:MUTED});let yy=y;for(const line of lines){page.drawText(line,{x:M+150,y:yy,size:9,font:regular,color:BLACK});yy-=12}y-=h};
  newPage();pdf.setTitle(`Payment Receipt - ${number}`);pdf.setAuthor(BRAND.name);pdf.setCreator(BRAND.name);
  page.drawText("Payment Receipt",{x:M,y,size:19,font:bold,color:BLACK});y-=35;
  row("Receipt number",number);row("Customer",input.companyName||input.customerName);row("Contact",input.customerName+" | "+input.email);row("Product / service",input.productName);row("Payment date",date(input.paidAt));row("Payment status","PAID");row("Payment method",input.paymentMethod);row("Billing period",input.periodStart&&input.periodEnd?`${date(input.periodStart)} - ${date(input.periodEnd)}`:"One-time payment");row("Total paid",money(input.amountCents,input.currency));
  y-=10;ensure(55);for(const line of wrap("This receipt confirms payment received by Averidi. Keep it with your business records. Any refund or later adjustment is documented separately and does not alter this original receipt.",regular,9.5,W-M*2)){page.drawText(line,{x:M,y,size:9.5,font:regular,color:BLACK});y-=13}
  const pages=pdf.getPages();pages.forEach((p,i)=>{p.drawLine({start:{x:M,y:38},end:{x:W-M,y:38},thickness:.6,color:LINE});p.drawText(ascii(process.env.LEGAL_CONTRACTING_ENTITY?.trim()||BRAND.name),{x:M,y:24,size:7.5,font:regular,color:MUTED});const marker=`Page ${i+1} of ${pages.length}`;p.drawText(marker,{x:W-M-regular.widthOfTextAtSize(marker,7.5),y:24,size:7.5,font:regular,color:MUTED})});
  return Buffer.from(await pdf.save());
}

export async function sendSubscriptionPaymentReceipt(input:ReceiptInput){
  if(!input.providerPaymentId||input.amountCents<0)return {sent:false,reason:"invalid-payment"} as const;
  const existing=await db.paymentReceipt.findUnique({where:{providerPaymentId:input.providerPaymentId}});
  if(existing?.sentAt)return {sent:false,reason:"already-sent"} as const;
  const number=existing?.receiptNumber||receiptNumber(input.providerPaymentId);
  const pdf=await buildReceipt(input,number);
  const filename=`Averidi-Receipt-${number}.pdf`;
  const root=process.env.UPLOAD_ROOT?.trim()||path.join(process.cwd(),"storage","uploads");
  const relative=path.join("receipts",input.userId,filename);const filePath=path.join(path.resolve(/*turbopackIgnore: true*/ root),relative);
  await fs.mkdir(path.dirname(filePath),{recursive:true});await fs.writeFile(filePath,pdf,{flag:"wx"}).catch(async(error:NodeJS.ErrnoException)=>{if(error.code!=="EEXIST")throw error});
  await db.paymentReceipt.upsert({where:{providerPaymentId:input.providerPaymentId},update:{name:filename,path:relative,size:pdf.length,amountCents:input.amountCents,currency:input.currency.toUpperCase(),periodStart:input.periodStart,periodEnd:input.periodEnd,paidAt:input.paidAt},create:{userId:input.userId,subscriptionId:input.subscriptionId,provider:"stripe",providerPaymentId:input.providerPaymentId,receiptNumber:number,productName:input.productName,amountCents:input.amountCents,currency:input.currency.toUpperCase(),periodStart:input.periodStart,periodEnd:input.periodEnd,paidAt:input.paidAt,name:filename,path:relative,size:pdf.length,mimeType:"application/pdf"}});
  await sendEmailWithAttachments(input.email,`Averidi payment receipt ${number}`,`Hello ${input.customerName},\n\nThank you for your payment for ${input.productName}. Your Averidi payment receipt is attached.\n\nReceipt: ${number}\nAmount paid: ${money(input.amountCents,input.currency)}\n\nAveridi\nBusiness Data & Analytics`,[{filename,content:pdf,contentType:"application/pdf"}],`payment-receipt-${input.providerPaymentId}`);
  const sentAt=new Date();await db.paymentReceipt.update({where:{providerPaymentId:input.providerPaymentId},data:{sentAt}});
  await db.auditLog.create({data:{userId:input.userId,actorRole:"SYSTEM",action:"PAYMENT_RECEIPT_SENT",metadata:JSON.stringify({providerPaymentId:input.providerPaymentId,receiptNumber:number,subscriptionId:input.subscriptionId,productName:input.productName,amountCents:input.amountCents,currency:input.currency.toUpperCase()})}});
  return {sent:true,receiptNumber:number} as const;
}
