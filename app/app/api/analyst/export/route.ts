import { analystFailure } from "@/lib/analyst/failure";
import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth";
import { requireAnalystWorkspace } from "@/lib/analyst/access";
import { loadAnalystBusinessSummary } from "@/lib/analyst/business-summary";
import { analystCsvCell } from "@/lib/analyst/report-format";

export async function GET(){try{
  const user=await getSessionUser();if(!user)return NextResponse.json({error:"Unauthorized."},{status:401});
  const context=await requireAnalystWorkspace(user.id);if(!context)return NextResponse.json({error:"An active Averidi Analyst subscription is required."},{status:403});
  const summary=await loadAnalystBusinessSummary(context.workspace.id);
  const rows:Array<Array<string|number>>=[["Dataset","Metric","Current period","Current value","Previous period","Previous value","Percent change","Target","Format","Status","Notes","Source file","Source version"]];
  for(const c of summary.cards)rows.push([c.datasetName,c.name,c.currentPeriod,c.current??"",c.previousPeriod,c.previous??"",c.change??"",c.goal?.target??"",c.format,c.status,c.notes.join(" "),c.sourceFile,c.sourceVersionId]);
  const body="\uFEFF"+rows.map(row=>row.map(analystCsvCell).join(",")).join("\r\n")+"\r\n";
  await db.auditLog.create({data:{userId:user.id,actorRole:"CUSTOMER",action:"ANALYST_BUSINESS_SUMMARY_EXPORTED",metadata:JSON.stringify({metricCount:summary.coverage.selectedMetrics,failedMetrics:summary.coverage.failedMetrics})}});
  return new Response(body,{headers:{"content-type":"text/csv; charset=utf-8","content-disposition":'attachment; filename="averidi-analyst-business-summary.csv"',"cache-control":"private, no-store"}});
}catch(error){const failure=analystFailure(error,"csv-export","generation");return NextResponse.json(failure.body,{status:failure.status})}
}

