import { db } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth";
import { requireAnalystWorkspace } from "@/lib/analyst/access";
import { loadAnalystBusinessSummary } from "@/lib/analyst/business-summary";
import { renderAnalystBusinessReport } from "@/lib/analyst/report-pdf";
import { ANALYST_PDF_METRIC_LIMIT } from "@/lib/analyst/report-format";
import { analystFailure } from "@/lib/analyst/failure";

export async function GET(){
 try{
  const user=await getSessionUser();if(!user)return new Response("Unauthorized.",{status:401});
  const context=await requireAnalystWorkspace(user.id);if(!context)return new Response("An active Averidi Analyst subscription is required.",{status:403});
  const summary=await loadAnalystBusinessSummary(context.workspace.id,ANALYST_PDF_METRIC_LIMIT),bytes=await renderAnalystBusinessReport(summary,user.companyName||user.name);
  await db.auditLog.create({data:{userId:user.id,actorRole:"CUSTOMER",action:"ANALYST_PDF_REPORT_EXPORTED",metadata:JSON.stringify(summary.coverage)}});
  return new Response(Buffer.from(bytes),{headers:{"content-type":"application/pdf","content-disposition":'attachment; filename="averidi-analyst-business-report.pdf"',"cache-control":"private, no-store"}});
 }catch(error){const failure=analystFailure(error,"pdf-report","generation");return Response.json(failure.body,{status:failure.status})}
}
