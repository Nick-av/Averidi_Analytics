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
type OperationsCycleCandidate=NonNullable<OperationsInterpretation['cycleBasis']['alternatives']>[number];
type OperationsDefectCandidate=NonNullable<OperationsInterpretation['defectSemantics']['alternatives']>[number];

export type OperationsInterpretation={
 version:1;fields:OperationsFieldInterpretation[];
 autoConfirmedMappings:{sourceField:string;canonicalConcept:OperationsConcept;confidence:number;evidence:string}[];
 confirmedMappings:{sourceField:string;canonicalConcept:OperationsConcept;confidence:number;evidence:string}[];
 ambiguousFields:string[];warnings:string[];
 rowGrain:{level:'LINE_ITEM'|'ORDER'|'RECORD'|'UNKNOWN';keyField:string|null;evidence:string};
 populationEvidence:{workforceFields:string[];workScopeFields:string[];inspectionFields:string[]};
 periodCoverage:{field:string;start:string|null;end:string|null;distinctPeriods:number;complete:boolean}[];
 repeatedTotals:{measureField:string;groupField:string;groupValue:string;value:number;rowCount:number;evidence:string}[];
 populationRelationships:{labor:{compatible:boolean;sameRecord:boolean;periodAligned:boolean;keyFields:string[];evidence:string};cycle:{compatible:boolean;sameRecord:boolean;periodAligned:boolean;keyFields:string[];evidence:string};inspection:{compatible:boolean;sameRecord:boolean;periodAligned:boolean;keyFields:string[];evidence:string}};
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
export function inferOperationsStructure(data:DashboardPreparedData,resolvedMappings:readonly {sourceField:string;canonicalConcept:string}[]=[]):Pick<OperationsInterpretation,'rowGrain'|'populationEvidence'|'periodCoverage'|'repeatedTotals'|'populationRelationships'|'cycleBasis'|'defectSemantics'>{
 const mappedFields=(concept:string)=>resolvedMappings.filter(mapping=>mapping.canonicalConcept===concept&&data.columns.some(column=>column.name===mapping.sourceField)).map(mapping=>mapping.sourceField);
 const mappedField=(concept:string)=>mappedFields(concept)[0]??null;
 const mappedConceptByField=new Map(resolvedMappings.map(mapping=>[mapping.sourceField,mapping.canonicalConcept]));
 const conceptFields=(concept:string)=>mappedFields(concept).length?mappedFields(concept):data.columns.filter(column=>!mappedConceptByField.has(column.name)&&headerCandidates(column.name).some(candidate=>candidate.concept===concept)).map(column=>column.name);
 const completeUnique=(name:string)=>{const values=data.rows.map(row=>row[name]);return values.length>0&&values.every(value=>present(value))&&new Set(values.map(value=>JSON.stringify(value))).size===values.length;};
 const uniqueColumns=data.columns.filter(column=>completeUnique(column.name));
 const lineItem=uniqueColumns.find(column=>column.name===mappedField('LINE_ITEM')||/line.?item|job.?line|task.?line|work.?order.?line/i.test(column.name));
 const order=uniqueColumns.find(column=>column.name===mappedField('ORDER')||/work.?order|production.?order|job.?id|task.?id/i.test(column.name));
 const record=uniqueColumns.find(column=>column.name===mappedField('IDENTIFIER')||/record.?id|row.?id|operation.?id|process.?id|production.?run.?id/i.test(column.name));
 const mappedIdentityFields=['ORDER','LINE_ITEM','IDENTIFIER','INVOICE','PRODUCT','CUSTOMER'].flatMap(mappedFields);
 const identifierColumns=data.columns.filter(column=>(mappedIdentityFields.includes(column.name)||(!mappedConceptByField.has(column.name)&&/work.?order|production.?order|job|task|line.?item|batch|lot|employee|operator|worker|technician|shift|machine|equipment|work.?center|operation|process|inspection|sample|serial|unit|record|row.?id/i.test(column.name)))&&data.rows.length>0&&data.rows.every(row=>present(row[column.name])));
 const compositeKeys:string[]=[];
 for(let i=0;i<identifierColumns.length;i++)for(let j=i+1;j<identifierColumns.length;j++){
  const pair=[identifierColumns[i].name,identifierColumns[j].name],values=data.rows.map(row=>JSON.stringify(pair.map(field=>row[field])));
  if(values.every(value=>value!=='null')&&new Set(values).size===values.length)compositeKeys.push(pair.join(' + '));
 }
 const preferredComposite=compositeKeys.find(key=>/line.?item|job.?line|task.?line|work.?order.?line/i.test(key)&&/work.?order|production.?order|job|task/i.test(key))??compositeKeys.find(key=>/work.?order|production.?order|job|task/i.test(key))??compositeKeys[0]??null;
 const key=lineItem??order??record;
 const rowGrain:OperationsInterpretation['rowGrain']=key
  ?{level:lineItem?'LINE_ITEM':order?'ORDER':'RECORD',keyField:key.name,evidence:'A complete unique '+(lineItem?'line-item':order?'order':'record')+' key was found in the prepared rows.'}
  :preferredComposite
   ?{level:/line.?item|job.?line|task.?line/i.test(preferredComposite)?'LINE_ITEM':/work.?order|production.?order|job|task/i.test(preferredComposite)?'ORDER':'RECORD',keyField:preferredComposite,evidence:'A complete unique composite operational key was inferred from '+preferredComposite+'.'}
   :{level:'UNKNOWN',keyField:null,evidence:'No complete unique operational line, order or record key establishes row grain; aggregation safeguards are applied independently to each measure.'};
 const names=data.columns.map(column=>column.name);
 const workforceFields=[...new Set([...names.filter(name=>/employee|operator|worker|technician|staff|crew|team|shift/i.test(name)),...['CUSTOMER','IDENTIFIER'].flatMap(mappedFields)])];
 const workScopeFields=[...new Set([...names.filter(name=>/work.?order|production.?order|job|task|work.?center|machine|equipment|facility|plant|production.?line|operation|process/i.test(name)),...['ORDER','LINE_ITEM','PRODUCT'].flatMap(mappedFields)])];
 const inspectionFields=[...new Set([...names.filter(name=>/inspection|inspector|quality.?check|lot|batch|sample|serial|unit.?id/i.test(name)),...['IDENTIFIER','LINE_ITEM'].flatMap(mappedFields)])];
 const dayKey=(value:unknown):string|null=>{if(value instanceof Date&&!Number.isNaN(value.getTime()))return value.toISOString().slice(0,10);if(typeof value!=='string'&&typeof value!=='number')return null;const parsed=new Date(value);return Number.isNaN(parsed.getTime())?null:parsed.toISOString().slice(0,10);};
 const periodCoverage=data.columns.filter(column=>column.dataType==='DATE'||column.name===mappedField('TIME')||/date|period|day|week|month/i.test(column.name)).map(column=>{const raw=data.rows.map(row=>row[column.name]),dates=raw.map(dayKey),valid=dates.filter((value):value is string=>Boolean(value)).sort();return {field:column.name,start:valid[0]??null,end:valid[valid.length-1]??null,distinctPeriods:new Set(valid).size,complete:raw.length>0&&dates.length===raw.length&&valid.length===raw.length};});
 const groupingFields=data.columns.filter(column=>(mappedIdentityFields.includes(column.name)||(!mappedConceptByField.has(column.name)&&/work.?order|production.?order|job|task|line.?item|batch|lot|employee|operator|worker|technician|shift|machine|equipment|work.?center|operation|process|inspection|sample|serial|unit|record|row.?id/i.test(column.name)))&&data.rows.length>0&&data.rows.every(row=>present(row[column.name])));
 const mappedMeasureFields=[...new Set([...OPERATIONS_FIELD_CONCEPTS,...['QUANTITY','COST','REVENUE']].flatMap(conceptFields))];
 const measures=data.columns.filter(column=>column.dataType==='NUMBER'&&(mappedMeasureFields.includes(column.name)||(!mappedConceptByField.has(column.name)&&headerCandidates(column.name).some(candidate=>measureConcepts.has(candidate.concept)))));
 const repeatedTotals:Array<OperationsInterpretation['repeatedTotals'][number]>=[];
 for(const groupField of groupingFields)for(const measure of measures){const groups=new Map<string,number[]>();for(const row of data.rows){const keyValue=row[groupField.name],value=row[measure.name];if(!present(keyValue)||!numeric(value))continue;const group=String(keyValue),values=groups.get(group)??[];values.push(value);groups.set(group,values);}for(const [groupValue,values] of groups)if(values.length>1&&values.every(value=>Object.is(value,values[0])))repeatedTotals.push({measureField:measure.name,groupField:groupField.name,groupValue,value:values[0],rowCount:values.length,evidence:'The same numeric value repeats across distinct operational records grouped by '+groupField.name+'. It may be a repeated aggregate; do not add it without detail-level evidence.'});}
 const uniqueOperationalKeys=[...groupingFields.filter(column=>completeUnique(column.name)).map(column=>column.name),...compositeKeys],rowKey=rowGrain.keyField&&uniqueOperationalKeys.includes(rowGrain.keyField)?rowGrain.keyField:null;
 const relationshipKeys=(patterns:RegExp[])=>uniqueOperationalKeys.filter(name=>patterns.some(pattern=>pattern.test(name)));
 const dateFieldsFor=(pattern:RegExp)=>names.filter(name=>pattern.test(name)&&/date|period|day|week|month/i.test(name));
 const mappedOperationalDate=mappedField('TIME');
 const genericDate=mappedOperationalDate?(periodCoverage.find(item=>item.field===mappedOperationalDate&&item.complete)?.field??null):(periodCoverage.find(item=>item.complete&&!/labor|labour|employee|worker|operator|shift|inspection|quality|sample|cycle|process|production|completion|work.?order|job|task/i.test(item.field))?.field??null);
 // Reporting-period compatibility is based on complete period coverage (start/end),
 // not equality of each component's event date on every row. Different work and
 // inspection events can occur on different days while still covering one period.
 const datesAligned=(componentFields:(string|null)[])=>{const fields=[...new Set(componentFields.filter((value):value is string=>Boolean(value)))];if(!fields.length)return {aligned:false,fields};const coverage=fields.map(field=>periodCoverage.find(item=>item.field===field));if(coverage.some(item=>!item?.complete||!item.start||!item.end))return {aligned:false,fields};const periods=new Set(coverage.map(item=>JSON.stringify([item!.start,item!.end])));return {aligned:periods.size===1,fields};};
 const laborDateFields=dateFieldsFor(/labor|labour|employee|worker|operator|shift/i);
 const completedWorkDateFields=dateFieldsFor(/completion|production|work|operation|job|task/i);
 const laborPeriodFields=[...new Set([...laborDateFields,...completedWorkDateFields,...(laborDateFields.length>0&&completedWorkDateFields.length>0?[]:genericDate?[genericDate]:[])])];
 const laborPeriodHasBothSides=laborDateFields.length>0&&completedWorkDateFields.length>0||Boolean(genericDate);
 const laborPeriodCoverage=datesAligned(laborPeriodFields);
 const laborPeriod={...laborPeriodCoverage,aligned:laborPeriodHasBothSides&&laborPeriodCoverage.aligned};
 const componentDates={labor:laborPeriod,cycle:datesAligned([...dateFieldsFor(/cycle|process|operation|job|task/i),...(dateFieldsFor(/completion|production|work/i).length?dateFieldsFor(/completion|production|work/i):[genericDate])]),inspection:datesAligned([...dateFieldsFor(/inspection|quality|sample|check/i),...(dateFieldsFor(/production|work|operation|job|task/i).length?dateFieldsFor(/production|work|operation|job|task/i):[genericDate])])};
 const completeMeasure=(concept:OperationsConcept)=>conceptFields(concept).some(field=>data.rows.length>0&&data.rows.every(row=>numeric(row[field])&&row[field]>=0));
 const laborKeys=relationshipKeys([/work.?order|production.?order|job|task|employee|operator|worker|technician|shift|record|row.?id|operation|process/i]);
 const cycleKeys=relationshipKeys([/work.?order|production.?order|job|task|operation|process|production.?run|record|row.?id/i]);
 const inspectionKeys=relationshipKeys([/inspection|quality.?check|sample|lot|batch|serial|unit.?id|record|row.?id/i]);
 const hasPhysicalUnitIdentity=data.columns.some(column=>/(unit|serial|asset|piece|component)\s*(id|identifier|number|no|serial)|(id|identifier|number|no|serial)\s*(of\s*)?(unit|serial|asset|piece|component)/i.test(normalize(column.name))&&data.rows.length>0&&data.rows.every(row=>present(row[column.name])));
 const relationship=(name:'labor'|'cycle'|'inspection',keys:string[],measuresPresent:boolean)=>{const dateEvidence=componentDates[name],relevant=name==='labor'?conceptFields('OPERATIONS_COMPLETED').concat(conceptFields('OPERATIONS_HOURS')):name==='cycle'?conceptFields('OPERATIONS_COMPLETED').concat(conceptFields('OPERATIONS_CYCLE_HOURS')):conceptFields('OPERATIONS_ERRORS').concat(conceptFields('OPERATIONS_INSPECTED')),sameRecord=measuresPresent&&(keys.length>0||Boolean(rowKey)||name==='inspection'&&hasPhysicalUnitIdentity)&&data.rows.length>0&&data.rows.every(row=>relevant.length>=2&&relevant.every(field=>numeric(row[field]))),supportedRelationship=keys.length>0||Boolean(rowKey)||name==='inspection'&&hasPhysicalUnitIdentity,compatible=measuresPresent&&supportedRelationship&&dateEvidence.aligned,keyEvidence=keys.length?keys.join(', '):rowKey??(sameRecord?'the same prepared records with both required measures populated on every row':'none'),periodEvidence=dateEvidence.fields.length?dateEvidence.aligned?'component date fields are complete and agree for every selected record':'component date fields differ or are incomplete':name==='labor'?'no shared or component reporting-date evidence establishes that labor and completed work cover the same period':'no separate component date fields were supplied; no date conflict is inferred';return {compatible,sameRecord,periodAligned:dateEvidence.aligned,keyFields:keys,evidence:compatible?'Compatible '+name+' populations are supported by complete measures on the same prepared records'+(keys.length||rowKey?' and operational key '+keyEvidence:' with row-level co-population evidence')+', and '+periodEvidence+'.':'The '+name+' ratio is withheld: complete measures on the same prepared records and compatible reporting dates are required. Evidence: relationship '+keyEvidence+'; '+periodEvidence+'.'};};
 const populationRelationships:OperationsInterpretation['populationRelationships']={labor:relationship('labor',laborKeys,completeMeasure('OPERATIONS_COMPLETED')&&completeMeasure('OPERATIONS_HOURS')),cycle:relationship('cycle',cycleKeys,completeMeasure('OPERATIONS_COMPLETED')&&completeMeasure('OPERATIONS_CYCLE_HOURS')),inspection:relationship('inspection',inspectionKeys,completeMeasure('OPERATIONS_ERRORS')&&completeMeasure('OPERATIONS_INSPECTED'))};
 const cycleCandidates:OperationsCycleCandidate[]=conceptFields('OPERATIONS_CYCLE_HOURS').map(field=>{const column=data.columns.find(item=>item.name===field)!;const key=normalize(column.name),completionFields=conceptFields('OPERATIONS_COMPLETED'),onePerRow=completionFields.some(completedField=>{const values=data.rows.map(row=>row[completedField]);return values.length>0&&values.every(value=>numeric(value)&&value===1);}),basis:OperationsInterpretation['cycleBasis']['basis']=/\b(total|aggregate|cumulative)\b/.test(key)?'TOTAL':/\b(per unit|per item|each unit)\b/.test(key)||onePerRow&&Boolean(rowKey)?'PER_COMPLETION':'UNKNOWN';return {field:column.name,basis,evidence:basis==='TOTAL'?'The selected field identifies a total or cumulative cycle duration; divide by compatible completed work.':basis==='PER_COMPLETION'?'The selected field identifies a per-unit duration, or every supported completed-work candidate records exactly one completed unit per uniquely identified row.':'The selected field does not establish a total or per-unit cycle duration; labels such as average alone do not establish the numerator basis, so average cycle time is withheld.'};});
 const selectedCycleField=mappedField('OPERATIONS_CYCLE_HOURS');
 const cycleBasis=cycleCandidates.length===0?{field:null,basis:'UNKNOWN' as const,evidence:'No cycle-duration field was identified.'}:selectedCycleField?cycleCandidates.find(candidate=>candidate.field===selectedCycleField)??{field:null,basis:'UNKNOWN' as const,evidence:'The selected cycle-duration field has no matching basis evidence.'}:cycleCandidates.length===1?cycleCandidates[0]:{field:null,basis:'UNKNOWN' as const,evidence:'Multiple cycle-duration fields remain candidates; each is retained in alternatives and the calculator uses only the selected field-specific evidence.'};
 const isPhysicalUnitIdentity=(name:string)=>/(unit|serial|asset|piece|component)\s*(id|identifier|number|no|serial)|(id|identifier|number|no|serial)\s*(of\s*)?(unit|serial|asset|piece|component)/i.test(normalize(name));
 const unitIdentityCandidates=data.columns.filter(column=>isPhysicalUnitIdentity(column.name)&&data.rows.length>0&&data.rows.every(row=>present(row[column.name])));
 const unitIdentityRank=(name:string)=>/serial/i.test(name)?4:/unit/i.test(name)?3:/piece|component/i.test(name)?2:/asset/i.test(name)?1:0;
 const rankedUnitIdentityCandidates=[...unitIdentityCandidates].sort((left,right)=>unitIdentityRank(right.name)-unitIdentityRank(left.name));
 const bestUnitIdentityRank=rankedUnitIdentityCandidates.length?unitIdentityRank(rankedUnitIdentityCandidates[0].name):-1;
 const bestUnitIdentityCandidates=rankedUnitIdentityCandidates.filter(column=>unitIdentityRank(column.name)===bestUnitIdentityRank);
 const equivalentUnitIdentityCandidates=bestUnitIdentityCandidates.every(column=>data.rows.every(row=>String(row[column.name])===String(row[bestUnitIdentityCandidates[0].name])));
 const unitIdentity=bestUnitIdentityCandidates.length===1||equivalentUnitIdentityCandidates?bestUnitIdentityCandidates[0]?.name??null:null;
 const defectCandidates:OperationsDefectCandidate[]=conceptFields('OPERATIONS_ERRORS').map(field=>{const column=data.columns.find(item=>item.name===field)!;const inspectedFields=conceptFields('OPERATIONS_INSPECTED'),inspectedBinary=inspectedFields.some(inspectedField=>data.rows.length>0&&data.rows.every(row=>numeric(row[inspectedField])&&(row[inspectedField]===0||row[inspectedField]===1))),binary=data.rows.length>0&&data.rows.every(row=>numeric(row[column.name])&&(row[column.name]===0||row[column.name]===1)),inspectedField=inspectedFields.find(candidate=>data.rows.every(item=>numeric(item[candidate])&&(item[candidate]===0||item[candidate]===1)))??null,unitGroups=new Map<string,{defect:boolean;inspected:boolean}>();if(unitIdentity&&binary&&inspectedBinary&&inspectedField)for(const row of data.rows){const key=String(row[unitIdentity]),current=unitGroups.get(key)??{defect:false,inspected:false};current.defect=current.defect||row[column.name]===1;current.inspected=current.inspected||row[inspectedField]===1;unitGroups.set(key,current);}const consistentUnits=[...unitGroups.values()].every(unit=>!unit.defect||unit.inspected),basis:OperationsInterpretation['defectSemantics']['basis']=unitIdentity&&binary&&inspectedBinary&&consistentUnits?'DISTINCT_DEFECTIVE_UNITS':'INCIDENTS_OR_ERRORS';return {field:column.name,basis,unitIdentityField:basis==='DISTINCT_DEFECTIVE_UNITS'?unitIdentity:null,evidence:basis==='DISTINCT_DEFECTIVE_UNITS'?'A physical unit/serial identity is complete. Repeated inspection rows are consolidated by unit; binary defect and inspected indicators are combined at unit level so each inspected unit is counted once.':'The source does not establish a complete physical unit/serial identity with compatible binary defect and inspected indicators; generic order, product and line identifiers are not treated as physical units.'};});
 const selectedDefectField=mappedField('OPERATIONS_ERRORS');
 const defectSemantics=defectCandidates.length===0?{field:null,basis:'UNKNOWN' as const,unitIdentityField:null,evidence:'No defect or error field was identified.'}:selectedDefectField?defectCandidates.find(candidate=>candidate.field===selectedDefectField)??{field:null,basis:'UNKNOWN' as const,unitIdentityField:null,evidence:'The selected defect field has no matching unit-level evidence.'}:defectCandidates.length===1?defectCandidates[0]:{field:null,basis:'UNKNOWN' as const,unitIdentityField:null,evidence:'Multiple defect/error fields remain candidates; each is retained in alternatives and the calculator uses only selected field-specific evidence.'};
 return {rowGrain,populationEvidence:{workforceFields,workScopeFields,inspectionFields},periodCoverage,repeatedTotals,populationRelationships,cycleBasis:{...cycleBasis,alternatives:cycleCandidates},defectSemantics:{...defectSemantics,alternatives:defectCandidates}};}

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
  const confirmationStatus:OperationsFieldInterpretation['confirmationStatus']=field.confirmationStatus==='USER_CONFIRMED'?'USER_CONFIRMED':field.concept!=='UNKNOWN'&&field.confidence>=OPERATIONS_AUTO_CONFIRM_THRESHOLD?'AUTO_CONFIRMED':'NEEDS_CONFIRMATION';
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
 return {version:1,fields:resolvedFields,autoConfirmedMappings,confirmedMappings,ambiguousFields:[...ambiguousFields],warnings,...inferOperationsStructure(data,resolvedFields.filter(field=>field.concept!=='UNKNOWN'&&!field.ambiguous).map(field=>({sourceField:field.name,canonicalConcept:field.concept})))};
}
