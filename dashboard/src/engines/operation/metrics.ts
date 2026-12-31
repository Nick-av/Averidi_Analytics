import {OPERATIONS_METRIC_DEFINITIONS} from "./metric-definitions";
import {createHash} from "node:crypto";
import {eligibleMetricMappings,type MetricContext,type MetricOutcome} from "../metrics/metric-engine";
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
 for(const candidate of candidates){const rows=ctx.rows.filter(row=>String(row[candidate.groupField]??'')===candidate.groupValue);if(rows.length<2)continue;const values=rows.map(row=>row[field]);if(!values.every(value=>typeof value==='number'&&Number.isFinite(value)&&Object.is(value,values[0])))continue;const details=new Set(rows.map(row=>JSON.stringify(Object.entries(row).filter(([key])=>key!==field&&key!==candidate.groupField))));if(details.size>1)return `The same ${field} value repeats across distinct detail records grouped by ${candidate.groupField}; it may be an aggregate total and is withheld to prevent double counting.`;}
 return null;
}

function selectedCycleBasisForField(evidence:OperationsMetricEligibilityEvidence|undefined,field:string):'TOTAL'|'PER_COMPLETION'|'UNKNOWN'{return [...(evidence?.cycleBasis.alternatives??[]),...(evidence?.cycleBasis.field?[{field:evidence.cycleBasis.field,basis:evidence.cycleBasis.basis,evidence:evidence.cycleBasis.evidence}]:[])].find(item=>item.field===field)?.basis??'UNKNOWN';}
/** Each Operations measure is evaluated independently against the prepared records.
 * No row-grain, period, labor-population or questionnaire confirmation is a global gate. */
export function calculateDashboardOperationsMetrics(ctx:MetricContext,_policy:OperationsPolicy,evidence?:OperationsMetricEligibilityEvidence):MetricOutcome[]{
 return OPERATIONS_METRIC_DEFINITIONS.map(definition=>{
  const matched=definition.requires.map(key=>eligibleMetricMappings(ctx.mappings,key));
  const rawDates=ctx.dateField?ctx.rows.map(row=>row[ctx.dateField!]):[];
  const dates=rawDates.filter(value=>value!==null&&value!==undefined).map(value=>new Date(String(value))).filter(value=>!Number.isNaN(value.getTime())).sort((left,right)=>left.getTime()-right.getTime());
  // Period is lineage metadata only. Date completeness is evaluated by the
  // interpreter for the specific component populations used by each ratio;
  // an incomplete optional dashboard date must not block otherwise valid metrics.
  const period=ctx.dateField&&rawDates.length===ctx.rows.length&&dates.length===rawDates.length
   ?{start:dates[0].toISOString().slice(0,10),end:dates[dates.length-1].toISOString().slice(0,10)}
   :null;
  const lineage={datasetVersionId:ctx.versionId,fields:matched.flatMap(items=>items.map(item=>item.sourceField)),rowCount:ctx.rows.length,period,currency:null,definitionVersion:"operations-v2-"+createHash("sha256").update(JSON.stringify({definition,fields:lineageFields(matched)})).digest("hex").slice(0,20),filters:ctx.appliedFilters??[]};
  const reject=(reason:string):MetricOutcome=>({key:definition.key,status:"UNAVAILABLE",value:null,reason,definition,lineage});
  if(!ctx.rows.length)return reject("No operational records are available for this calculation.");
  if(matched.some(items=>items.length!==1))return reject("The required operational source field is missing or has more than one competing mapping.");
  const fields=matched.map(items=>items[0].sourceField);
  const duplicateAffectedFields=new Set(ctx.duplicateAffectedFields??[]);
  if(fields.some(field=>duplicateAffectedFields.has(field)))return reject("Unresolved duplicate source rows affect a field required by this Operations measure. Independent Operations measures remain available.");
  if(definition.key==="OPERATIONS_PRODUCTIVITY"&&(!evidence?.populationRelationships.labor.compatible||!evidence.populationRelationships.labor.sameRecord||!evidence.populationRelationships.labor.periodAligned))return reject(evidence?.populationRelationships.labor.evidence??"Labor productivity requires complete labor and completed-work populations linked by a reliable operational key and aligned reporting dates.");
  if(definition.key==="OPERATIONS_AVG_CYCLE_HOURS"&&(!evidence?.populationRelationships.cycle.compatible||!evidence.populationRelationships.cycle.sameRecord||!evidence.populationRelationships.cycle.periodAligned))return reject(evidence?.populationRelationships.cycle.evidence??"Cycle time requires compatible completed-work and cycle-duration populations and aligned reporting dates.");
  if(definition.key==="OPERATIONS_DEFECT_RATE"&&(!evidence?.populationRelationships.inspection.compatible||!evidence.populationRelationships.inspection.sameRecord||!evidence.populationRelationships.inspection.periodAligned))return reject(evidence?.populationRelationships.inspection.evidence??"Defect rate requires compatible inspection populations and aligned reporting dates.");
  const cycleEvidence=definition.key==="OPERATIONS_AVG_CYCLE_HOURS"?[...(evidence?.cycleBasis.alternatives??[]),...(evidence?.cycleBasis.field?[{field:evidence.cycleBasis.field,basis:evidence.cycleBasis.basis,evidence:evidence.cycleBasis.evidence}]:[])].find(item=>item.field===fields[0]):null;
  const selectedCycleBasis=cycleEvidence?.basis??"UNKNOWN";
  if(definition.key==="OPERATIONS_AVG_CYCLE_HOURS"&&selectedCycleBasis==="UNKNOWN")return reject(cycleEvidence?.evidence??"No evidence establishes whether the selected cycle duration is a total or per-completion measure.");
  const selectedErrorMappings=eligibleMetricMappings(ctx.mappings,"OPERATIONS_ERRORS");
  const defectEvidence=selectedErrorMappings.length===1?[...(evidence?.defectSemantics.alternatives??[]),...(evidence?.defectSemantics.field?[{field:evidence.defectSemantics.field,basis:evidence.defectSemantics.basis,unitIdentityField:evidence.defectSemantics.unitIdentityField??null,evidence:evidence.defectSemantics.evidence}]:[])].find(item=>item.field===selectedErrorMappings[0].sourceField):null;
  const unitIdentityField=defectEvidence?.unitIdentityField??null;
  const unitLevelEvidence=defectEvidence?.basis==="DISTINCT_DEFECTIVE_UNITS"&&Boolean(unitIdentityField);
  if(definition.key==="OPERATIONS_DEFECT_RATE"&&!unitLevelEvidence)return reject(defectEvidence?.evidence??"A distinct defective-unit rate requires a physical unit identity and binary defect and inspected indicators; incident counts remain separately available.");
  for(const field of fields){
   const perUnitBinaryIndicator=unitLevelEvidence&&["OPERATIONS_DEFECT_RATE","OPERATIONS_ERRORS_TOTAL","OPERATIONS_INSPECTED_TOTAL"].includes(definition.key);
   const perCompletionDuration=definition.key==="OPERATIONS_AVG_CYCLE_HOURS"&&selectedCycleBasisForField(evidence,fields[0])==="PER_COMPLETION";
   if(perUnitBinaryIndicator||perCompletionDuration)continue;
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
  let errors=totals.get("OPERATIONS_ERRORS")??0;
  let inspected=totals.get("OPERATIONS_INSPECTED")??0;
  if(unitLevelEvidence&&["OPERATIONS_ERRORS_TOTAL","OPERATIONS_INSPECTED_TOTAL"].includes(definition.key)){
   if(!unitIdentityField||!ctx.rows.every(row=>row[unitIdentityField]!==null&&row[unitIdentityField]!==undefined&&String(row[unitIdentityField]).trim()!==''&&(row[fields[0]]===0||row[fields[0]]===1)))return reject("Distinct unit totals require a complete physical unit identity and a binary per-unit indicator on every inspection record.");
   const units=new Map<string,boolean>();
   for(const row of ctx.rows){const key=String(row[unitIdentityField]);units.set(key,(units.get(key)??false)||row[fields[0]]===1);}
   const distinctTotal=[...units.values()].filter(Boolean).length;
   if(definition.key==="OPERATIONS_ERRORS_TOTAL"){errors=distinctTotal;totals.set("OPERATIONS_ERRORS",errors);}
   else{inspected=distinctTotal;totals.set("OPERATIONS_INSPECTED",inspected);}
   lineage.fields=[...new Set([...lineage.fields,unitIdentityField])];
  }
  if(definition.key==="OPERATIONS_DEFECT_RATE"){
   if(!unitIdentityField||!ctx.rows.every(row=>row[unitIdentityField]!==null&&row[unitIdentityField]!==undefined&&String(row[unitIdentityField]).trim()!==''&&(row[fields[0]]===0||row[fields[0]]===1)&&(row[fields[1]]===0||row[fields[1]]===1)))return reject("Distinct defective units cannot be established: a complete physical unit identity and binary defect and inspected indicators are required on every inspection record.");
   const units=new Map<string,{defective:boolean;inspected:boolean}>();
   for(const row of ctx.rows){const key=String(row[unitIdentityField]),unit=units.get(key)??{defective:false,inspected:false};unit.defective=unit.defective||row[fields[0]]===1;unit.inspected=unit.inspected||row[fields[1]]===1;units.set(key,unit);}
   const inspectedUnits=[...units.values()].filter(unit=>unit.inspected),defectiveUnits=inspectedUnits.filter(unit=>unit.defective);
   if([...units.values()].some(unit=>unit.defective&&!unit.inspected))return reject("A unit is marked defective without being marked inspected; the distinct-unit defect population is inconsistent.");
   errors=defectiveUnits.length;inspected=inspectedUnits.length;totals.set("OPERATIONS_ERRORS",errors);totals.set("OPERATIONS_INSPECTED",inspected);
   lineage.fields=[...new Set([...lineage.fields,unitIdentityField])];
  }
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
