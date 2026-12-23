import { analystFailure } from "@/lib/analyst/failure";
import { queueAnalystModel } from "@/lib/analyst/model-queue";
import { ANALYST_QUESTION_MAX_LENGTH,analystAllowanceReset } from "@/lib/analyst/limits";
import { AnalystInputError } from "@/lib/analyst/input-error";
import { resolveAnalystDialogue, capabilityAnswer, clarificationAnswer, latestAnalysisContext, applyDialogueScope } from "@/lib/analyst/dialogue";
import { exploreDataset } from "@/lib/analyst/conversation-analysis";
import type { AnalystPlan } from "@/lib/analyst/engine";
import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { getSessionUser,sameOrigin } from "@/lib/auth";
import { analystEnabled,analystModelRunLimit,analystMonthlyLimit,requireAnalystWorkspace } from "@/lib/analyst/access";
import { loadDatasetRows,executeAnalystPlan } from "@/lib/analyst/engine";
import { understandAnalystLanguage,planAnalystQuestion,interpretAnalystResult, analystRuntimeState, localIntelligenceConfiguration } from "@/lib/analyst/intelligence";
import type { LocalRequestMetric } from "@/lib/analyst/local-runtime";
import { understandAnalystQuestion } from "@/lib/analyst/question-understanding";
import { buildInvestigationPlan } from "@/lib/analyst/investigation-planner";
import { executeAdaptiveInvestigation } from "@/lib/analyst/adaptive-investigation";
import { anomalySignal,correlateAnalystSignals,forecastSignal,signalMatchesDatasetVersion,type ExternalAnalystSignal } from "@/lib/analyst/cross-signal";
import { runAnomalyDetection,runForecast } from "@/lib/analyst/advanced";
import { consumeAnalystQuestionRateLimit,releaseAnalystAllowance,reserveAnalystAllowance } from "@/lib/analyst/usage";
import { buildBusinessPulse } from "@/lib/analyst/proactive";
import { executeCrossDatasetPlan } from "@/lib/analyst/multi-dataset";
import { discoverRelatedDatasets } from "@/lib/analyst/dataset-discovery";
import { prioritizeMateriality } from "@/lib/analyst/materiality";
import { buildEvidenceLedger } from "@/lib/analyst/evidence";
import { renderSynthesis,synthesizeEvidence } from "@/lib/analyst/synthesis";
import { buildRecommendations,renderRecommendations } from "@/lib/analyst/recommendations";
import {analystQueryContext,constrainQuestionPlan} from "@/lib/analyst/query-context";
import { memoryForContext,memoryFromRun,mergeWorkingMemory,rollWorkingMemory,type AnalystWorkingMemory } from "@/lib/analyst/working-memory";

function fmt(value:unknown){const n=Number(value);return Number.isFinite(n)?(Number.isInteger(n)?n.toLocaleString():n.toLocaleString(undefined,{maximumFractionDigits:2})):String(value??"")}
function forecastAnswer(result:any){const next=Array.isArray(result?.forecast)?result.forecast:[];return next.length?"The verified forecast uses "+String(result.method||"the selected method").replaceAll("_"," ").toLowerCase()+". "+next.map((p:any)=>"Period "+p.step+": "+fmt(p.value)+(p.interval?" (range "+fmt(p.interval.lower)+" to "+fmt(p.interval.upper)+")":"")).join("; ")+". Forecasts are estimates based on prepared history, not guarantees.":"A reliable forecast could not be produced from the available history."}
function anomalyAnswer(result:any){if(!result?.flagged)return result?.reason||"The latest prepared value was not flagged as statistically unusual by the current deterministic check.";const e=result.evidence||{};return "The latest value "+fmt(e.current?.value)+" was flagged as statistically unusual relative to the prepared history (score "+fmt(e.score)+", threshold "+fmt(e.threshold)+"). This is a statistical signal, not an explanation of cause."}

export async function POST(req:Request,options:{params:Promise<{id:string}>}){
 try{return await answerQuestion(req,options)}catch(error){const failure=analystFailure(error,"question","admission");return NextResponse.json(failure.body,{status:failure.status})}
}
async function answerQuestion(req:Request,{params}:{params:Promise<{id:string}>}){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!analystEnabled())return NextResponse.json({error:"Averidi Analyst is not enabled."},{status:503});
  const user=await getSessionUser();if(!user)return NextResponse.json({error:"Sign in required."},{status:401});
  const hourly=await consumeAnalystQuestionRateLimit(user.id);
  if(!hourly.allowed)return NextResponse.json({error:"Too many Analyst questions. Please try again later."},{status:429,headers:{"Retry-After":String(hourly.retryAfter)}});
  const context=await requireAnalystWorkspace(user.id);if(!context)return NextResponse.json({error:"An active Averidi Analyst subscription is required."},{status:403});
  const {id}=await params,conversation=await db.analystConversation.findFirst({where:{id,workspaceId:context.workspace.id}});
  if(!conversation)return NextResponse.json({error:"Conversation not found."},{status:404});
  const body=await req.json().catch(()=>({})),question=String(body.question??"").trim(),datasetId=String(body.datasetId??"").trim(),secondaryDatasetId=String(body.secondaryDatasetId??"").trim();
  if(question.length<2||question.length>ANALYST_QUESTION_MAX_LENGTH)return NextResponse.json({error:"Question must be between 2 and 1,000 characters."},{status:400});
  const period=new Date().toISOString().slice(0,7),limit=analystMonthlyLimit();
  const dataset=await db.analyticsDataset.findFirst({where:{id:datasetId,workspaceId:context.workspace.id,active:true},include:{fields:{where:{approvedAt:{not:null},role:{not:"IGNORE"}},orderBy:{sourceName:"asc"}},versions:{orderBy:{version:"desc"},take:1}}});
  if(!dataset)return NextResponse.json({error:"Choose a prepared Analyst dataset."},{status:400});
  const version=dataset.versions[0];if(!version||version.status!=="APPROVED"||!version.approvedAt)return NextResponse.json({error:"The latest dataset version is still being prepared."},{status:409});
  if(!dataset.fields.length)return NextResponse.json({error:"This dataset has no prepared analytical fields yet."},{status:409});
  const metrics=await db.analystMetric.findMany({where:{workspaceId:context.workspace.id,datasetId:dataset.id,active:true,approvedAt:{not:null}}});
  const reserved=await reserveAnalystAllowance(context.workspace.id,period,"questions",limit);if(!reserved)return NextResponse.json({error:"Your monthly Analyst question allowance has been reached. It resets on "+analystAllowanceReset(period)+".",code:"ANALYST_MONTHLY_LIMIT",usage:{limit,period,resetsAt:analystAllowanceReset(period)}},{status:429,headers:{"Retry-After":String(Math.max(1,Math.ceil((Date.parse(analystAllowanceReset(period))-Date.now())/1000)))}});

  let stage="preparation";
  try{
    const modelTelemetry={requests:0,measuredRequests:0,promptTokens:0,completionTokens:0,durationMs:0,outcomes:{READY:0,UNAVAILABLE:0,DISABLED:0,BACKOFF:0,INPUT_LIMIT:0} as Record<LocalRequestMetric["outcome"],number>};
    const observeModelRequest=(metric:LocalRequestMetric)=>{modelTelemetry.requests++;modelTelemetry.durationMs+=metric.durationMs;modelTelemetry.outcomes[metric.outcome]++;if(metric.promptTokens!==null&&metric.completionTokens!==null){modelTelemetry.measuredRequests++;modelTelemetry.promptTokens+=metric.promptTokens;modelTelemetry.completionTokens+=metric.completionTokens;}};
    const recentMessages=await db.analystMessage.findMany({where:{conversationId:id},orderBy:{createdAt:"desc"},take:24,include:{run:true}});
    const orderedMessages=recentMessages.reverse(),priorMemories:AnalystWorkingMemory[]=[];
    const conversationContext={datasetVersionId:version.id,turns:orderedMessages.filter((message,index)=>message.run?message.run.datasetVersionId===version.id:orderedMessages[index+1]?.run?.datasetVersionId===version.id).map(message=>{let intent:any=undefined,result:unknown=undefined,limitations:string[]|undefined=undefined;if(message.run){try{intent=JSON.parse(message.run.intentJson);if(intent?.workingMemory?.version===1)priorMemories.push(intent.workingMemory)}catch{}try{result=JSON.parse(message.run.resultJson)}catch{}try{limitations=JSON.parse(message.run.limitationsJson)}catch{}}return{role:message.role==="USER"?"USER" as const:"ASSISTANT" as const,body:message.body.slice(0,2000),tool:message.run?.tool??null,intent,result,limitations}}),workingMemory:memoryForContext(mergeWorkingMemory(priorMemories,version.id))};
    const rows=await loadDatasetRows(version.path),queryContext=analystQueryContext(dataset.fields,metrics,rows,version.semanticJson),preparedFields=queryContext.fields,planningMetrics=queryContext.metrics;
    stage="planning";
    const dialogue=resolveAnalystDialogue(question,preparedFields,planningMetrics,conversationContext),analysisQuestion=dialogue.question;
    const needsLanguage=dialogue.action==="ANALYZE"&&!dialogue.clarification;
    const language=needsLanguage?await understandAnalystLanguage(analysisQuestion,preparedFields,planningMetrics,conversationContext,observeModelRequest):{kind:"STANDARD" as const,reason:"Conversation assistance.",metricId:null,targetField:null,horizon:3,source:"deterministic" as const,model:"averidi-conversation-v1"};
    const questionUnderstanding=needsLanguage?await understandAnalystQuestion(analysisQuestion,language,preparedFields,planningMetrics,conversationContext,observeModelRequest):{objective:"DESCRIBE" as const,question,resolvedQuestion:analysisQuestion,metricKeys:[],fieldNames:[],subquestions:[question],requiredEvidence:[],ambiguity:{needsClarification:!!dialogue.clarification,reason:dialogue.clarification},source:"deterministic" as const,model:"averidi-conversation-v1"};
    const investigationPlan=buildInvestigationPlan(analysisQuestion,questionUnderstanding,preparedFields,planningMetrics,conversationContext,rows);
    investigationPlan.steps=investigationPlan.steps.map(step=>({...step,plan:applyDialogueScope(step.plan,dialogue)}));
    const datasetDiscovery=(questionUnderstanding.objective==="DIAGNOSE"||questionUnderstanding.objective==="EXPLAIN_CHANGE")?await discoverRelatedDatasets(context.workspace.id,dataset.id):null;
    const advanced=language.kind==="FORECAST"||language.kind==="ANOMALY"||language.kind==="MODEL"?{kind:language.kind,metricId:language.metricId,targetField:language.targetField,horizon:language.horizon,reason:language.reason}:null;
    const attentionIntent=language.kind==="ATTENTION";
    let result:unknown,limitations:string[]=[],answer:string,tool:string,model:string,planningSource="language:"+language.source,investigationOutcome:unknown=null,crossSignalOutcome:unknown=null,materialityOutcome:unknown=null,evidenceLedger:unknown=null,synthesis:unknown=null,recommendations:unknown=null,workingMemory:unknown=null;
    let activePlan:AnalystPlan|null=null;
    const requestedScope=constrainQuestionPlan(analysisQuestion.replace(/\bfor (?:the )?next \d+ (?:months?|periods?)\b/ig,""),{canAnswer:true,reason:"",tool:"aggregate",metricField:null,dimensionField:null,dateField:null,aggregation:"count",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10},preparedFields);
    stage="execution";
    if(dialogue.action==="CAPABILITIES"){tool="capabilities";model="averidi-conversation-v1";answer=capabilityAnswer(preparedFields,planningMetrics);result={tool,capabilities:true};
    }else if(dialogue.action==="EXPLAIN"&&dialogue.previousResult){tool="explanation";result=dialogue.previousResult;const interpreted=await interpretAnalystResult(question,result,[],preparedFields,observeModelRequest);model="averidi-conversation-v1 -> "+interpreted.model;answer="Here is what the previous calculation shows:\n\n"+interpreted.text+"\n\nI can break this down further or investigate the measured change.";
    }else if(dialogue.clarification){tool="clarification";model="averidi-conversation-v1";answer=clarificationAnswer(dialogue.clarification,preparedFields,planningMetrics);result={clarification:true,reason:answer};
    }else if(/\b(analy[sz]e (?:this|my|the) (?:data|dataset|file)|explore (?:this|my|the) (?:data|dataset|file)|give me (?:an overview|insights)|summari[sz]e (?:this|my|the) (?:data|dataset))\b/i.test(analysisQuestion)){const overview=exploreDataset(rows,preparedFields,planningMetrics);tool="dataset_exploration";model="averidi-conversation-v1";answer=overview.answer;result=overview.result;limitations=overview.limitations;activePlan=overview.plan;
    }else if((advanced||attentionIntent)&&(!requestedScope.canAnswer||requestedScope.filters?.length)){tool="unsupported";model=language.model;answer=!requestedScope.canAnswer?requestedScope.reason:"Forecasts, anomaly monitoring and business-attention reviews currently use the complete selected dataset. Ask a direct filtered metric question or choose a dataset for that segment.";result={unsupported:true,reason:answer};
    }else if(questionUnderstanding.ambiguity.needsClarification){tool="unsupported";model=questionUnderstanding.model;answer=clarificationAnswer(questionUnderstanding.ambiguity.reason||"Which measure should I focus on?",preparedFields,planningMetrics);tool="clarification";result={clarification:true,reason:answer};
    }else if(attentionIntent){
      const pulse=await buildBusinessPulse(dataset.id);tool="business_pulse";model=language.model+" -> averidi-business-pulse-v1";result=pulse;
      const movement=pulse.largestMovements.slice(0,3).map(x=>x.metricName+" "+(x.percentChange===null?"not comparable":(x.percentChange>=0?"+":"")+x.percentChange.toFixed(1)+"%")).join("; ");
      answer=pulse.priorities.length?"The main items needing attention are: "+pulse.priorities.join(" ") +(movement?" Largest measured movements: "+movement+".":""):"No configured target gap or stored statistical anomaly currently stands out. "+(movement?"The largest measured movements are "+movement+".":"More approved metric history will make this review more informative.");
      limitations=["This attention review ranks measured changes, configured target gaps and statistical anomaly flags. It does not infer business causes without supporting data."];
    }else if(advanced){
      tool=advanced.kind.toLowerCase();model=language.model+" -> averidi-autonomous-orchestrator-v1";
      if((advanced.kind==="FORECAST"||advanced.kind==="ANOMALY")&&(!advanced.metricId||!metrics.some(metric=>metric.key===advanced.metricId))){answer=advanced.metricId?"Forecasting and anomaly monitoring require a prepared observed metric. Derived KPIs support direct questions and comparisons.":advanced.reason;result={unsupported:true,reason:answer};tool="unsupported"}
      else if(advanced.kind==="FORECAST"){
        const metric=metrics.find(m=>m.key===advanced.metricId);if(!metric)throw new AnalystInputError("Forecasting and anomaly monitoring currently require a prepared observed metric. Aggregate derived KPIs support direct questions and grouped or period comparisons.");
        const saved=await runForecast(dataset.id,metric.id,advanced.horizon),forecast=JSON.parse(saved.resultJson);
        result={...forecast,evaluation:JSON.parse(saved.evaluationJson)};limitations=JSON.parse(saved.limitationsJson);answer=forecastAnswer(forecast);
      }else if(advanced.kind==="ANOMALY"){
        const metric=metrics.find(m=>m.key===advanced.metricId);if(!metric)throw new AnalystInputError("Forecasting and anomaly monitoring currently require a prepared observed metric. Aggregate derived KPIs support direct questions and grouped or period comparisons.");result=await runAnomalyDetection(dataset.id,metric.id);answer=anomalyAnswer(result);
      }else if(!advanced.targetField||advanced.targetField.startsWith("derived:")){result={unsupported:true,reason:advanced.targetField?.startsWith("derived:")?"Predictive modeling requires an observed outcome field, not an aggregate derived KPI.":advanced.reason};answer=(result as {reason:string}).reason;tool="unsupported"}
      else{
        const job=await queueAnalystModel({workspaceId:context.workspace.id,datasetId:dataset.id,datasetVersionId:version.id,targetField:advanced.targetField,period,limit:analystModelRunLimit(),userId:user.id,action:"ANALYST_PREDICTIVE_MODEL_QUEUED_FROM_CONVERSATION"});
        if(!job){result={unsupported:true,reason:"Your monthly predictive-model run allowance has been reached."};answer=(result as {reason:string}).reason;tool="unsupported"}
        else{result={queued:true,jobId:job.id,targetField:job.targetField,status:job.status};answer="Predictive modeling for "+job.targetField+" is "+job.status.toLowerCase()+". Analyst will prepare features, apply leakage safeguards and validate candidate models in the isolated model worker."}

      }
    }else{
      const secondary=secondaryDatasetId?await db.analyticsDataset.findFirst({where:{id:secondaryDatasetId,workspaceId:context.workspace.id,active:true},include:{fields:{where:{approvedAt:{not:null},role:{not:"IGNORE"}}}}}):null;
      if(secondaryDatasetId&&!secondary)throw new AnalystInputError("The second dataset is not available in this Analyst workspace.");
      const planningFields=secondary?[...preparedFields,...secondary.fields.filter(f=>!dataset.fields.some(p=>p.sourceName===f.sourceName))]:preparedFields;
      const planned=await planAnalystQuestion(questionUnderstanding.resolvedQuestion||question,planningFields,planningMetrics,conversationContext,observeModelRequest);planned.plan=applyDialogueScope(constrainQuestionPlan(analysisQuestion,planned.plan,planningFields),dialogue);activePlan=planned.plan.canAnswer?planned.plan:null;planningSource=planned.source;tool=planned.plan.canAnswer?planned.plan.tool:"unsupported";model=planned.model;result={clarification:true,reason:planned.plan.reason};answer=clarificationAnswer(planned.plan.reason,planningFields,planningMetrics);
      if(planned.plan.canAnswer){
        if(secondary&&["group_by","drivers"].includes(planned.plan.tool)){
          if(planned.plan.metricField&&!dataset.fields.some(f=>f.sourceName===planned.plan.metricField&&f.role==="METRIC"))throw new AnalystInputError("For governed cross-dataset analysis, choose the dataset containing the metric as the primary dataset.");
          if(planned.plan.dateField&&!dataset.fields.some(f=>f.sourceName===planned.plan.dateField&&f.role==="DATE"))throw new AnalystInputError("Time-based cross-dataset analysis requires the primary metric dataset to contain the analysis date.");
          const dimension=secondary.fields.find(f=>planned.plan.dimensionField===f.sourceName||question.toLowerCase().includes(f.label.toLowerCase())||question.toLowerCase().includes(f.sourceName.toLowerCase()));
          if(!dimension)throw new AnalystInputError("Analyst could not identify the requested grouping field in the second dataset.");
          const crossPlan={...planned.plan,dimensionField:dimension.sourceName},executed=await executeCrossDatasetPlan(context.workspace.id,dataset.id,secondary.id,crossPlan);result=executed.result;limitations=executed.limitations;tool="cross_dataset_"+planned.plan.tool;planningSource=planned.source+"+verified_relationship";const interpreted=await interpretAnalystResult(question,result,limitations,[...dataset.fields,...secondary.fields],observeModelRequest);answer=interpreted.text;model=planned.model+" -> "+interpreted.model;
        }else{try{const executed=executeAnalystPlan(rows,planned.plan,preparedFields);result=executed.result;limitations=executed.limitations;const interpreted=await interpretAnalystResult(question,result,limitations,dataset.fields,observeModelRequest);answer=interpreted.text;model=planned.model+" -> "+interpreted.model}catch(error){if(!(error instanceof AnalystInputError))throw error;tool="clarification";result={clarification:true,reason:error.message};answer=clarificationAnswer(error.message,preparedFields,planningMetrics);activePlan=null;}}
      }
      if(!secondary){if((questionUnderstanding.objective==="DIAGNOSE"||questionUnderstanding.objective==="EXPLAIN_CHANGE")&&!investigationPlan.clarificationRequired){investigationOutcome=await executeAdaptiveInvestigation(rows,investigationPlan,preparedFields,questionUnderstanding.requiredEvidence,observeModelRequest);const io=investigationOutcome as any,externalSignals:ExternalAnalystSignal[]=[];const metricId=questionUnderstanding.metricKeys[0],metric=metricId?metrics.find(m=>m.key===metricId):null;if(metric){const [anomaly,forecast]=await Promise.all([db.analystAnomaly.findFirst({where:{datasetId:dataset.id,metricId:metric.id,datasetVersionId:version.id},orderBy:{createdAt:"desc"}}),db.analystForecast.findFirst({where:{datasetId:dataset.id,metricId:metric.id,datasetVersionId:version.id,status:"READY"},orderBy:{refreshedAt:"desc"}})]);if(anomaly){let evidence:any={};try{evidence=JSON.parse(anomaly.evidenceJson)}catch{}const signal=anomalySignal({flagged:true,anomaly,evidence},metric.fieldName);if(signal&&signalMatchesDatasetVersion(signal,version.id))externalSignals.push(signal)}if(forecast){const signal=forecastSignal(forecast,metric.fieldName);if(signal&&signalMatchesDatasetVersion(signal,version.id))externalSignals.push(signal)}}crossSignalOutcome=correlateAnalystSignals(io,externalSignals);const pulse=await buildBusinessPulse(dataset.id);materialityOutcome=prioritizeMateriality(pulse.items.map(x=>({...x,anomalyScore:pulse.anomalies.find(a=>a.metricName===x.metricName)?.score??null})),crossSignalOutcome as any,io);limitations=[...new Set([...limitations,...(io.limitations||[]),...((crossSignalOutcome as any).limitations||[])])]}}
    }
    evidenceLedger=buildEvidenceLedger({primaryResult:result,primaryTool:tool,datasetVersionId:version.id,investigation:investigationOutcome as any,crossSignal:crossSignalOutcome as any,materiality:materialityOutcome as any,discovery:datasetDiscovery,limitations});
    if(investigationOutcome){activePlan=(investigationPlan.steps.find(s=>s.plan.tool==="compare_periods")||investigationPlan.steps[0])?.plan||activePlan;synthesis=synthesizeEvidence(question,evidenceLedger as any,materialityOutcome as any,datasetDiscovery,(investigationOutcome as any)?.evidenceSufficiency??null);recommendations=buildRecommendations(evidenceLedger as any,synthesis as any,materialityOutcome as any,datasetDiscovery);workingMemory=rollWorkingMemory(priorMemories,memoryFromRun({ledger:evidenceLedger as any,synthesis:synthesis as any,recommendations:recommendations as any,datasetVersionId:version.id}),version.id);answer=renderSynthesis(synthesis as any)+"\n\n"+renderRecommendations(recommendations as any);model=model+" -> averidi-evidence-synthesis-v1 -> averidi-decision-support-v1 -> averidi-working-memory-v1"}
    if(!workingMemory)workingMemory=rollWorkingMemory(priorMemories,null,version.id);
    const contextReset=tool==="dataset_exploration"&&!activePlan;
    const analysisContext=contextReset?null:activePlan?{datasetVersionId:version.id,plan:activePlan}:latestAnalysisContext(conversationContext,preparedFields)?{datasetVersionId:version.id,plan:latestAnalysisContext(conversationContext,preparedFields)!.plan}:null;
    const languageStatus=localIntelligenceConfiguration().enabled?analystRuntimeState():{status:"DISABLED",reason:"Conversational understanding is disabled. Saved context and supported calculations remain available."};
    const modelUsage={...modelTelemetry,fallbackReason:modelTelemetry.requests===0||languageStatus.status==="READY"?null:languageStatus.reason};
    const evidence={analysisContext,languageStatus,modelUsage,dialogue:{followup:dialogue.followup,resolvedQuestion:analysisQuestion},dataset:{id:dataset.id,name:dataset.name,version:version.version,sourceFile:version.sourceFileName,importedAt:version.importedAt},tool,planningSource,questionUnderstanding,investigationPlan,datasetDiscovery,investigationOutcome,crossSignalOutcome,materialityOutcome,evidenceLedger,synthesis,recommendations,workingMemory,context:{turnsUsed:conversationContext.turns.length},result,limitations};
    stage="persistence";
    const saved=await db.$transaction(async tx=>{await tx.analystMessage.create({data:{conversationId:id,role:"USER",body:question}});const assistant=await tx.analystMessage.create({data:{conversationId:id,role:"ASSISTANT",body:answer,evidenceJson:JSON.stringify(evidence)}});await tx.analystRun.create({data:{messageId:assistant.id,datasetVersionId:version.id,question,tool,intentJson:JSON.stringify({contextReset,pendingQuestion:(result as any)?.clarification?analysisQuestion:null,pendingDatasetVersionId:version.id,analysisContext,languageStatus,modelUsage,language,questionUnderstanding,investigationPlan,datasetDiscovery,investigationOutcome,crossSignalOutcome,materialityOutcome,evidenceLedger,synthesis,recommendations,workingMemory,advanced,planningSource}),resultJson:JSON.stringify(result),limitationsJson:JSON.stringify(limitations),model,inputTokens:modelTelemetry.promptTokens,outputTokens:modelTelemetry.completionTokens}});if(modelTelemetry.promptTokens||modelTelemetry.completionTokens)await tx.analystUsage.update({where:{workspaceId_period:{workspaceId:context.workspace.id,period}},data:{inputTokens:{increment:modelTelemetry.promptTokens},outputTokens:{increment:modelTelemetry.completionTokens}}});await tx.analystConversation.update({where:{id},data:{title:conversation.title==="New analysis"?question.slice(0,80):conversation.title}});await tx.auditLog.create({data:{userId:user.id,actorRole:"CUSTOMER",action:"ANALYST_QUESTION_ANSWERED",metadata:JSON.stringify({conversationId:id,datasetId:dataset.id,datasetVersionId:version.id,tool,planningSource})}});return assistant});
    return NextResponse.json({ok:true,message:saved,evidence,usage:{questions:reserved.questions,inputTokens:modelTelemetry.promptTokens,outputTokens:modelTelemetry.completionTokens,limit,period}});
  }catch(error){await releaseAnalystAllowance(context.workspace.id,period,"questions").catch(refundError=>{analystFailure(refundError,"question","allowance-release")});const failure=analystFailure(error,"question",stage);return NextResponse.json(failure.body,{status:failure.status})}
}
