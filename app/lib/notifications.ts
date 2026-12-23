import {db} from "@/lib/db/prisma";
import {formatAutomatedEmail} from "@/lib/email-signature";

async function resolveRecipientName(to:string){
  const email=to.trim().toLowerCase();
  if(!email)return null;

  const user=await db.user.findFirst({where:{email,role:{not:"ADMIN"}},select:{name:true}});
  if(user?.name?.trim())return user.name;

  const lead=await db.lead.findFirst({where:{email},select:{name:true}});
  if(lead?.name?.trim())return lead.name;

  const supportTicket=await db.supportTicket.findFirst({where:{requesterEmail:email},orderBy:{createdAt:"desc"},select:{requesterName:true}});
  if(supportTicket?.requesterName?.trim())return supportTicket.requesterName;

  const invoice=await db.invoice.findFirst({where:{email},orderBy:{createdAt:"desc"},select:{name:true}});
  if(invoice?.name?.trim())return invoice.name;

  const nda=await db.ndaDocument.findFirst({
    where:{OR:[{recipientEmail:email},{counterpartyEmail:email}]},
    orderBy:{createdAt:"desc"},
    select:{counterpartyName:true},
  });
  return nda?.counterpartyName?.trim()||null;
}

async function formatEmailForRecipient(to:string,text:string){
  const recipientName=await resolveRecipientName(to);
  return formatAutomatedEmail(text,recipientName);
}

export async function sendEmail(to:string,subject:string,text:string,idempotencyKey?:string){
  if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM){
    console.error("[email] Transactional email is not configured.",{
      resendApiKeyPresent:Boolean(process.env.RESEND_API_KEY),
      emailFromPresent:Boolean(process.env.EMAIL_FROM),
    });
    return false;
  }
  try{
    const formattedText=await formatEmailForRecipient(to,text);
    const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+process.env.RESEND_API_KEY,...(idempotencyKey?{"Idempotency-Key":idempotencyKey.slice(0,256)}:{})},body:JSON.stringify({from:process.env.EMAIL_FROM,to:[to],subject,text:formattedText})});
    if(!response.ok){
      const detail=await response.text().catch(()=>"");
      console.error("[email] Resend rejected an email request.",{
        status:response.status,
        statusText:response.statusText,
        detail:detail.slice(0,1000),
      });
      return false;
    }
    return true;
  }catch(error){
    console.error("[email] Email sending failed before Resend confirmed delivery.",{
      error:error instanceof Error?error.message:String(error),
    });
    return false;
  }
}
export async function notifyUser(userId:string,type:string,title:string,body:string,orderId?:string,emailIdempotencyKey?:string){const n=await db.notification.create({data:{userId,type,title,body,orderId}});const u=await db.user.findUnique({where:{id:userId},select:{email:true}});if(u)await sendEmail(u.email,title,body,emailIdempotencyKey);return n;}
export async function notifyOrder(orderId:string,type:string,title:string,body:string){const order=await db.order.findUnique({where:{id:orderId},select:{userId:true}});if(!order)return null;return notifyUser(order.userId,type,title,body,orderId);}
export async function notifyAdmin(type:string,title:string,body:string,orderId?:string,supportTicketId?:string){const n=await db.adminNotification.create({data:{type,title,body,orderId,supportTicketId}});if(process.env.ADMIN_EMAIL)await sendEmail(process.env.ADMIN_EMAIL,title,body);return n;}

export async function sendEmailWithAttachment(
  to:string,
  subject:string,
  text:string,
  attachment:{filename:string;content:Buffer;contentType?:string},
){
  if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM)throw new Error("Transactional email is not configured.");
  const formattedText=await formatEmailForRecipient(to,text);
  const response=await fetch("https://api.resend.com/emails",{
    method:"POST",
    headers:{"content-type":"application/json",authorization:"Bearer "+process.env.RESEND_API_KEY},
    body:JSON.stringify({
      from:process.env.EMAIL_FROM,
      to:[to],
      subject,
      text:formattedText,
      attachments:[{
        filename:attachment.filename,
        content:attachment.content.toString("base64"),
        content_type:attachment.contentType||"application/pdf",
      }],
    }),
  });
  if(!response.ok){
    const detail=await response.text().catch(()=>"");
    throw new Error("Email provider rejected the NDA email"+(detail?": "+detail.slice(0,300):"."));
  }
  return response.json().catch(()=>({ok:true}));
}

export async function sendEmailWithAttachments(
  to:string,
  subject:string,
  text:string,
  attachments:Array<{filename:string;content:Buffer;contentType?:string}>,
  idempotencyKey?:string,
){
  if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM)throw new Error("Transactional email is not configured.");
  if(!attachments.length)throw new Error("At least one attachment is required.");
  const formattedText=await formatEmailForRecipient(to,text);
  const response=await fetch("https://api.resend.com/emails",{
    method:"POST",
    headers:{
      "content-type":"application/json",
      authorization:"Bearer "+process.env.RESEND_API_KEY,
      ...(idempotencyKey?{"Idempotency-Key":idempotencyKey.slice(0,256)}:{}),
    },
    body:JSON.stringify({
      from:process.env.EMAIL_FROM,
      to:[to],
      subject,
      text:formattedText,
      attachments:attachments.map((attachment)=>({
        filename:attachment.filename,
        content:attachment.content.toString("base64"),
        content_type:attachment.contentType||"application/pdf",
      })),
    }),
  });
  if(!response.ok){
    const detail=await response.text().catch(()=>"");
    throw new Error("Email provider rejected the order-document email"+(detail?": "+detail.slice(0,300):"."));
  }
  return response.json().catch(()=>({ok:true}));
}
