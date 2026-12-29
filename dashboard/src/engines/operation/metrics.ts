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
function repeatedDocumentTotal(ctx:MetricContext,field:string,evidence?:OperationsMetricEligibilityEvidence):string|null{
 const candidates=(evidence?.repeatedTotals??[]).filter(item=>item.measureField===field);
 for(const candidate of candidates){
  const rows=ctx.rows.filter(row=>String(row[candidate.groupField]??'')===candidate.groupValue);
  if(rows.length<2)continue;
  const values=rows.map(row=>row[field]);
  if(!values.every(value=>typeof value==='number'&&Number.isFinite(value)&&Object.is(value,values[0])))continue;
  // Repeated values across genuinely different detail records are evidence of a
  // document-level total. Identical full rows are handled by duplicate-row controls.
  const details=new Set(rows.map(row=>JSON.stringify(Object.entries(row).filter(([key])=>key!==field&&key!==candidate.groupField))));
  if(details.size>1)return `The same ${field} value is repeated across distinct detail records for ${candidate.groupField} ${candidate.groupValue}; it may be an aggregate total and is not summed to avoid double counting.`;
 }
 const orderField=ctx.mappings.find(mapping=>mapping.canonicalConcept==='ORDER')?.sourceField;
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
  if(ctx.dateField&&!selectedDateComplete&&["OPERATIONS_PRODUCTIVITY","OPERATIONS_AVG_CYCLE_HOURS","OPERATIONS_DEFECT_RATE"].includes(definition.key))
   return reject("The selected operational date field is incomplete or contains unparseable values, so the component measures cannot be reconciled to one complete reporting period. Independent totals remain available.");
  const fields=matched.map(items=>items[0].sourceField);
  const duplicateAffectedFields=new Set(ctx.duplicateAffectedFields??[]);
  if(fields.some(field=>duplicateAffectedFields.has(field)))return reject("Unresolved duplicate source rows affect a field required by this Operations measure. Independent Operations measures remain available.");
  if(definition.key==="OPERATIONS_PRODUCTIVITY"&&!evidence?.populationRelationships.labor.compatible)
   return reject(evidence?.populationRelationships.labor.evidence??"A complete, unique workforce or operational-record key is required to establish a compatible labor population.");
  const selectedCycleName=fields[0].normalize("NFKC").replace(/[_./-]+/g," ").toLowerCase();
  const selectedCycleBasis=definition.key==="OPERATIONS_AVG_CYCLE_HOURS"
   ?evidence&&evidence.cycleBasis.field===fields[0]?evidence.cycleBasis.basis
    :/\b(total|aggregate|cumulative)\b/.test(selectedCycleName)?"TOTAL"
    :/\b(average|avg|per unit|per job|per item|each job|each unit)\b/.test(selectedCycleName)||ctx.rows.every(row=>row[fields[1]]===1)?"PER_COMPLETION":"UNKNOWN"
   :null;
  if(definition.key==="OPERATIONS_AVG_CYCLE_HOURS"&&selectedCycleBasis==="UNKNOWN")
   return reject(evidence?.cycleBasis.field===fields[0]?evidence.cycleBasis.evidence:"The selected cycle-duration field does not establish a total or per-completion basis.");
  const selectedDefectName=fields[0].normalize("NFKC").replace(/[_./-]+/g," ").toLowerCase();
  const selectedDefectBasis=definition.key==="OPERATIONS_DEFECT_RATE"
   ?evidence&&evidence.defectSemantics.field===fields[0]?evidence.defectSemantics.basis
    :/\b(defective units|rejected units|nonconforming units|non conforming units|scrapped units|defective quantity|rejected quantity)\b/.test(selectedDefectName)?"DISTINCT_DEFECTIVE_UNITS":"INCIDENTS_OR_ERRORS"
   :null;
  if(definition.key==="OPERATIONS_DEFECT_RATE"&&selectedDefectBasis!=="DISTINCT_DEFECTIVE_UNITS")
   return reject(evidence?.defectSemantics.field===fields[0]?evidence.defectSemantics.evidence:"The selected source field does not establish a distinct defective-unit count; operational errors remain available separately.");
  for(const field of fields){
   const repeated=repeatedDocumentTotal(ctx,field,evidence);
   if(repeated)return reject(repeated);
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
  if(definition.key==="OPERATIONS_DEFECT_RATE"&&errors>inspected)
   return reject("Defective units exceed inspected units, so the defect rate is not valid.");
  let value:number|null=null;
  switch(definition.key){
   case "OPERATIONS_COMPLETED_TOTAL":value=completed;break;
   case "OPERATIONS_LABOR_HOURS":value=hours;break;
   case "OPERATIONS_PRODUCTIVITY":value=hours>0?completed/hours:null;break;
   case "OPERATIONS_AVG_CYCLE_HOURS":{
    const cycleHours=totals.get("OPERATIONS_CYCLE_HOURS")??0;
    if(selectedCycleBasis==="PER_COMPLETION"){
     let weighted=0;
     for(let index=0;index<ctx.rows.length;index++){
      const duration=ctx.rows[index][fields[0]],units=ctx.rows[index][fields[1]];
      if(typeof duration!=="number"||!Number.isFinite(duration)||typeof units!=="number"||!Number.isFinite(units)){weighted=Number.NaN;break;}
      weighted+=duration*units;
     }
     value=completed>0&&Number.isFinite(weighted)?weighted/completed:null;
    }else value=completed>0?cycleHours/completed:null;
    break;
   }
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
