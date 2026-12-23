import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "@cantoo/pdf-lib";
import { promises as fs } from "fs";
import path from "path";
import { db } from "@/lib/db/prisma";
import { BRAND } from "@/lib/brand";
import { presentedServiceBySlug } from "@/lib/service-presentation";
import { sendEmailWithAttachments } from "@/lib/notifications";

const PAGE_WIDTH=612;
const PAGE_HEIGHT=792;
const MARGIN=54;
const TEXT_WIDTH=PAGE_WIDTH-MARGIN*2;
const BLACK=rgb(0.09,0.09,0.09);
const MUTED=rgb(0.38,0.38,0.38);
const LINE=rgb(0.84,0.84,0.84);

type PaidOrder=NonNullable<Awaited<ReturnType<typeof loadPaidOrder>>>;

function ascii(value:unknown){
  return String(value??"")
    .replace(/[–—]/g,"-").replace(/[‘’]/g,"'").replace(/[“”]/g,'"')
    .replace(/…/g,"...").replace(/[^\x20-\x7E\n]/g,"?");
}
function money(amount:number,currency:string){return new Intl.NumberFormat("en-US",{style:"currency",currency:currency.toUpperCase()}).format(amount);}
function date(value:Date|null|undefined){return value?new Intl.DateTimeFormat("en-US",{year:"numeric",month:"long",day:"numeric",timeZone:"UTC"}).format(value):"Not yet confirmed";}
function safeJson(value:string){try{return JSON.parse(value) as Record<string,unknown>}catch{return {}}}
function label(key:string){return key.replace(/([a-z])([A-Z])/g,"$1 $2").replace(/[_-]+/g," ").replace(/\b\w/g,(m)=>m.toUpperCase());}

function wrap(text:string,font:PDFFont,size:number,width:number){
  const words=ascii(text).replace(/\s+/g," ").trim().split(" ").filter(Boolean);
  const lines:string[]=[];let current="";
  for(const word of words){
    const candidate=current?current+" "+word:word;
    if(font.widthOfTextAtSize(candidate,size)<=width){current=candidate;continue;}
    if(current)lines.push(current);
    current=word;
  }
  if(current)lines.push(current);
  return lines.length?lines:[""];
}

async function logoImage(pdf:PDFDocument){
  try{
    const bytes=await fs.readFile(path.join(process.cwd(),"public",BRAND.logoPath.replace(/^\//,"")));
    return await pdf.embedPng(bytes);
  }catch{return null}
}

class BrandedPdf {
  pdf!:PDFDocument; regular!:PDFFont; bold!:PDFFont; logo:PDFImage|null=null; page!:PDFPage; y=0;
  async init(title:string){
    this.pdf=await PDFDocument.create();
    this.regular=await this.pdf.embedFont(StandardFonts.Helvetica);
    this.bold=await this.pdf.embedFont(StandardFonts.HelveticaBold);
    this.logo=await logoImage(this.pdf);
    this.pdf.setTitle(title);this.pdf.setAuthor(BRAND.name);this.pdf.setCreator(BRAND.name);
    this.newPage();
  }
  newPage(){
    this.page=this.pdf.addPage([PAGE_WIDTH,PAGE_HEIGHT]);
    this.y=PAGE_HEIGHT-MARGIN;
    if(this.logo){
      const scale=Math.min(160/this.logo.width,44/this.logo.height);
      this.page.drawImage(this.logo,{x:MARGIN,y:this.y-34,width:this.logo.width*scale,height:this.logo.height*scale});
    }else this.page.drawText("AVERIDI",{x:MARGIN,y:this.y-22,size:22,font:this.bold,color:BLACK});
    this.page.drawText(ascii(BRAND.descriptor),{x:PAGE_WIDTH-MARGIN-170,y:this.y-10,size:8,font:this.bold,color:MUTED});
    this.page.drawText("www.averidi.com",{x:PAGE_WIDTH-MARGIN-170,y:this.y-23,size:8,font:this.regular,color:MUTED});
    this.y-=58;
    this.page.drawLine({start:{x:MARGIN,y:this.y},end:{x:PAGE_WIDTH-MARGIN,y:this.y},thickness:0.8,color:LINE});
    this.y-=24;
  }
  ensure(height:number){if(this.y-height<MARGIN+34)this.newPage();}
  heading(text:string,size=19){this.ensure(size+18);this.page.drawText(ascii(text),{x:MARGIN,y:this.y,size,font:this.bold,color:BLACK});this.y-=size+14;}
  subheading(text:string){this.ensure(26);this.page.drawText(ascii(text),{x:MARGIN,y:this.y,size:10,font:this.bold,color:BLACK});this.y-=17;}
  paragraph(text:string,size=9.5){
    const lines=wrap(text,this.regular,size,TEXT_WIDTH);this.ensure(lines.length*(size+3)+8);
    for(const line of lines){this.page.drawText(line,{x:MARGIN,y:this.y,size,font:this.regular,color:BLACK});this.y-=size+3;}
    this.y-=7;
  }
  row(name:string,value:string){
    const left=150,right=TEXT_WIDTH-left-12;
    const valueLines=wrap(value,this.regular,9,right);
    const h=Math.max(18,valueLines.length*12+6);this.ensure(h);
    this.page.drawText(ascii(name),{x:MARGIN,y:this.y,size:8.5,font:this.bold,color:MUTED});
    let yy=this.y;for(const line of valueLines){this.page.drawText(line,{x:MARGIN+left,y:yy,size:9,font:this.regular,color:BLACK});yy-=12;}
    this.y-=h;
  }
  bullets(items:string[]){
    for(const item of items){const lines=wrap(item,this.regular,9,TEXT_WIDTH-16);this.ensure(lines.length*12+5);this.page.drawText("•",{x:MARGIN,y:this.y,size:9,font:this.bold,color:BLACK});let yy=this.y;for(const line of lines){this.page.drawText(line,{x:MARGIN+14,y:yy,size:9,font:this.regular,color:BLACK});yy-=12;}this.y=yy-3;}
    this.y-=4;
  }
  footer(){
    const pages=this.pdf.getPages();
    pages.forEach((p,i)=>{
      p.drawLine({start:{x:MARGIN,y:38},end:{x:PAGE_WIDTH-MARGIN,y:38},thickness:0.6,color:LINE});
      p.drawText(ascii(process.env.LEGAL_CONTRACTING_ENTITY?.trim()||BRAND.name),{x:MARGIN,y:24,size:7.5,font:this.regular,color:MUTED});
      const marker=`Page ${i+1} of ${pages.length}`;
      p.drawText(marker,{x:PAGE_WIDTH-MARGIN-this.regular.widthOfTextAtSize(marker,7.5),y:24,size:7.5,font:this.regular,color:MUTED});
    });
  }
  async save(){this.footer();return Buffer.from(await this.pdf.save());}
}

async function loadPaidOrder(orderId:string){
  return db.order.findUnique({
    where:{id:orderId},
    include:{
      user:true,
      service:true,
      items:{orderBy:{createdAt:"asc"}},
      invoices:{where:{status:"PAID"},orderBy:{paidAt:"desc"},take:1,include:{payments:{where:{status:"PAID"},orderBy:{createdAt:"desc"},take:1}}},
    },
  });
}

function itemScope(order:PaidOrder){
  const items=order.items.length?order.items:[];
  return items.map(item=>{
    const presented=presentedServiceBySlug.get(item.serviceSlugSnapshot);
    const option=presented?.options?.find(x=>x.name===item.optionName);
    return {
      name:item.serviceNameSnapshot+(item.optionName?" - "+item.optionName:""),
      price:item.price,
      currency:item.currency,
      turnaround:item.turnaroundSnapshot,
      scope:option?.included??presented?.standardScope??[],
      deliverables:option?.receive??presented?.receive??[],
      outside:presented?.outsideScope??[],
    };
  });
}

export async function buildStatementOfWork(order:PaidOrder){
  const doc=new BrandedPdf();await doc.init(`Statement of Work - Order AV-${order.number}`);
  doc.heading("Statement of Work");
  doc.row("Order",`AV-${order.number}`);doc.row("Customer",order.user.companyName||order.user.name);doc.row("Contact",order.user.name+" | "+order.user.email);
  doc.row("Order date",date(order.createdAt));doc.row("Payment status","Paid");doc.row("Confirmed deadline",date(order.confirmedDeadline));
  doc.subheading("Project objective");doc.paragraph(order.projectInfo||"Professional analytics services as described in the purchased scope below.");
  const scopes=itemScope(order);
  doc.subheading("Purchased scope");
  if(scopes.length){
    for(const item of scopes){
      doc.paragraph(`${item.name} | ${money(item.price,item.currency??order.currency)} | ${item.turnaround}`);
      if(item.scope.length)doc.bullets(item.scope);
    }
  }else{
    doc.paragraph(`${order.service.name} | ${money(order.price,order.currency)} | ${order.service.turnaround}`);
  }
  const deliverables=[...new Set(scopes.flatMap(x=>x.deliverables))];
  if(deliverables.length){doc.subheading("Deliverables");doc.bullets(deliverables);}
  const responses=safeJson(order.questionnaireResponses);
  const responseEntries=Object.entries(responses).filter(([,v])=>v!==null&&v!==undefined&&String(v).trim()!=="");
  if(responseEntries.length){doc.subheading("Customer-provided project details");for(const [k,v] of responseEntries)doc.row(label(k),Array.isArray(v)?v.join(", "):String(v));}
  const outside=[...new Set(scopes.flatMap(x=>x.outside))];
  if(outside.length){doc.subheading("Outside the standard scope");doc.bullets(outside);}
  doc.subheading("Customer responsibilities");
  doc.bullets(["Provide the data, access and business context reasonably required for the purchased work.","Confirm that supplied data may be processed by Averidi for the ordered service.","Respond to material clarification requests or deadline-extension requests when required."]);
  doc.subheading("Commercial and legal terms");
  doc.paragraph(`Total paid: ${money(order.price,order.currency)}. This Statement of Work forms part of Order AV-${order.number} and is governed by the Averidi Terms accepted for the order. Confidentiality, data handling, ownership, retention, cancellation, refund and revision rules are governed by those Terms and any separately executed NDA. Current Terms: ${BRAND.siteUrl}/terms`);
  return doc.save();
}

export async function buildPaymentReceipt(order:PaidOrder){
  const invoice=order.invoices[0];if(!invoice)throw new Error("Paid invoice is required before generating a receipt.");
  const payment=invoice.payments[0];
  const doc=new BrandedPdf();await doc.init(`Payment Receipt - ${invoice.number}`);
  doc.heading("Payment Receipt");
  doc.row("Receipt / invoice",invoice.number);doc.row("Order",`AV-${order.number}`);
  doc.row("Customer",order.user.companyName||order.user.name);doc.row("Contact",order.user.name+" | "+order.user.email);
  doc.row("Payment date",date(invoice.paidAt));doc.row("Payment status","PAID");
  doc.row("Payment method",payment?.provider?payment.provider.charAt(0).toUpperCase()+payment.provider.slice(1):"Electronic payment");
  doc.subheading("Payment details");
  const scopes=itemScope(order);
  if(scopes.length)for(const item of scopes)doc.row(item.name,money(item.price,order.currency));
  else doc.row(order.service.name,money(order.price,order.currency));
  doc.row("Total paid",money(invoice.amount,invoice.currency));
  doc.paragraph("This receipt confirms payment received for the order shown above. Keep it with your business records. Refunds or later payment adjustments, if any, are documented separately.");
  return doc.save();
}

async function persistDocument(orderId:string,type:"STATEMENT_OF_WORK"|"PAYMENT_RECEIPT",name:string,content:Buffer){
  const root=process.env.UPLOAD_ROOT?.trim()||path.join(process.cwd(),"storage","uploads");
  const dir=path.join(path.resolve(/*turbopackIgnore: true*/ root),orderId,"system-documents");await fs.mkdir(dir,{recursive:true});
  const filePath=path.join(dir,name);
  await fs.writeFile(filePath,content,{flag:"wx"}).catch(async(error:NodeJS.ErrnoException)=>{if(error.code!=="EEXIST")throw error;});
  return db.orderDocument.upsert({where:{orderId_type:{orderId,type}},update:{name,path:filePath,size:content.length,mimeType:"application/pdf"},create:{orderId,type,name,path:filePath,size:content.length,mimeType:"application/pdf"}});
}

export async function sendPaidOrderDocuments(orderId:string){
  const order=await loadPaidOrder(orderId);
  if(!order||order.paymentStatus!=="PAID"||!order.invoices[0])return {sent:false,reason:"not-paid"} as const;
  const existing=await db.orderDocument.findMany({where:{orderId}});
  if(existing.length>=2&&existing.every(x=>x.sentAt))return {sent:false,reason:"already-sent"} as const;

  const sow=await buildStatementOfWork(order);const receipt=await buildPaymentReceipt(order);
  const sowName=`Averidi-SOW-AV-${order.number}.pdf`;const receiptName=`Averidi-Receipt-${order.invoices[0].number}.pdf`;
  await persistDocument(orderId,"STATEMENT_OF_WORK",sowName,sow);
  await persistDocument(orderId,"PAYMENT_RECEIPT",receiptName,receipt);

  await sendEmailWithAttachments(
    order.user.email,
    `Averidi order AV-${order.number} - Statement of Work and receipt`,
    `Hello ${order.user.name},\n\nThank you for your payment. Attached are the Statement of Work and payment receipt for Averidi order AV-${order.number}.\n\nYou can continue to use your Averidi account for project files, messages and delivery updates.\n\nAveridi\nBusiness Data & Analytics`,
    [
      {filename:sowName,content:sow,contentType:"application/pdf"},
      {filename:receiptName,content:receipt,contentType:"application/pdf"},
    ],
    `paid-order-documents-${orderId}`,
  );
  const sentAt=new Date();
  await db.orderDocument.updateMany({where:{orderId,type:{in:["STATEMENT_OF_WORK","PAYMENT_RECEIPT"]}},data:{sentAt}});
  await db.auditLog.create({data:{userId:order.userId,orderId,actorRole:"SYSTEM",action:"PAID_ORDER_DOCUMENTS_SENT",metadata:JSON.stringify({invoiceNumber:order.invoices[0].number,documents:["STATEMENT_OF_WORK","PAYMENT_RECEIPT"]})}});
  return {sent:true} as const;
}
