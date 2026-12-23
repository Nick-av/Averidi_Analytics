import { analystFailure } from "./failure";
import { AnalystInputError } from "./input-error";
import { db } from "@/lib/db/prisma";
import { loadDatasetRows } from "./engine";
import { metricSeries } from "./series";
import { buildAutonomousModel } from "./modeling";
import { notifyUser } from "@/lib/notifications";
import { getAnalystAccess } from "./access";


type Field={sourceName:string;label:string;dataType:string;role:string;semanticKey:string|null;approvedAt:Date|null};
type Metric={id:string;fieldName:string;aggregation:string;name:string};
type Version={id:string;version:number;sourceCycleId:string;sourceFileName:string;path:string;approvedAt:Date|null};
type Point={versionId:string;version:number;periodStart:Date;periodEnd:Date;value:number};

function numeric(value:unknown){if(typeof value==="number")return Number.isFinite(value)?value:null;if(typeof value!=="string")return null;const n=Number(value.replace(/[$,%\s]/g,""));return Number.isFinite(n)?n:null}
function median(values:number[]){const a=[...values].sort((x,y)=>x-y),n=a.length;if(!n)return null;return n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2}
function mean(values:number[]){return values.reduce((a,b)=>a+b,0)/values.length}
function linearFit(values:number[]){
  const n=values.length,xMean=(n-1)/2,yMean=mean(values);
  let numerator=0,denominator=0;
  for(let i=0;i<n;i++){numerator+=(i-xMean)*(values[i]-yMean);denominator+=(i-xMean)*(i-xMean)}
  const slope=denominator===0?0:numerator/denominator,intercept=yMean-slope*xMean;
  return {slope,intercept,predict:(x:number)=>intercept+slope*x};
}
function regression(pairs:Array<{x:number;y:number}>){
  const xm=mean(pairs.map(p=>p.x)),ym=mean(pairs.map(p=>p.y));
  let num=0,den=0;for(const p of pairs){num+=(p.x-xm)*(p.y-ym);den+=(p.x-xm)*(p.x-xm)}
  if(den===0)throw new AnalystInputError("The predictor does not vary enough to fit a model.");
  const slope=num/den,intercept=ym-slope*xm;return {slope,intercept,predict:(x:number)=>intercept+slope*x};
}
function evaluation(actual:number[],predicted:number[]){
  const errors=actual.map((v,i)=>v-predicted[i]),mae=mean(errors.map(Math.abs)),rmse=Math.sqrt(mean(errors.map(e=>e*e)));
  const avg=mean(actual),sst=actual.reduce((s,v)=>s+(v-avg)**2,0),sse=errors.reduce((s,e)=>s+e*e,0);
  const r2=sst===0?null:1-sse/sst;
  const ape=actual.map((v,i)=>v===0?null:Math.abs((v-predicted[i])/v)*100).filter((v):v is number=>v!==null);
  return {mae,rmse,r2,mape:ape.length?mean(ape):null};
}
function addMonths(date:Date,count:number){const y=date.getUTCFullYear(),m=date.getUTCMonth()+count,day=date.getUTCDate(),last=new Date(Date.UTC(y,m+1,0)).getUTCDate();return new Date(Date.UTC(y,m,Math.min(day,last)))}
export function analystTrendForecast(values:number[],horizon:number){
  if(values.length<6)throw new AnalystInputError("Forecasting requires at least 6 prepared monthly periods with usable metric values.");const parsed=Math.trunc(Number(horizon));horizon=Number.isFinite(parsed)?Math.max(1,Math.min(6,parsed)):3;
  type Method="NAIVE"|"LINEAR_TREND"|"MOVING_AVERAGE_3"|"SEASONAL_NAIVE_12";const methods:Method[]=["NAIVE","LINEAR_TREND","MOVING_AVERAGE_3",...(values.length>=18?["SEASONAL_NAIVE_12" as Method]:[])];
  const one=(history:number[],method:Method,step=1)=>{if(method==="NAIVE")return history[history.length-1];if(method==="LINEAR_TREND")return linearFit(history).predict(history.length+step-1);if(method==="SEASONAL_NAIVE_12")return history[Math.max(0,history.length-12+(step-1)%12)];return mean(history.slice(-3))};
  const holdout=Math.min(6,Math.max(2,Math.floor(values.length/3))),start=values.length-holdout,evaluations=methods.map(method=>{const actual:number[]=[],predicted:number[]=[];for(let i=start;i<values.length;i++){const history=values.slice(0,i);actual.push(values[i]);predicted.push(one(history,method))}return {method,...evaluation(actual,predicted),actual,predicted}}).sort((a,b)=>a.rmse-b.rmse||a.mae-b.mae),best=evaluations[0],method=(best?.method??"LINEAR_TREND") as Method;
  const forecast:number[]=[];for(let step=1;step<=horizon;step++){if(method==="MOVING_AVERAGE_3"){const history=[...values,...forecast];forecast.push(mean(history.slice(-3)))}else forecast.push(one(values,method,step))}const fit=linearFit(values),rmse=best?.rmse??0,intervals=forecast.map((value,i)=>({lower:value-1.96*rmse*Math.sqrt(i+1),upper:value+1.96*rmse*Math.sqrt(i+1)}));return {method,slopePerPeriod:fit.slope,forecast,intervals,backtest:{available:true,holdoutPeriods:holdout,...best}};
}
export function analystSeriesAnomaly(values:number[]){
  if(values.length<6)return {flagged:false,reason:"Anomaly detection requires at least 6 approved monthly periods with usable metric values.",score:null,threshold:null,method:null,expected:null};
  const current=values[values.length-1],history=values.slice(0,-1),center=median(history)!,deviations=history.map(v=>Math.abs(v-center)),mad=median(deviations)??0;
  let method="ROBUST_MAD",score=0,threshold=3.5;
  if(mad>0)score=.6745*(current-center)/mad;else{const avg=mean(history),sd=Math.sqrt(mean(history.map(v=>(v-avg)**2)));method="STANDARD_Z_FALLBACK";threshold=3;score=sd===0?(current===avg?0:(current>avg?Infinity:-Infinity)):(current-avg)/sd}
  return {flagged:Math.abs(score)>=threshold,score,threshold,method,expected:center,mad,current};
}
export function analystSimpleRegression(pairs:Array<{x:number;y:number}>){
  if(pairs.length<30)throw new AnalystInputError("Predictive modeling requires at least 30 complete numeric rows.");
  if(new Set(pairs.map(p=>p.x)).size<10)throw new AnalystInputError("The predictor needs at least 10 distinct numeric values.");
  const train=pairs.filter((_,i)=>i%5!==0),test=pairs.filter((_,i)=>i%5===0),fit=regression(train),pred=test.map(p=>fit.predict(p.x));
  return {result:{coefficient:fit.slope,intercept:fit.intercept,trainingRows:train.length,holdoutRows:test.length},evaluation:evaluation(test.map(p=>p.y),pred)};
}

export async function runForecast(datasetId:string,metricId:string,horizon=3){
  const parsedHorizon=Math.trunc(Number(horizon));horizon=Number.isFinite(parsedHorizon)?Math.max(1,Math.min(6,parsedHorizon)):3;
  const series=await metricSeries(datasetId,metricId);
  const {dataset,metric,periodQuality}=series;
  if(!periodQuality.monthly||periodQuality.missingMonths.length)throw new AnalystInputError("Advanced time analysis requires consecutive dated monthly periods; missing months and undated snapshots are not treated as complete monthly history.");
  const points=series.points.filter(point=>!periodQuality.incompletePeriods.includes(point.periodLabel));
  const values=points.map(p=>p.value),computed=analystTrendForecast(values,horizon),last=points[points.length-1],backtest=computed.backtest;
  const forecast=computed.forecast.map((value,i)=>({periodStart:addMonths(last.periodStart,i+1).toISOString(),step:i+1,value,interval:computed.intervals[i]}));
  const result={method:computed.method,metric:{id:metric.id,name:metric.name,fieldName:metric.fieldName,aggregation:metric.aggregation},history:points.map(p=>({periodStart:p.periodStart,periodEnd:p.periodEnd,value:p.value,versionId:p.versionId})),forecast,trend:{slopePerPeriod:computed.slopePerPeriod}};
  const limitations=[...periodQuality.warnings,"Forecast ranges are heuristic error bands, not calibrated probability intervals.","Trend extrapolation is not a guarantee and does not establish causation.","Unexpected market, pricing, operational or structural changes are not represented unless they are already reflected in the history.",backtest.available?"Rolling holdout error is based on the most recent "+backtest.holdoutPeriods+" historical periods and is not a guarantee of future accuracy.":"Backtest is unavailable."];
  const sourceVersionIds=points.map(p=>p.versionId);
  const saved=await db.analystForecast.upsert({where:{datasetId_metricId:{datasetId,metricId}},create:{workspaceId:dataset.workspaceId,datasetId,metricId,datasetVersionId:last.versionId,horizon,resultJson:JSON.stringify(result),evaluationJson:JSON.stringify(backtest),limitationsJson:JSON.stringify(limitations),sourceVersionIdsJson:JSON.stringify(sourceVersionIds)},update:{datasetVersionId:last.versionId,horizon,status:"READY",resultJson:JSON.stringify(result),evaluationJson:JSON.stringify(backtest),limitationsJson:JSON.stringify(limitations),sourceVersionIdsJson:JSON.stringify(sourceVersionIds),refreshedAt:new Date()}});
  const scenarios=await db.analystScenario.findMany({where:{forecastId:saved.id}});
  for(const scenario of scenarios){const scenarioResult={basis:"PERCENT_ADJUSTMENT_TO_BASELINE_FORECAST",adjustmentPercent:scenario.adjustmentPercent,forecast:forecast.map(p=>({...p,baselineValue:p.value,value:p.value*(1+scenario.adjustmentPercent/100)}))};await db.analystScenario.update({where:{id:scenario.id},data:{resultJson:JSON.stringify(scenarioResult)}})}
  await db.auditLog.create({data:{actorRole:"SYSTEM",action:"ANALYST_FORECAST_REFRESHED",metadata:JSON.stringify({forecastId:saved.id,datasetId,metricId,horizon,datasetVersionId:last.versionId})}});
  return saved;
}

export async function runAnomalyDetection(datasetId:string,metricId:string){
  const series=await metricSeries(datasetId,metricId);
  const {dataset,metric,periodQuality}=series;
  if(!periodQuality.monthly||periodQuality.missingMonths.length)throw new AnalystInputError("Advanced time analysis requires consecutive dated monthly periods; missing months and undated snapshots are not treated as complete monthly history.");
  const points=series.points.filter(point=>!periodQuality.incompletePeriods.includes(point.periodLabel));
  const detected=analystSeriesAnomaly(points.map(p=>p.value));
  if(!detected.method)return {flagged:false,reason:detected.reason};
  const current=points[points.length-1],history=points.slice(0,-1).map(p=>p.value),center=detected.expected!,mad=detected.mad!,method=detected.method,score=detected.score!,threshold=detected.threshold!;
  const sourceVersionIds=points.map(p=>p.versionId),safeScore=Number.isFinite(score)?score:(score>0?999:-999);
  const evidence={confidence:points.length>=12?"ESTABLISHED_HISTORY":"PRELIMINARY_HISTORY",historyPeriods:points.length,metric:{id:metric.id,name:metric.name},current:{versionId:current.versionId,periodStart:current.periodStart,periodEnd:current.periodEnd,value:current.value},baseline:{periods:history.length,median:center,mad},sourceVersionIds,method,score:safeScore,threshold};
  const existing=await db.analystAnomaly.findFirst({where:{datasetVersionId:current.versionId,metricId}});
  if(Math.abs(score)<threshold){
    if(existing)await db.analystAnomaly.delete({where:{id:existing.id}});
    return {flagged:false,score,threshold,evidence};
  }
  if(existing&&existing.method!==method)await db.analystAnomaly.delete({where:{id:existing.id}});
  const anomaly=existing&&existing.method===method
    ?await db.analystAnomaly.update({where:{id:existing.id},data:{score:safeScore,value:current.value,expected:center,evidenceJson:JSON.stringify(evidence),sourceVersionIdsJson:JSON.stringify(sourceVersionIds)}})
    :await db.analystAnomaly.create({data:{workspaceId:dataset.workspaceId,datasetId,metricId,datasetVersionId:current.versionId,method,score:safeScore,value:current.value,expected:center,evidenceJson:JSON.stringify(evidence),sourceVersionIdsJson:JSON.stringify(sourceVersionIds)}});
  return {flagged:true,anomaly,evidence};
}

export async function runPredictiveModel(datasetId:string,targetField:string,expectedVersionId?:string,jobId?:string){
  if(!targetField)throw new AnalystInputError("Choose the business outcome you want Analyst to model.");
  const dataset=await db.analyticsDataset.findUnique({where:{id:datasetId},include:{fields:{where:{approvedAt:{not:null},role:{not:"IGNORE"}}},versions:{orderBy:{version:"desc"},take:1}}});
  const version=dataset?.versions[0];if(!dataset||!dataset.active||!version||version.status!=="APPROVED"||!version.approvedAt)throw new AnalystInputError("Prepared dataset version not found.");if(expectedVersionId&&version.id!==expectedVersionId)throw new AnalystInputError("The prepared dataset changed after this model job was queued. Queue a new model run for the latest version.");if(!dataset.fields.some(f=>f.sourceName===targetField))throw new AnalystInputError("The selected business outcome is not available in the prepared dataset.");
  const rows=await loadDatasetRows(version.path),built=buildAutonomousModel(rows,targetField,dataset.fields),result={selectedMethod:built.selectedMethod,problemType:built.problemType,targetField,featureCount:built.featureNames.length,sourceRows:built.sourceRows,modelingRows:built.modelingRows,trainingRows:built.trainingRows,holdoutRows:built.holdoutRows,positiveLabel:built.positiveLabel??null,explanation:built.explanation};
  return db.$transaction(async tx=>{
    if(jobId){await tx.$queryRaw`SELECT id FROM "AnalystModelJob" WHERE id=${jobId} FOR UPDATE`;const job=await tx.analystModelJob.findUnique({where:{id:jobId}});if(job?.status!=="PROCESSING")throw new AnalystInputError("This model job is no longer processing. Queue a new run.");}
    await tx.$queryRaw`SELECT id FROM "AnalyticsDataset" WHERE id=${datasetId} FOR UPDATE`;
    const current=await tx.analyticsDataset.findUnique({where:{id:datasetId},include:{versions:{orderBy:{version:"desc"},take:1}}});
    if(!current?.active||current.versions[0]?.id!==version.id||current.versions[0]?.status!=="APPROVED")throw new AnalystInputError("The prepared dataset changed while modeling. Queue a new run for the latest version.");
    const saved=await tx.analystPredictiveModel.upsert({where:{datasetId_targetField_predictorField_method:{datasetId,targetField,predictorField:"AUTO",method:"AUTO_SELECTED"}},create:{workspaceId:dataset.workspaceId,datasetId,datasetVersionId:version.id,targetField,predictorField:"AUTO",method:"AUTO_SELECTED",problemType:built.problemType,featureFieldsJson:JSON.stringify(built.featureNames),resultJson:JSON.stringify(result),evaluationJson:JSON.stringify({baselineCrossValidation:built.baselineCrossValidation,candidates:built.candidates,holdout:built.holdout,baselineHoldout:built.baselineHoldout,robustnessChecks:built.robustnessChecks}),modelCardJson:JSON.stringify(built.modelCard),limitationsJson:JSON.stringify(built.limitations)},update:{datasetVersionId:version.id,problemType:built.problemType,featureFieldsJson:JSON.stringify(built.featureNames),resultJson:JSON.stringify(result),evaluationJson:JSON.stringify({baselineCrossValidation:built.baselineCrossValidation,candidates:built.candidates,holdout:built.holdout,baselineHoldout:built.baselineHoldout,robustnessChecks:built.robustnessChecks}),modelCardJson:JSON.stringify(built.modelCard),limitationsJson:JSON.stringify(built.limitations)}});
    if(jobId)await tx.analystModelJob.update({where:{id:jobId},data:{status:"COMPLETED",completedAt:new Date(),error:null}});
    return saved;
  });
}

async function failModelJob(job:{id:string;workspaceId:string;usagePeriod:string},message:string,completedAt:Date,staleBefore?:Date){
 return db.$transaction(async tx=>{
  const failed=await tx.analystModelJob.updateMany({where:{id:job.id,status:"PROCESSING",...(staleBefore?{startedAt:{lt:staleBefore}}:{})},data:{status:"FAILED",error:message,completedAt}});
  if(failed.count)await tx.analystUsage.updateMany({where:{workspaceId:job.workspaceId,period:job.usagePeriod,modelRuns:{gt:0}},data:{modelRuns:{decrement:1}}});
  return failed.count;
 });
}

export async function processNextAnalystModelJob(now=new Date()){
  const staleBefore=new Date(now.getTime()-30*60*1000);
  const stale=await db.analystModelJob.findFirst({where:{status:"PROCESSING",startedAt:{lt:staleBefore}},orderBy:{startedAt:"asc"}});
  const staleFailed=stale?await failModelJob(stale,"Model worker exceeded the bounded processing window.",now,staleBefore):0;
  const queued=await db.analystModelJob.findFirst({where:{status:"QUEUED"},orderBy:{createdAt:"asc"}});
  if(!queued)return {processed:0,completed:0,failed:staleFailed};
  const claimed=await db.analystModelJob.updateMany({where:{id:queued.id,status:"QUEUED"},data:{status:"PROCESSING",startedAt:now,error:null}});
  if(!claimed.count)return {processed:0,completed:0,failed:staleFailed};
  const workspace=await db.analyticsWorkspace.findUnique({where:{id:queued.workspaceId},select:{userId:true}});
  try{
    if(!workspace||!(await getAnalystAccess(workspace.userId)).allowed)throw new AnalystInputError("Averidi Analyst subscription is not currently eligible for model processing.");
    const model=await runPredictiveModel(queued.datasetId,queued.targetField,queued.datasetVersionId,queued.id);
    let result:any={};try{result=JSON.parse(model.resultJson)}catch{}
    let evaluation:any={};try{evaluation=JSON.parse(model.evaluationJson)}catch{}
    const holdout=evaluation?.holdout||{},metric=result.problemType==="BINARY_CLASSIFICATION"?(holdout.rocAuc!==undefined?"ROC AUC "+Number(holdout.rocAuc).toFixed(3):holdout.accuracy!==undefined?"accuracy "+(Number(holdout.accuracy)*100).toFixed(1)+"%":"validated holdout results"):(holdout.r2!==undefined&&holdout.r2!==null?"R² "+Number(holdout.r2).toFixed(3):holdout.rmse!==undefined?"RMSE "+Number(holdout.rmse).toFixed(2):"validated holdout results");
    await notifyUser(workspace.userId,"ANALYST_MODEL_READY","Averidi Analyst model ready","Predictive modeling for "+queued.targetField+" is complete. Analyst selected "+String(result.selectedMethod||"the strongest validated candidate").replaceAll("_"," ").toLowerCase()+" with "+metric+". Open Averidi Analyst Advanced to review the validation evidence and limitations.",undefined,"analyst-model-ready/"+queued.id).catch(()=>undefined);
    await db.auditLog.create({data:{userId:workspace.userId,actorRole:"SYSTEM",action:"ANALYST_AUTONOMOUS_PREDICTIVE_MODEL_COMPLETED",metadata:JSON.stringify({jobId:queued.id,modelId:model.id,datasetId:queued.datasetId,targetField:queued.targetField,datasetVersionId:queued.datasetVersionId})}}).catch(()=>undefined);
    return {processed:1,completed:1,failed:staleFailed};
  }catch(error){
    const failure=analystFailure(error,"model-worker","processing"),message=failure.body.error;
    const failed=await failModelJob(queued,message,new Date());
    if(workspace)await db.auditLog.create({data:{userId:workspace.userId,actorRole:"SYSTEM",action:"ANALYST_PREDICTIVE_MODEL_FAILED",metadata:JSON.stringify({jobId:queued.id,datasetId:queued.datasetId,targetField:queued.targetField,reference:failure.body.reference,code:failure.body.code})}}).catch(()=>undefined);
    return {processed:1,completed:0,failed:staleFailed+failed};
  }
}

export async function createScenario(forecastId:string,name:string,adjustmentPercent:number){
  if(!Number.isFinite(adjustmentPercent)||adjustmentPercent<-90||adjustmentPercent>300)throw new AnalystInputError("Scenario adjustment must be between -90% and 300%.");
  const forecast=await db.analystForecast.findUnique({where:{id:forecastId}});if(!forecast)throw new AnalystInputError("Forecast not found.");
  const base=JSON.parse(forecast.resultJson) as {forecast:Array<{periodStart:string;step:number;value:number}>};
  const result={basis:"PERCENT_ADJUSTMENT_TO_BASELINE_FORECAST",adjustmentPercent,forecast:base.forecast.map(p=>({...p,baselineValue:p.value,value:p.value*(1+adjustmentPercent/100)}))};
  return db.analystScenario.upsert({where:{forecastId_name:{forecastId,name}},create:{forecastId,name,adjustmentPercent,resultJson:JSON.stringify(result)},update:{adjustmentPercent,resultJson:JSON.stringify(result)}});
}

export async function refreshAdvancedAnalytics(datasetId:string){
  const [existingForecasts,metrics]=await Promise.all([
    db.analystForecast.findMany({where:{datasetId},select:{metricId:true,horizon:true}}),
    db.analystMetric.findMany({where:{datasetId,active:true,approvedAt:{not:null}},select:{id:true,name:true}}),
  ]);
  const horizons=new Map(existingForecasts.map(f=>[f.metricId,f.horizon])),warnings:string[]=[];
  let forecasted=0,forecastEligible=0,anomalies=0;
  for(const metric of metrics){
    try{
      const series=await metricSeries(datasetId,metric.id);
      if(series.periodQuality.monthly&&!series.periodQuality.missingMonths.length&&series.periodQuality.completePoints.length>=6){
        forecastEligible++;
        await runForecast(datasetId,metric.id,horizons.get(metric.id)??3);
        forecasted++;
      }
    }catch(e){warnings.push(metric.name+" forecast: "+analystFailure(e,"advanced-refresh","calculation").body.error)}
    try{
      const r=await runAnomalyDetection(datasetId,metric.id);
      if(r.flagged){
        anomalies++;
        if(r.anomaly&&!r.anomaly.notifiedAt){
          const dataset=await db.analyticsDataset.findUnique({where:{id:datasetId},include:{workspace:{select:{userId:true}}}});
          if(dataset){
            const title=metric.name+" anomaly detected",body="Averidi Analyst flagged the latest approved monthly value as statistically unusual relative to prior approved periods. Review the evidence before drawing a business conclusion.";
            await notifyUser(dataset.workspace.userId,"ANALYST_ANOMALY",title,body,undefined,"analyst-anomaly/"+r.anomaly.id);
            await db.analystAnomaly.update({where:{id:r.anomaly.id},data:{notifiedAt:new Date()}});
          }
        }
      }
    }catch(e){warnings.push(metric.name+" anomaly: "+analystFailure(e,"advanced-refresh","calculation").body.error)}
  }
  await db.auditLog.create({data:{actorRole:"SYSTEM",action:"ANALYST_ADVANCED_AUTONOMOUS_REFRESHED",metadata:JSON.stringify({datasetId,metrics:metrics.length,forecastEligible,forecasted,anomalies,warnings:[...new Set(warnings)]})}}).catch(()=>undefined);
  return {metrics:metrics.length,forecastEligible,forecasted,anomalies,warnings:[...new Set(warnings)]};
}

