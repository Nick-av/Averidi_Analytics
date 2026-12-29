import type {DashboardPreparedData} from '../ingestion/ingest';
import {OPERATIONS_BASE_FIELD_CONCEPTS,OPERATIONS_FIELD_CONCEPTS} from './contracts';

export const OPERATIONS_AUTO_CONFIRM_THRESHOLD=0.9;
export type OperationsConcept=typeof OPERATIONS_BASE_FIELD_CONCEPTS[number]|typeof OPERATIONS_FIELD_CONCEPTS[number];
export type OperationsCandidate={concept:OperationsConcept;confidence:number;evidence:string};
export type OperationsFieldInterpretation={
 name:string;concept:OperationsConcept|'UNKNOWN';dataType:string;confidence:number;evidence:string;
 confirmationStatus:'AUTO_CONFIRMED'|'USER_CONFIRMED'|'NEEDS_CONFIRMATION';complete:boolean;distinctCount:number;unique:boolean;
 candidates:OperationsCandidate[];alternatives:OperationsCandidate[];ambiguous:boolean;
};
export type OperationsInterpretation={
 version:1;fields:OperationsFieldInterpretation[];
 autoConfirmedMappings:{sourceField:string;canonicalConcept:OperationsConcept;confidence:number;evidence:string}[];
 confirmedMappings:{sourceField:string;canonicalConcept:OperationsConcept;confidence:number;evidence:string}[];
 ambiguousFields:string[];warnings:string[];
 rowGrain:{level:'LINE_ITEM'|'ORDER'|'RECORD'|'UNKNOWN';keyField:string|null;evidence:string};
 populationEvidence:{workforceFields:string[];workScopeFields:string[];inspectionFields:string[]};
 periodCoverage:{field:string;start:string|null;end:string|null;distinctPeriods:number;complete:boolean}[];
 repeatedTotals:{measureField:string;groupField:string;groupValue:string;value:number;rowCount:number;evidence:string}[];
 populationRelationships:{labor:{compatible:boolean;periodAligned:boolean;keyFields:string[];evidence:string};cycle:{compatible:boolean;periodAligned:boolean;keyFields:string[];evidence:string};inspection:{compatible:boolean;periodAligned:boolean;keyFields:string[];evidence:string}};
 cycleBasis:{field:string|null;basis:'TOTAL'|'PER_COMPLETION'|'UNKNOWN';evidence:string;alternatives?:{field:string;basis:'TOTAL'|'PER_COMPLETION'|'UNKNOWN';evidence:string}[]};
 defectSemantics:{field:string|null;basis:'DISTINCT_DEFECTIVE_UNITS'|'INCIDENTS_OR_ERRORS'|'UNKNOWN';evidence:string;unitIdentityField?:string|null;alternatives?:{field:string;basis:'DISTINCT_DEFECTIVE_UNITS'|'INCIDENTS_OR_ERRORS';unitIdentityField:string|null;evidence:string}[]};
};

/** Preserve the origin of unchanged mappings; only actual corrections become user-confirmed. */
export function operationsMappingConfirmationSource(
 sourceField:string,
 canonicalConcept:OperationsConcept,
 existingMappings:readonly {sourceField:string;canonicalConcept:string;confirmationSource?:'AUTO'|'USER'}[],
 suggestions:readonly {sourceField:string;proposedConcept:string;confirmationStatus:string}[],
):'AUTO'|'USER'{
 const existing=existingMappings.find(mapping=>mapping.sourceField===sourceField);
 if(existing?.canonicalConcept===canonicalConcept)return existing.confirmationSource==='AUTO'?'AUTO':'USER';
 if(!existing){
  const suggestion=suggestions.find(mapping=>mapping.sourceField===sourceField);
  if(suggestion?.proposedConcept===canonicalConcept&&suggestion.confirmationStatus==='AUTO_CONFIRMED')return 'AUTO';
 }
 return 'USER';
}

const normalize=(value:string)=>value.normalize('NFKC').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ').replace(/\s+/g,' ').trim();
const aliases:Partial<Record<OperationsConcept,string[]>>={
 OPERATIONS_COMPLETED:['completed units','units completed','completed work','work completed','completed jobs','jobs completed','completed tasks','tasks completed','production volume','units produced','production quantity','output units','finished units','good units produced'],
 OPERATIONS_HOURS:['labor hours','labour hours','productive labor hours','productive labour hours','hours worked','worked hours','working hours','work hours','direct labor hours','direct labour hours'],
 OPERATIONS_CYCLE_HOURS:['total cycle hours','cycle time hours','cycle hours','average cycle hours','average cycle time hours','cycle duration hours','hours per cycle','cycle time per unit','total processing hours','total elapsed hours','processing time hours'],
 OPERATIONS_ERRORS:['defective units','defective unit count','defective quantity','defect count','defects','error count','operational errors','rejected units','rejected quantity','nonconforming units','non conforming units','scrapped units'],
 OPERATIONS_INSPECTED:['inspected units','units inspected','quantity inspected','total inspected units','inspection quantity'],
 OPERATIONS_DOWNTIME:['downtime','idle time','machine downtime','equipment downtime','unplanned downtime','planned downtime'],
 OPERATIONS_DOWNTIME_HOURS:['total downtime hours','downtime hours','machine downtime hours','equipment downtime hours','unplanned downtime hours'],
 OPERATIONS_CAPACITY:['production capacity','available capacity','rated capacity','machine capacity','operational capacity'],
 TIME:['operation date','operations date','production date','manufacturing date','work date','shift date','activity date','reporting date','period date','date','period'],
 ORDER:['work order id','work order number','production order id','production order number','job order id','job id','task id'],
 INVOICE:['invoice id','invoice number'],LINE_ITEM:['operation line id','job line id','task line id','work order line id'],
 PRODUCT:['product id','sku','item code','product code'],CATEGORY:['category','operation category','production category','work type','process type','operation type','process','department','work center','production line','machine group','shift','team','work category'],
 CUSTOMER:['customer id','client id'],GEOGRAPHY:['site','facility','plant','location','region','country'],
 STATUS:['operation status','job status','task status','production status','work status'],
 IDENTIFIER:['identifier','record identifier','record id','row id','operation id','process id','process identifier','production id','production run id','machine id','work center id','batch id','batch number','lot id','lot number','employee id','operator id','workstation id','id'],
 REVENUE:['revenue','sales amount','net sales'],COST:['cost','total cost','cogs'],QUANTITY:['quantity','qty','units']
};
const measureConcepts=new Set<OperationsConcept>(['OPERATIONS_COMPLETED','OPERATIONS_HOURS','OPERATIONS_CYCLE_HOURS','OPERATIONS_ERRORS','OPERATIONS_INSPECTED','OPERATIONS_DOWNTIME','OPERATIONS_DOWNTIME_HOURS','OPERATIONS_CAPACITY','REVENUE','COST','QUANTITY']);
const countConcepts=new Set<OperationsConcept>(['OPERATIONS_COMPLETED','OPERATIONS_ERRORS','OPERATIONS_INSPECTED','QUANTITY']);
const present=(value:unknown)=>value!==null&&value!==undefined&&String(value).trim()!=='';
const numeric=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value);
function headerCandidates(name:string):Array<{concept:OperationsConcept;score:number;reason:string}>{
 const key=normalize(name),found:Array<{concept:OperationsConcept;score:number;reason:string}>=[];
 for(const [concept,words] of Object.entries(aliases) as [OperationsConcept,string[]][]){
  const match=words.find(word=>key===word);
  if(match)found.push({concept,score:96,reason:'Exact Operations-specific header match: "'+match+'".'});
  else{
   const contained=words.find(word=>word.length>5&&(' '+key+' ').includes(' '+word+' '));
   if(contained)found.push({concept,score:88,reason:'Header contains the Operations field phrase "'+contained+'"; context requires confirmation.'});
  }
 }
 if(!found.length){
  if(/\b(downtime|idle time)\b/.test(key))found.push({concept:'OPERATIONS_DOWNTIME',score:68,reason:'The header suggests downtime, but does not establish its measurement unit or aggregation basis.'});
  if(/\b(capacity)\b/.test(key))found.push({concept:'OPERATIONS_CAPACITY',score:68,reason:'The header suggests capacity, but does not establish the capacity unit or reporting period.'});
  if(/\b(hours?|hrs?)\b/.test(key))found.push({concept:'OPERATIONS_HOURS',score:70,reason:'The header mentions hours but does not establish labor hours or the relevant time basis.'});
  if(/\b(cycle|duration|elapsed|processing)\b/.test(key))found.push({concept:'OPERATIONS_CYCLE_HOURS',score:68,reason:'The header describes a duration, but does not establish whether it is a total, average or per-unit measure.'});
  if(/\b(output|production|completed|throughput|units)\b/.test(key))found.push({concept:'OPERATIONS_COMPLETED',score:68,reason:'The header suggests output, but does not establish completed work units.'});
  if(/\b(defect|error|reject|scrap|quality)\b/.test(key))found.push({concept:'OPERATIONS_ERRORS',score:68,reason:'The header suggests a quality measure, but does not establish defective-unit counts.'});
  if(/\b(date|time|period|day|week|month)\b/.test(key))found.push({concept:'TIME',score:70,reason:'The header suggests a date or period; its operational event meaning needs confirmation.'});
  if(/\bstatus\b/.test(key))found.push({concept:'STATUS',score:70,reason:'The header suggests a status dimension, but the operational status meaning needs confirmation.'});
 }
 // A unit-qualified downtime header is more specific than the generic downtime concept.
 // Keep the hours candidate without creating a false ambiguity between quantity and duration.
 const hasDowntimeHours=found.some(candidate=>candidate.concept==='OPERATIONS_DOWNTIME_HOURS');
 const resolved=hasDowntimeHours?found.filter(candidate=>candidate.concept!=='OPERATIONS_DOWNTIME'):found;
 return resolved.sort((a,b)=>b.score-a.score);
}

/** Infer row grain only when a complete unique operational key supports it. */
export function inferOperationsStructure(data:DashboardPreparedData):Pick<OperationsInterpretation,'rowGrain'|'populationEvidence'|'periodCoverage'|'repeatedTotals'|'populationRelationships'|'cycleBasis'|'defectSemantics'>{
 const completeUnique=(name:string)=>{const values=data.rows.map(row=>row[name]);return values.length>0&&values.every(value=>present(value))&&new Set(values.map(value=>JSON.stringify(value))).size===values.length;};
 const uniqueColumns=data.columns.filter(column=>completeUnique(column.name));
 const lineItem=uniqueColumns.find(column=>/line.?item|job.?line|task.?line|work.?order.?line/i.test(column.name));
 const order=uniqueColumns.find(column=>/work.?order|production.?order|job.?id|task.?id/i.test(column.name));
 const record=uniqueColumns.find(column=>/record.?id|row.?id|operation.?id|process.?id|production.?run.?id/i.test(column.name));
 const key=lineItem??order??record;
 const rowGrain:OperationsInterpretation['rowGrain']=key
  ?{level:lineItem?'LINE_ITEM':order?'ORDER':'RECORD',keyField:key.name,evidence:'A complete unique '+(lineItem?'line-item':order?'order':'record')+' key was found in the prepared rows.'}
  :{level:'UNKNOWN',keyField:null,evidence:'No complete unique operational line, order or record key establishes row grain; aggregation safeguards are applied independently to each measure.'};
 const names=data.columns.map(column=>column.name);
 const workforceFields=names.filter(name=>/employee|operator|worker|technician|staff|crew|team|shift/i.test(name));
 const workScopeFields=names.filter(name=>/work.?order|production.?order|job.?id|task.?id|work.?center|machine|equipment|facility|plant|production.?line/i.test(name));
 const inspectionFields=names.filter(name=>/inspection|inspector|quality.?check|lot|batch|sample/i.test(name));
 const periodCoverage=data.columns.filter(column=>column.dataType==='DATE'||/date|period|day|week|month/i.test(column.name)).map(column=>{
  const raw=data.rows.map(row=>row[column.name]),dates=raw.filter(present).map(value=>new Date(String(value))).filter(value=>!Number.isNaN(value.getTime())).sort((left,right)=>left.getTime()-right.getTime());
  return {field:column.name,start:dates.length?dates[0].toISOString():null,end:dates.length?dates[dates.length-1].toISOString():null,distinctPeriods:new Set(dates.map(value=>value.toISOString().slice(0,10))).size,complete:raw.length>0&&raw.every(present)&&dates.length===raw.length};
 });
 const repeatedTotals:Array<OperationsInterpretation['repeatedTotals'][number]>=[];
 const groupingFields=data.columns.filter(column=>/work.?order|production.?order|job.?id|task.?id|batch.?id|lot.?id/i.test(column.name));
 const measures=data.columns.filter(column=>column.dataType==='NUMBER'&&headerCandidates(column.name).some(candidate=>measureConcepts.has(candidate.concept)));
 for(const groupField of groupingFields)for(const measure of measures){
  const groups=new Map<string,number[]>();
  for(const row of data.rows){const keyValue=row[groupField.name],value=row[measure.name];if(!present(keyValue)||!numeric(value))continue;const group=String(keyValue),values=groups.get(group)??[];values.push(value);groups.set(group,values);}
  for(const [groupValue,values] of groups)if(values.length>1&&values.every(value=>Object.is(value,values[0]))){
   repeatedTotals.push({measureField:measure.name,groupField:groupField.name,groupValue,value:values[0],rowCount:values.length,evidence:'The same numeric value repeats across multiple rows for this work-order/job key. It may be an aggregate total repeated on detail rows; do not sum it without row-level evidence.'});
   if(repeatedTotals.length>=30)break;
  }
  if(repeatedTotals.length>=30)break;
 }
 const completeUniqueKeys=(pattern:RegExp)=>data.columns
  .filter(column=>pattern.test(column.name)&&completeUnique(column.name))
  .map(column=>column.name);
 // A ratio is population-aligned when its component measures are recorded on the
 // same selected prepared rows. A unique employee/order/inspection ID is useful evidence,
 // but requiring one would incorrectly reject valid row-level operational ledgers.
 const laborKeys=completeUniqueKeys(/employee.?id|operator.?id|worker.?id|technician.?id|staff.?id|laborer.?id|labourer.?id|record.?id|row.?id|line.?item.?id|operation.?id|process.?id/i);
 const workKeys=completeUniqueKeys(/work.?order.?id|production.?order.?id|job.?id|task.?id|work.?order.?line|job.?line|task.?line|line.?item.?id|operation.?id|process.?id|production.?run.?id|record.?id|row.?id/i);
 const inspectionKeys=completeUniqueKeys(/inspection.?id|inspection.?record.?id|quality.?check.?id|sample.?id|lot.?id|batch.?id|record.?id|row.?id/i);
 const populationRelationships:OperationsInterpretation['populationRelationships']={
  labor:{compatible:data.rows.length>0,keyFields:laborKeys,evidence:'Labor hours and completed work are evaluated over the same selected prepared rows. A unique workforce or row identifier is retained as supporting lineage, but is not required when both measures are complete on the same records.'},
  cycle:{compatible:data.rows.length>0,keyFields:workKeys,evidence:'Cycle duration and completed work are evaluated over the same selected prepared rows. A unique job/order identifier is supporting evidence, not a mandatory gate when both measures share the same complete row population.'},
  inspection:{compatible:data.rows.length>0,keyFields:inspectionKeys,evidence:'Defective-unit and inspected-unit measures are evaluated over the same selected prepared rows. A unique inspection identifier is supporting evidence, not a mandatory gate when both measures share the same complete row population.'}
 };
 const cycleField=data.columns.find(column=>headerCandidates(column.name).some(candidate=>candidate.concept==='OPERATIONS_CYCLE_HOURS'))?.name??null;
 const completedField=data.columns.find(column=>headerCandidates(column.name).some(candidate=>candidate.concept==='OPERATIONS_COMPLETED'))?.name??null;
 const cycleName=cycleField?normalize(cycleField):'';
 const completionValues=completedField?data.rows.map(row=>row[completedField]):[];
 const oneCompletionPerRow=completionValues.length>0&&completionValues.every(value=>numeric(value)&&value===1);
 const cycleTotalLabel=/\b(total|aggregate|cumulative)\b/.test(cycleName);
 const cyclePerCompletionLabel=/\b(average|avg|per unit|per job|per item|each job|each unit)\b/.test(cycleName);
 const cycleBasis:OperationsInterpretation['cycleBasis']=!cycleField
  ?{field:null,basis:'UNKNOWN',evidence:'No cycle-duration field was identified.'}
  :cycleTotalLabel
   ?{field:cycleField,basis:'TOTAL',evidence:'The field explicitly identifies a total or cumulative cycle duration; divide its sum by completed work.'}
   :cyclePerCompletionLabel||oneCompletionPerRow
    ?{field:cycleField,basis:'PER_COMPLETION',evidence:cyclePerCompletionLabel?'The field identifies a per-job/per-unit or average duration; calculate a completed-work-weighted average.':'Every selected record represents exactly one completed unit, so the recorded duration is a per-completion observation.'}
    :{field:cycleField,basis:'UNKNOWN',evidence:'The field does not establish whether duration is a total or a per-completion observation, and completed work is not exactly one per row. Average cycle time is withheld rather than applying an unsupported denominator.'};
 const defectField=data.columns.find(column=>headerCandidates(column.name).some(candidate=>candidate.concept==='OPERATIONS_ERRORS'))?.name??null;
 const defectName=defectField?normalize(defectField):'';
 const distinctDefectLabel=/\b(defective units|defective unit count|rejected units|rejected quantity|nonconforming units|non conforming units|scrapped units|defective quantity)\b/.test(defectName);
 const defectSemantics:OperationsInterpretation['defectSemantics']=!defectField
  ?{field:null,basis:'UNKNOWN',evidence:'No defect or error field was identified.'}
  :distinctDefectLabel
   ?{field:defectField,basis:'DISTINCT_DEFECTIVE_UNITS',evidence:'The source field explicitly reports a quantity of defective/rejected/nonconforming units, rather than generic incidents or error events.'}
   :{field:defectField,basis:'INCIDENTS_OR_ERRORS',evidence:'The source field describes defects, errors, rejects or scrap events but does not establish a distinct defective-unit count. It remains available as operational errors; defect rate is withheld.'};
 return {rowGrain,populationEvidence:{workforceFields,workScopeFields,inspectionFields},periodCoverage,repeatedTotals,populationRelationships,cycleBasis,defectSemantics};
}

/** Interpret the prepared Operations dataset independently; never changes source or prepared rows. */
export function interpretOperations(data:DashboardPreparedData,overrides:Record<string,OperationsConcept>={},overrideSources:Record<string,'AUTO'|'USER'>={}):OperationsInterpretation{
 const fields:OperationsFieldInterpretation[]=data.columns.map(column=>{
  const values=data.rows.map(row=>row[column.name]),nonblank=values.filter(present),complete=values.length>0&&nonblank.length===values.length;
  const distinctCount=new Set(nonblank.map(value=>JSON.stringify(value))).size,unique=complete&&distinctCount===values.length;
  const rawCandidates=headerCandidates(column.name);
  const candidates:OperationsCandidate[]=rawCandidates.map(candidate=>{
   let score=candidate.score,evidence=candidate.reason;
   if(['REVENUE','COST','QUANTITY'].includes(candidate.concept)){score=Math.min(score,84);evidence+=' This general field meaning is not specific enough to auto-confirm for Operations.';}
   if(candidate.concept==='GEOGRAPHY'&&normalize(column.name)==='location'){score=Math.min(score,84);evidence+=' Location does not establish whether the value is a plant, machine, region or reporting site.';}
   if(candidate.concept==='OPERATIONS_DOWNTIME'){score=Math.min(score,84);evidence+=' The header identifies downtime but not its measurement unit or aggregation basis.';}
   if(candidate.concept==='OPERATIONS_DOWNTIME_HOURS'&&normalize(column.name)!=='total downtime hours'){score=Math.min(score,84);evidence+=' The header does not establish a total downtime aggregation basis.';}
   if(candidate.concept==='OPERATIONS_CAPACITY'){score=Math.min(score,84);evidence+=' Capacity requires confirmation of its unit and reporting period.';}
   // Cycle-duration field identity is independent of its total/per-completion basis.
   // The basis is inferred and gated at calculation time rather than asked of the customer.
   if(candidate.concept==='OPERATIONS_COMPLETED'&&['production volume','production quantity'].includes(normalize(column.name))){score=Math.min(score,84);evidence+=' Production volume does not alone establish completed work; confirm the completion basis.';}
   if(candidate.concept==='OPERATIONS_HOURS'&&['working hours','work hours'].includes(normalize(column.name))){score=Math.min(score,84);evidence+=' The header does not establish that these are labor hours rather than machine or scheduled hours.';}
   if(measureConcepts.has(candidate.concept)){
    if(column.dataType!=='NUMBER'){score=Math.min(score,55);evidence+=' Prepared column type is '+column.dataType+', not NUMBER.';}
    else if(!complete){score=Math.min(score,84);evidence+=' The measure contains missing values.';}
    else if(!values.every(numeric)){score=Math.min(score,40);evidence+=' Some values are not finite numbers.';}
    else if(values.some(value=>(value as number)<0)){score=Math.min(score,84);evidence+=' Negative values occur and require domain review.';}
    else if(countConcepts.has(candidate.concept)&&values.some(value=>!Number.isSafeInteger(value as number))){score=Math.min(score,84);evidence+=' Fractional values occur although this measure normally represents a count.';}
   }
   if(candidate.concept==='TIME'){
    const dateLike=column.dataType==='DATE'&&complete&&values.every(value=>typeof value==='string'&&!Number.isNaN(Date.parse(value)));
    if(!dateLike){score=Math.min(score,78);evidence+=' Prepared values do not establish a complete DATE column.';}
   }
   if(candidate.concept==='IDENTIFIER'&&!unique){score=Math.min(score,82);evidence+=' Values are not a complete unique key in this prepared version.';}
   if(['ORDER','INVOICE','LINE_ITEM','PRODUCT','CUSTOMER','CATEGORY','GEOGRAPHY','STATUS'].includes(candidate.concept)&&!complete){score=Math.min(score,84);evidence+=' The dimension contains missing values.';}
   // A single, specific operational measure phrase can be auto-mapped when the prepared
   // values independently validate its numeric/count shape. Semantic basis checks (cycle
   // duration and distinct defective units) remain separate metric-level safeguards.
   if(score===88&&['OPERATIONS_COMPLETED','OPERATIONS_HOURS','OPERATIONS_CYCLE_HOURS','OPERATIONS_ERRORS','OPERATIONS_INSPECTED'].includes(candidate.concept)&&column.dataType==='NUMBER'&&complete&&values.every(numeric)&&values.every(value=>(value as number)>=0)&&(!countConcepts.has(candidate.concept)||values.every(value=>Number.isSafeInteger(value as number)))){
    score=92;evidence+=' The specific Operations measure phrase is supported by complete, nonnegative prepared numeric values and can be mapped automatically; its metric-specific semantic checks remain in force.';
   }
   return {concept:candidate.concept,confidence:Math.max(0,Math.min(1,score/100)),evidence};
  });
  const allowedConcepts=new Set<string>([...OPERATIONS_BASE_FIELD_CONCEPTS,...OPERATIONS_FIELD_CONCEPTS]);
  const override=Object.hasOwn(overrides,column.name)&&allowedConcepts.has(String(overrides[column.name]))?overrides[column.name]:undefined;
  if(override){
   const confirmationSource=overrideSources[column.name]??'USER';
   const evidence=confirmationSource==='AUTO'?'Previously auto-confirmed Operations field interpretation.':'Explicit Operations field correction supplied by the user.';
   const selected:OperationsCandidate={concept:override,confidence:1,evidence};
   return {name:column.name,concept:override,dataType:column.dataType,confidence:1,evidence,confirmationStatus:confirmationSource==='AUTO'?'AUTO_CONFIRMED' as const:'USER_CONFIRMED' as const,complete,distinctCount,unique,candidates:[selected,...candidates.filter(item=>item.concept!==override)],alternatives:candidates.filter(item=>item.concept!==override),ambiguous:false};
  }
  const best=candidates[0],second=candidates[1];
  const concept=best&&best.confidence>=0.68?best.concept:'UNKNOWN';
  const ambiguous=Boolean(best&&(second&&best.confidence-second.confidence<0.08));
  return {name:column.name,concept:ambiguous?'UNKNOWN':concept,dataType:column.dataType,confidence:best?.confidence??0,evidence:best?.evidence??'No Operations-specific header or value evidence supports a field meaning.',complete,distinctCount,unique,candidates,alternatives:candidates.slice(1),ambiguous,confirmationStatus:'NEEDS_CONFIRMATION' as const};
 });
 const conceptGroups=new Map<OperationsConcept,OperationsFieldInterpretation[]>();
 for(const field of fields)if(field.concept!=='UNKNOWN')conceptGroups.set(field.concept,[...(conceptGroups.get(field.concept)??[]),field]);
 const ambiguousFields=new Set(fields.filter(field=>field.ambiguous).map(field=>field.name));
 for(const group of conceptGroups.values())if(group.length>1){
  const userConfirmed=group.filter(field=>field.confirmationStatus==='USER_CONFIRMED');
  if(userConfirmed.length===1){for(const field of group)if(field!==userConfirmed[0])ambiguousFields.add(field.name);}
  else for(const field of group)ambiguousFields.add(field.name);
 }
 const resolvedFields=fields.map(field=>{
  if(ambiguousFields.has(field.name))return {...field,concept:'UNKNOWN' as const,ambiguous:true,confirmationStatus:'NEEDS_CONFIRMATION' as const,evidence:field.evidence+' Multiple columns compete for this Operations meaning; select the correct field explicitly.'};
  const confirmationStatus=field.confirmationStatus==='USER_CONFIRMED'?'USER_CONFIRMED':field.concept!=='UNKNOWN'&&field.confidence>=OPERATIONS_AUTO_CONFIRM_THRESHOLD?'AUTO_CONFIRMED':'NEEDS_CONFIRMATION';
  return {...field,confirmationStatus};
 });
 const resolvedConceptCounts=new Map<OperationsConcept,number>();
 for(const field of resolvedFields)if(field.concept!=='UNKNOWN')resolvedConceptCounts.set(field.concept,(resolvedConceptCounts.get(field.concept)??0)+1);
 const confirmedMappings:OperationsInterpretation['confirmedMappings']=[];
 for(const field of resolvedFields){
  if(field.concept==='UNKNOWN'||field.ambiguous||field.confirmationStatus==='NEEDS_CONFIRMATION')continue;
  if((resolvedConceptCounts.get(field.concept)??0)!==1)continue;
  confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
 }
 const warnings:string[]=[];
 if(ambiguousFields.size)warnings.push('Some Operations fields have competing or ambiguous interpretations and require explicit confirmation.');
 if(!resolvedFields.some(field=>field.concept==='OPERATIONS_COMPLETED'))warnings.push('No unambiguous completed-work field was identified.');
 if(!resolvedFields.some(field=>field.concept==='OPERATIONS_HOURS'))warnings.push('No unambiguous labor-hours field was identified; productivity remains unavailable until a valid field is confirmed.');
 const persistedFields=new Set(Object.keys(overrides));
 const autoConfirmedMappings=confirmedMappings.filter(mapping=>resolvedFields.find(field=>field.name===mapping.sourceField)?.confirmationStatus==='AUTO_CONFIRMED'&&!persistedFields.has(mapping.sourceField));
 return {version:1,fields:resolvedFields,autoConfirmedMappings,confirmedMappings,ambiguousFields:[...ambiguousFields],warnings,...inferOperationsStructure(data)};
}
