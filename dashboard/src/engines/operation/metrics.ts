import {OPERATIONS_METRIC_DEFINITIONS} from "./metric-definitions";
import {createHash} from "node:crypto";
import {eligibleMetricMappings,type MetricContext,type MetricOutcome} from "./metric-engine";
import {operationsMetricRulesSchema,type OperationsMetricRules,type OperationsCalculationContract,type OperationsCalculationResult,type OperationsMetricEligibilityEvidence} from "./contracts";

export type OperationsPolicy=Omit<OperationsMetricRules,'versionId'>;
type OperationsConceptKey='OPERATIONS_COMPLETED'|'OPERATIONS_HOURS'|'OPERATIONS_CYCLE_HOURS'|'OPERATIONS_ERRORS'|'OPERATIONS_INSPECTED';

function completeNonnegativeValues(rows:MetricContext['rows'],field:string,count=false):{ok:boolean;total:number;reason:string|null}{
 let total=0;
 for(const row of rows){
  const value=row[field];
  if(typeof value!=='number'||!Number.isFinite(value)||value<0)
   return {ok:false,total:0,reason:`The field ${field} contains missing, nonnumeric or negative values.`};
  if(count&&!Number.isSafeInteger(value))
   return {ok:false,total:0,reason:`The field ${field} contains fractional values although this measure represents a count.`};
  total+=value;
  if(!Number.isFinite(total)||(count&&!Number.isSafeInteger(total)))
   return {ok:false,total:0,reason:`The total for ${field} exceeds supported numeric precision.`};
 }
 return {ok:true,total,reason:null};
}
function repeatedDocumentTotal(ctx:MetricContext,field:string,groupFieldOverride?:string):string|null{
 const orderField=ctx.mappings.find(mapping=>mapping.canonicalConcept==='ORDER')?.sourceField??groupFieldOverride;
 const line=ctx.mappings.find(mapping=>mapping.canonicalConcept==='LINE_ITEM')??ctx.mappings.find(mapping=>mapping.canonicalConcept==='IDENTIFIER'&&/line|row|record|operation|task|process/i.test(mapping.sourceField));
 if(!orderField||!line)return null;
 const groups=new Map<string,{line:string;amount:number}[]>();
 for(const row of ctx.rows){
  const orderValue=row[orderField],lineValue=row[line.sourceField],amount=row[field];
  if(orderValue===null||orderValue===undefined||lineValue===null||lineValue===undefined||typeof amount!=='number'||!Number.isFinite(amount))continue;
  const key=String(orderValue),items=groups.get(key)??[];
  items.push({line:String(lineValue),amount});groups.set(key,items);
 }
 for(const [orderId,items] of groups){
  const distinctLines=new Set(items.map(item=>item.line));
  if(items.length>1&&distinctLines.size===items.length&&items.every(item=>Object.is(item.amount,items[0].amount)))
   return `The same ${field} value is repeated across distinct detail records for work order ${orderId}; it may be a work-order aggregate total and is not summed to avoid double counting.`;
 }
 return null;
}
function explicitDefectSemantics(field:string):boolean{
 return /defect|defective|rejected|non.?conform|scrap/i.test(field);
}

/** Each Operations measure is evaluated independently against the prepared records.
 * No row-grain, period, labor-population or questionnaire confirmation is a global gate. */
export function calculateDashboardOperationsMetrics(ctx:MetricContext,_policy:OperationsPolicy,evidence?:OperationsMetricEligibilityEvidence):MetricOutcome[]{
 return OPERATIONS_METRIC_DEFINITIONS.map(definition=>{
  const matched=definition.requires.map(key=>eligibleMetricMappings(ctx.mappings,key));
  const rawDates=ctx.dateField?ctx.rows.map(row=>row[ctx.dateField!]):[];
  const dates=rawDates.filter(value=>value!==null&&value!==undefined).map(value=>new Date(String(value))).filter(value=>!Number.isNaN(value.getTime())).sort((left,right)=>left.getTime()-right.getTime());
  const selectedDateComplete=Boolean(ctx.dateField)&&rawDates.length===ctx.rows.length&&dates.length===rawDates.length;
  const period=ctx.dateField&&selectedDateComplete&&dates.length
   ?{start:dates[0].toISOString().slice(0,10),end:dates[dates.length-1].toISOString().slice(0,10)}
   :null;
  const lineage={datasetVersionId:ctx.versionId,fields:matched.flatMap(items=>items.map(item=>item.sourceField)),rowCount:ctx.rows.length,period,currency:null,definitionVersion:"operations-v2-"+createHash("sha256").update(JSON.stringify({definition,fields:lineageFields(matched)})).digest("hex").slice(0,20),filters:ctx.appliedFilters??[]};
  const reject=(reason:string):MetricOutcome=>({key:definition.key,status:"UNAVAILABLE",value:null,reason,definition,lineage});
  if(!ctx.rows.length)return reject("No operational records are available for this calculation.");
  if(matched.some(items=>items.length!==1))return reject("The required operational source field is missing or has more than one competing mapping.");
  const fields=matched.map(items=>items[0].sourceField);
  const duplicateAffectedFields=new Set(ctx.duplicateAffectedFields??[]);
  if(fields.some(field=>duplicateAffectedFields.has(field)))return reject("Unresolved duplicate source rows affect a field required by this Operations measure. Independent Operations measures remain available.");
  if(definition.key==="OPERATIONS_PRODUCTIVITY"&&!evidence?.populationRelationships.labor.compatible)
   return reject(evidence?.populationRelationships.labor.evidence??"A complete, unique workforce or operational-record key is required to establish a compatible labor population.");
  if(definition.key==="OPERATIONS_AVG_CYCLE_HOURS"&&!evidence?.populationRelationships.cycle.compatible)
   return reject(evidence?.populationRelationships.cycle.evidence??"A complete, unique work-order/job/task/line or operational-record key is required to establish a compatible cycle-time population.");
  if(definition.key==="OPERATIONS_DEFECT_RATE"&&!evidence?.populationRelationships.inspection.compatible)
   return reject(evidence?.populationRelationships.inspection.evidence??"A complete, unique inspection/sample/lot/batch or operational-record key is required to establish a compatible inspection population.");
  for(const field of fields){
   const interpretedRepeat=evidence?.repeatedTotals.find(item=>item.measureField===field);
   const repeated=repeatedDocumentTotal(ctx,field,interpretedRepeat?.groupField);
   if(repeated)return reject(interpretedRepeat?.evidence??repeated);
  }
  const countConcepts=new Set(["OPERATIONS_COMPLETED","OPERATIONS_ERRORS","OPERATIONS_INSPECTED"]);
  const totals=new Map<string,number>();
  for(let index=0;index<definition.requires.length;index++){
   const concept=definition.requires[index] as OperationsConceptKey;
   const field=fields[index];
   const result=completeNonnegativeValues(ctx.rows,field,countConcepts.has(concept));
   if(!result.ok)return reject(result.reason??"The source values are not suitable for this measure.");
   totals.set(concept,result.total);
  }
  const completed=totals.get("OPERATIONS_COMPLETED")??0;
  const hours=totals.get("OPERATIONS_HOURS")??0;
  const errors=totals.get("OPERATIONS_ERRORS")??0;
  const inspected=totals.get("OPERATIONS_INSPECTED")??0;
  if(definition.key==="OPERATIONS_DEFECT_RATE"&&!explicitDefectSemantics(fields[0]))
   return reject("The error field does not explicitly identify defective units; operational errors are retained as a separate measure.");
  if(definition.key==="OPERATIONS_DEFECT_RATE"&&errors>inspected)
   return reject("Defective units exceed inspected units, so the defect rate is not valid.");
  let value:number|null=null;
  switch(definition.key){
   case "OPERATIONS_COMPLETED_TOTAL":value=completed;break;
   case "OPERATIONS_LABOR_HOURS":value=hours;break;
   case "OPERATIONS_PRODUCTIVITY":value=hours>0?completed/hours:null;break;
   case "OPERATIONS_AVG_CYCLE_HOURS":value=completed>0?(totals.get("OPERATIONS_CYCLE_HOURS")??0)/completed:null;break;
   case "OPERATIONS_ERRORS_TOTAL":value=errors;break;
   case "OPERATIONS_INSPECTED_TOTAL":value=inspected;break;
   case "OPERATIONS_DEFECT_RATE":value=inspected>0?errors/inspected:null;break;
  }
  if(value===null||!Number.isFinite(value))return reject("A required denominator is zero or the calculated result is invalid.");
  return {key:definition.key,status:"READY",value,reason:null,definition,lineage};
 });
}
function lineageFields(matched:ReturnType<typeof eligibleMetricMappings>[]){return matched.flatMap(items=>items.map(item=>item.sourceField));}

/** Domain entry point accepts Operations-owned policy; legacy saved confirmations are ignored. */
export function calculateOperationsFromContract(contract:OperationsCalculationContract):OperationsCalculationResult{
 if(contract.versionId!==contract.context.versionId)throw Error("INVALID_OPERATIONS_CONTRACT");
 const parsed=operationsMetricRulesSchema.safeParse(contract.policy);
 if(!parsed.success||parsed.data.versionId!==contract.versionId)throw Error("INVALID_OPERATIONS_CONTRACT");
 const {versionId:_versionId,...policy}=parsed.data;
 return calculateDashboardOperationsMetrics(contract.context,policy,contract.evidence);
}
