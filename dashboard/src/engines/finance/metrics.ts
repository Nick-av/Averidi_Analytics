import type {DashboardPreparedData,DashboardRow} from '../ingestion/ingest';
import type {AnalysisQuery} from '../analysis/query-contracts';
import type {FinanceCalculationContract} from './contracts';
import {financeAnalysisConfirmationSchema} from './contracts';
import type {MetricOutcome,MetricMapping,MetricDefinition} from '../metrics/metric-engine';
import type {FinanceMetricRules} from './contracts';
import {FINANCE_METRIC_DEFINITIONS} from './metric-definitions';
import {dashboardBusinessDay} from '../metrics/business-period';
import {analysisComparisonPeriods,effectiveAnalysisFilters} from '../analysis/query-contracts';
import {interpretFinance,type FinanceFieldRole} from './interpret';
import {canonicalUnit} from '../metrics/units';

export type FinanceMetricOutcome=MetricOutcome&{evidence:string[];warnings:string[];currencyLabel?:string};
const amount=(row:DashboardRow,field:string)=>typeof row[field]==='number'&&Number.isFinite(row[field])?row[field] as number:null;
const present=(value:unknown)=>value!==null&&value!==undefined&&String(value).trim()!=='';
const isDocumentTotalField=(field:string)=>/(^|\b)(total|subtotal|grand total|amount due|balance due|invoice total|order total|document total)(\b|$)/i.test(field.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_./-]+/g,' '));
const sourceCalendarDay=(value:unknown):string|null=>{if(value instanceof Date&&!Number.isNaN(value.getTime()))return value.toISOString().slice(0,10);if(typeof value!=='string')return null;const raw=value.trim();if(!/^\d{4}[-/]\d{2}[-/]\d{2}(?:[T ][0-9:.+\-Z]+)?$/i.test(raw))return null;const day=raw.replace(/\//g,'-').slice(0,10),parsed=Date.parse(day+'T00:00:00Z');return Number.isFinite(parsed)&&new Date(parsed).toISOString().slice(0,10)===day?day:null;};
const monetaryConcepts=['RECORDED_REVENUE','REVENUE','GROSS','GROSS_REVENUE','NET_REVENUE','TOTAL_COST','COST','COGS','OPERATING_EXPENSE','OTHER_COST','REFUND','DISCOUNT','RETURN_AMOUNT','RETURN_QUANTITY','QUANTITY','TAX','SHIPPING'];
const uniqueField=(mappings:MetricMapping[],names:Set<string>,concepts:string[])=>{
 const found=mappings.filter(mapping=>concepts.includes(mapping.canonicalConcept)&&mapping.role!=='IGNORE'&&names.has(mapping.sourceField));
 return found.length===1?found[0].sourceField:null;
};
function sumField(rows:DashboardRow[],field:string|null):number|null{
 if(!field||!rows.length)return null;let total=0;
 for(const row of rows){const value=amount(row,field);if(value===null)return null;total+=value;}
 return Number.isFinite(total)?total:null;
}
function financeDefinition(key:string):MetricDefinition{return FINANCE_METRIC_DEFINITIONS.find(item=>item.key===key)!;}
function ambiguousCurrencyLabel(value:string|null|undefined):boolean{const label=String(value??'').trim().toLowerCase();return label===String.fromCharCode(36)||new Set(['¥','￥','£','kr','fr','r','₨','dollar','dollars','peso','pesos','pound','pounds','franc','francs']).has(label);}
export function calculateFinanceMetrics(prepared:DashboardPreparedData,versionId:string,confirmationInput:unknown,qualityStatus:'PASS'|'FAIL'='PASS',query:AnalysisQuery={filters:[],compare:false}):FinanceMetricOutcome[]{
 const raw=confirmationInput&&typeof confirmationInput==='object'?confirmationInput as {confirmedMappings?:unknown;metricRules?:unknown}: {};
 const confirmation=financeAnalysisConfirmationSchema.parse({confirmedMappings:raw.confirmedMappings??[],metricRules:raw.metricRules??{versionId}});
 const rules=confirmation.metricRules as FinanceMetricRules;
 const suppliedMappings:MetricMapping[]=confirmation.confirmedMappings.map(mapping=>({sourceField:mapping.sourceField,canonicalConcept:mapping.canonicalConcept,status:'CONFIRMED',role:mapping.role??(mapping.canonicalConcept==='IGNORE'?'IGNORE':'MEASURE')}));
 const names=new Set(prepared.columns.map(column=>column.name));
 const suppliedOverrides:Record<string,FinanceFieldRole>={},suppliedOverrideSources:Record<string,'AUTO'|'USER'>={};
 for(const mapping of suppliedMappings){suppliedOverrides[mapping.sourceField]=mapping.canonicalConcept as FinanceFieldRole;suppliedOverrideSources[mapping.sourceField]='USER';}
 const initialInterpretation=interpretFinance(prepared,suppliedOverrides,suppliedOverrideSources);
 const initialCancellation=initialInterpretation.cancellation;
 const initialCancellationFields=initialCancellation.statusFields?.length?initialCancellation.statusFields:initialCancellation.statusField?[initialCancellation.statusField]:[];
 const activePreparedRows=prepared.rows.filter(row=>!initialCancellationFields.some(source=>initialCancellation.excludedStatuses.includes(String(row[source]??'').trim().toLowerCase())));
 const activeInterpretation=activePreparedRows.length>0&&activePreparedRows.length!==prepared.rows.length?interpretFinance({...prepared,rows:activePreparedRows},suppliedOverrides,suppliedOverrideSources):initialInterpretation;
 const interpreted={...activeInterpretation,cancellation:initialCancellation};
 const mappingBySource=new Map<string,MetricMapping>();
 for(const mapping of interpreted.confirmedMappings)mappingBySource.set(mapping.sourceField,{sourceField:mapping.sourceField,canonicalConcept:mapping.canonicalConcept,status:'CONFIRMED',role:mapping.canonicalConcept==='IGNORE'?'IGNORE':'MEASURE'});
 for(const mapping of suppliedMappings)if(mappingBySource.has(mapping.sourceField))mappingBySource.set(mapping.sourceField,mapping);
 const mappings=[...mappingBySource.values()];
 const field=(...concepts:string[])=>{for(const concept of concepts){const found=uniqueField(mappings,names,[concept]);if(found)return found;}return null;};
 const measureField=(...concepts:string[])=>{const measureMappings=mappings.filter(mapping=>mapping.role!=='DIMENSION'&&mapping.role!=='IGNORE');for(const concept of concepts){const found=uniqueField(measureMappings,names,[concept]);if(found)return found;}return null;};
 const currencyField=field('CURRENCY');
 const sourceCurrencyRawValues=currencyField?[...new Set(activePreparedRows.map(row=>present(row[currencyField])?String(row[currencyField]).trim().toUpperCase():''))]:[];
 const inferredCurrencyValues=interpreted.currency.values;
 const currencyFieldValuesMissing=Boolean(currencyField&&sourceCurrencyRawValues.length>0&&sourceCurrencyRawValues.every(value=>!value));
 const useCurrencyCodeFallback=currencyFieldValuesMissing&&!interpreted.currency.conflict&&inferredCurrencyValues.length===1&&/^[A-Z]{3}$/.test(inferredCurrencyValues[0]);
 const groupingCurrencyField=useCurrencyCodeFallback?null:currencyField;
 const currencyRawValues=useCurrencyCodeFallback?[inferredCurrencyValues[0]]:sourceCurrencyRawValues;
 const ambiguousCurrencyCandidates=interpreted.fields.filter(item=>!item.role&&item.alternatives.includes('CURRENCY')&&item.confidence>=0.68&&!item.evidence.some(evidence=>evidence.includes('Another source column was explicitly selected')));
 const ambiguousCurrencyMapping=mappings.filter(mapping=>mapping.canonicalConcept==='CURRENCY'&&mapping.role!=='IGNORE').length>1||ambiguousCurrencyCandidates.length>0;
 const ambiguousCostCandidates=interpreted.fields.filter(item=>!item.role&&item.confidence>=0.68&&!item.evidence.some(evidence=>evidence.includes('Another source column was explicitly selected'))&&item.alternatives.some(role=>['TOTAL_COST','COST','UNIT_COST','COGS','OPERATING_EXPENSE','OTHER_COST'].includes(role)));
 const ambiguousTaxShippingCandidates=interpreted.fields.filter(item=>!item.role&&item.confidence>=0.68&&!item.evidence.some(evidence=>evidence.includes('Another source column was explicitly selected'))&&item.alternatives.some(role=>['TAX','SHIPPING'].includes(role)));
 const ambiguousRevenueAdjustmentCandidates=interpreted.fields.filter(item=>!item.role&&item.confidence>=0.68&&!item.evidence.some(evidence=>evidence.includes('Another source column was explicitly selected'))&&item.alternatives.some(role=>['DISCOUNT','REFUND'].includes(role)));
 const currencyBlocked=ambiguousCurrencyMapping||(!groupingCurrencyField&&interpreted.currency.mode==='MULTI'&&!useCurrencyCodeFallback)||(currencyFieldValuesMissing&&!useCurrencyCodeFallback);
 const groups=groupingCurrencyField
  ?currencyRawValues.map(currencyRaw=>({currency:/^[A-Z]{3}$/.test(currencyRaw)?currencyRaw:null,currencyRaw,rows:activePreparedRows.filter(row=>(present(row[groupingCurrencyField])?String(row[groupingCurrencyField]).trim().toUpperCase():'')===currencyRaw)}))
  :[{currency:inferredCurrencyValues.length===1&&/^[A-Z]{3}$/.test(inferredCurrencyValues[0])?inferredCurrencyValues[0]:null,currencyRaw:inferredCurrencyValues.length===1?inferredCurrencyValues[0]:null,rows:activePreparedRows}];
 const duplicateIssuePresent=Boolean(prepared.duplicateResolution?.unresolved)||(prepared.duplicateCount>0&&!prepared.duplicateResolution);
 const allUnresolvedDecisions=(prepared.duplicateDecisions??[]).filter(item=>item.decision==='RETAINED_UNRESOLVED');
 const isCancelledRow=(row:DashboardRow|undefined)=>Boolean(row&&initialCancellationFields.some(source=>initialCancellation.excludedStatuses.includes(String(row[source]??'').trim().toLowerCase())));
 const unresolvedDecisions=allUnresolvedDecisions.filter(item=>!isCancelledRow(prepared.rawRows[item.sourceRowIndex]));
 const unresolvedDuplicateRows=duplicateIssuePresent&&(!allUnresolvedDecisions.length||unresolvedDecisions.length>0);
 const duplicateAffectedFields=new Set<string>();
 if(unresolvedDuplicateRows){
  const provenance=prepared.profile.provenance as {preparedSourceRowIndexes?:number[]}|undefined;
  if(!allUnresolvedDecisions.length||(unresolvedDecisions.length>0&&!provenance?.preparedSourceRowIndexes?.length))for(const column of prepared.columns)if(column.dataType==='NUMBER')duplicateAffectedFields.add(column.name);
  const preparedIndexBySource=new Map((provenance?.preparedSourceRowIndexes??[]).map((sourceIndex,index)=>[sourceIndex,index] as const));
  const activePreparedIndexSet=new Set(prepared.rows.flatMap((row,index)=>isCancelledRow(row)?[]:[index]));
  for(const decision of unresolvedDecisions){
   const sourceRow=prepared.rawRows[decision.sourceRowIndex];if(!sourceRow)continue;
   const decisionPreparedIndex=preparedIndexBySource.get(decision.sourceRowIndex);
   let affectedSourceIndexes=[decision.sourceRowIndex];
   if(decision.identityField&&present(sourceRow[decision.identityField])){
    const identity=decisionPreparedIndex===undefined?sourceRow[decision.identityField]:prepared.rows[decisionPreparedIndex][decision.identityField];
    affectedSourceIndexes=prepared.rows.flatMap((row,index)=>activePreparedIndexSet.has(index)&&String(row[decision.identityField]??'')===String(identity)?[(provenance?.preparedSourceRowIndexes??[])[index]??index]:[]);
   }
   const affectedRows=affectedSourceIndexes.map(index=>preparedIndexBySource.get(index)).filter((index):index is number=>index!==undefined&&activePreparedIndexSet.has(index)).map(index=>prepared.rows[index]);
   for(const column of prepared.columns)if(column.dataType==='NUMBER'&&affectedRows.some(row=>amount(row,column.name)!==null))duplicateAffectedFields.add(column.name);
  }
 }
 const filters=query.filters??[];
 const selectedGroups=groups.map(group=>({...group,rows:group.rows.filter(row=>filters.every(filter=>{
  if(filter.type==='MISSING')return row[filter.field]===null||row[filter.field]===undefined;
  if(filter.type==='CATEGORY')return present(row[filter.field])&&String(row[filter.field])===filter.value;
  if(filter.type==='DATE_RANGE'){if(!filter.end)return false;const day=rules.timezone?dashboardBusinessDay(row[filter.field],rules.timezone):sourceCalendarDay(row[filter.field]);return Boolean(day&&day>=filter.value&&day<=filter.end);}
  return true;
 }))})).filter(group=>group.rows.length>0);
 const documentField=field('ORDER')??field('INVOICE')??field('TRANSACTION');
 const candidateDocumentFields=interpreted.fields.filter(item=>!item.role&&item.confidence>=0.68&&!item.evidence.some(evidence=>evidence.includes('Another source column was explicitly selected'))&&item.alternatives.some(role=>['ORDER','INVOICE','TRANSACTION'].includes(role))&&/(order|invoice|transaction)/i.test(item.sourceField)&&/(id|number|no|ref|reference)/i.test(item.sourceField)).map(item=>item.sourceField);
 const documentFields=[...new Set([documentField,...candidateDocumentFields].filter((value):value is string=>Boolean(value)))];
 const notes=[...interpreted.warnings.filter(warning=>!warning.startsWith('Row grain could not be established')&&!warning.startsWith('Recorded revenue gross/net basis is not established')),...interpreted.notes.filter(note=>note!==interpreted.rowGrain.evidence&&!(interpreted.currency.conflict&&note===interpreted.currency.evidence))];
 if(filters.some(filter=>filter.type==='DATE_RANGE')&&!rules.timezone)notes.push('Date-range filters use the source calendar date because no business timezone is established.');
 if(currencyRawValues.length>1)notes.push('Currency totals are presented separately; amounts in different currencies are never added together.');
 if(currencyField&&currencyRawValues.includes(''))notes.push('Rows with missing currency values are excluded from monetary totals rather than combined with a known or unknown currency group.');
 if(!currencyField&&ambiguousCurrencyMapping)notes.push('A currency-like source field is unresolved or explicitly excluded; monetary totals are withheld rather than combined.');
 if(interpreted.currency.mode==='MULTI'&&!currencyField)notes.push('Multiple source currency codes were inferred, but no row-level currency field can partition the records; monetary measures are withheld rather than combined.');
 if(ambiguousCostCandidates.length)notes.push('One or more cost-category fields are ambiguous; total cost is not derived from an incomplete set of cost categories. Any directly supplied total cost and independently supported cost measures remain available.');
 if(ambiguousTaxShippingCandidates.length)notes.push('Tax or shipping fields are ambiguous; their amounts are not folded into gross or net revenue.');
 if(ambiguousRevenueAdjustmentCandidates.length)notes.push('Discount or refund fields are ambiguous; derived net/gross revenue and gross profit are withheld where those adjustments are required.');
 if(qualityStatus==='FAIL')notes.push('Shared dataset checks reported a quality issue. Finance applies field- and measure-specific safeguards so an unrelated issue does not suppress every financial measure.');
 if(unresolvedDuplicateRows)notes.push('Unresolved duplicate source rows remain. Only numeric source fields present on affected duplicate rows are withheld; independent financial measures remain available.');
 const outcomes:FinanceMetricOutcome[]=[];
 for(const group of selectedGroups){
  const cancellation=interpreted.cancellation;
  const cancellationFields=cancellation.statusFields?.length?cancellation.statusFields:cancellation.statusField?[cancellation.statusField]:[];
  const rows=group.rows.filter(row=>!cancellationFields.some(source=>cancellation.excludedStatuses.includes(String(row[source]??'').trim().toLowerCase()))),currency=group.currency;
  const groupOverrides:Record<string,FinanceFieldRole>={},groupOverrideSources:Record<string,'AUTO'|'USER'>={};
  for(const mapping of mappings){groupOverrides[mapping.sourceField]=mapping.canonicalConcept as FinanceFieldRole;groupOverrideSources[mapping.sourceField]=suppliedMappings.some(supplied=>supplied.sourceField===mapping.sourceField)?'USER':'AUTO';}
  const groupInterpreted=interpretFinance({...prepared,rows},groupOverrides,groupOverrideSources);
  const revenueBasis=groupInterpreted.revenueBasis;
  const repeatedFields=new Set<string>(),repeatedNotes:string[]=[];
  if(documentFields.length){
   for(const concept of monetaryConcepts){
    const source=measureField(concept);if(!source)continue;
    if(!isDocumentTotalField(source)){
     for(const keyField of documentFields){const byDocument=new Map<string,number[]>();for(const row of rows){const id=row[keyField],value=amount(row,source);if(!present(id)||value===null)continue;const key=String(id);byDocument.set(key,[...(byDocument.get(key)??[]),value]);}const repeated=[...byDocument.values()].some(values=>values.length>1&&values.every(value=>value===values[0]));if(repeated){repeatedFields.add(source);const note=source+' repeats identical values within document groups, but its field name does not establish whether the value is a document total or an equal row-level value; its additive total is withheld rather than guessed.';if(!repeatedNotes.includes(note))repeatedNotes.push(note);break;}}
     continue;
    }
    for(const keyField of documentFields){
     const byDocument=new Map<string,number[]>();
     for(const row of rows){const id=row[keyField],value=amount(row,source);if(!present(id)||value===null)continue;const key=String(id);byDocument.set(key,[...(byDocument.get(key)??[]),value]);}
     const count=[...byDocument.values()].filter(values=>values.length>1&&values.every(value=>value===values[0])).length;
     if(count){repeatedFields.add(source);repeatedNotes.push(source+' repeats the same value on multiple rows within '+count+' document group(s) keyed by '+keyField+'; this field is withheld from additive totals to prevent possible double-counting.');break;}
    }
   }
  }
  const groupNotes=[...notes,...repeatedNotes,groupInterpreted.rowGrain.evidence,...(groupInterpreted.currency.conflict?[groupInterpreted.currency.evidence]:[]),...(currencyField&&group.currencyRaw===''?['Currency values are missing for this group; monetary measures are unavailable for these rows.']:[]),...(ambiguousCurrencyLabel(group.currencyRaw)?['Currency label '+group.currencyRaw+' is shared by multiple currencies; monetary measures are unavailable until the source identifies a unique currency.']:[])];
  const sum=(concepts:string[])=>{const source=measureField(...concepts);return source?{field:source,value:groupInterpreted.rowGrain.level==='UNKNOWN'||duplicateAffectedFields.has(source)||repeatedFields.has(source)?null:sumField(rows,source)}:null;};
  const issueFor=(measure:{field:string;value:number|null}|null,label:string,missing:string)=>{if(!measure)return missing;if(duplicateAffectedFields.has(measure.field))return 'Unresolved duplicate rows affect this source field; its additive total is withheld while independent measures remain available.';if(repeatedFields.has(measure.field))return label+' repeats identical values within documents or has an ambiguous repeated-document pattern; its additive total is withheld to prevent double-counting.';if(groupInterpreted.rowGrain.level==='UNKNOWN')return 'Finance could not establish the supplied row grain from the available complete fields; this additive measure cannot be aggregated safely.';if(measure.value===null)return label+' values are incomplete or invalid.';return '';};
  const recordedDirect=sum(['RECORDED_REVENUE']),genericRevenueDirect=sum(['REVENUE']);
  const recorded=recordedDirect?.value!==null&&recordedDirect?recordedDirect:genericRevenueDirect??recordedDirect;
  const revenueAlias=genericRevenueDirect?.value!==null&&genericRevenueDirect?genericRevenueDirect:recordedDirect??genericRevenueDirect;
  const grossDirect=sum(['GROSS_REVENUE','GROSS']);
  const netDirect=sum(['NET_REVENUE']);
  const discount=sum(['DISCOUNT']),refund=sum(['REFUND']),returnAmount=sum(['RETURN_AMOUNT']);
  const returnQuantityRaw=sum(['RETURN_QUANTITY']);
  const returnUnitRule=returnQuantityRaw?.field?rules.units?.[returnQuantityRaw.field]:undefined;
  const returnUnit=returnUnitRule?canonicalUnit(returnUnitRule):{label:'items',factor:1};
  const returnQuantity=returnQuantityRaw&&returnQuantityRaw.value!==null?{...returnQuantityRaw,value:rows.every(row=>{const value=amount(row,returnQuantityRaw.field);return value!==null&&value>=0;})&&Number.isFinite(returnQuantityRaw.value*returnUnit.factor)&&Math.abs(returnQuantityRaw.value*returnUnit.factor)<=Number.MAX_SAFE_INTEGER?returnQuantityRaw.value*returnUnit.factor:null}:returnQuantityRaw;
  const tax=sum(['TAX']),shipping=sum(['SHIPPING']);
  const cogs=sum(['COGS']),operating=sum(['OPERATING_EXPENSE']),otherCost=sum(['OTHER_COST']);
  const costDirect=sum(['COST']);
  const directTotalCost=sum(['TOTAL_COST']);
  const unitCostField=measureField('UNIT_COST'),quantityField=measureField('QUANTITY');
  const unitCostCanAggregate=Boolean(unitCostField&&quantityField&&groupInterpreted.rowGrain.level!=='UNKNOWN'&&!duplicateAffectedFields.has(unitCostField)&&!duplicateAffectedFields.has(quantityField)&&!repeatedFields.has(quantityField)&&rows.every(row=>{const unitCost=amount(row,unitCostField),quantity=amount(row,quantityField);return unitCost!==null&&quantity!==null&&unitCost>=0&&quantity>=0;}));
  const unitCostTotalValue=unitCostCanAggregate&&unitCostField&&quantityField?rows.reduce((total,row)=>total+(amount(row,unitCostField)??0)*(amount(row,quantityField)??0),0):null;
  const unitCostTotal=unitCostField&&quantityField&&unitCostTotalValue!==null?{field:unitCostField+', '+quantityField,value:Number.isFinite(unitCostTotalValue)?unitCostTotalValue:null}:null;
  const unresolvedAdjustmentAlignment=Boolean((discount&&revenueBasis.discountsAligned!==true)||(refund&&revenueBasis.refundsAligned!==true));
  const adjustmentMeasures=[...(discount&&revenueBasis.discountsAligned===true?[discount]:[]),...(refund&&revenueBasis.refundsAligned===true?[refund]:[])];
  if(interpreted.cancellation.excludedRows&&!groupNotes.includes(interpreted.cancellation.evidence))groupNotes.push(interpreted.cancellation.evidence);
  if(revenueBasis.refundRelationshipEvidence&&!groupNotes.includes(revenueBasis.refundRelationshipEvidence))groupNotes.push(revenueBasis.refundRelationshipEvidence);
  if(revenueBasis.evidence&&!groupNotes.includes(revenueBasis.evidence))groupNotes.push(revenueBasis.evidence);
  const adjustmentFields=adjustmentMeasures.map(measure=>measure.field);
  const adjustmentSignsSupported=adjustmentMeasures.length>0&&!unresolvedAdjustmentAlignment&&!ambiguousRevenueAdjustmentCandidates.length&&adjustmentMeasures.every(measure=>measure.value!==null&&rows.every(row=>amount(row,measure.field)!==null))&&adjustmentMeasures.every(measure=>{
   const values=rows.map(row=>amount(row,measure.field) as number);
   return values.every(value=>value>=0)||values.every(value=>value<=0);
  });
  const adjustmentNetEffect=adjustmentSignsSupported?adjustmentMeasures.reduce((total,measure)=>{
   const values=rows.map(row=>amount(row,measure.field) as number);
   const signed=values.every(value=>value<=0)?measure.value??0:-(measure.value??0);
   return total+signed;
  },0):null;
  const mixedAdjustmentSigns=adjustmentMeasures.some(measure=>{
   const values=rows.map(row=>amount(row,measure.field)).filter((value):value is number=>value!==null);
   return values.some(value=>value<0)&&values.some(value=>value>0);
  });
  if(mixedAdjustmentSigns&&!groupNotes.includes('Discount or refund fields contain mixed positive and negative signs; derived gross/net revenue is withheld because the sign convention is ambiguous.'))groupNotes.push('Discount or refund fields contain mixed positive and negative signs; derived gross/net revenue is withheld because the sign convention is ambiguous.');
  if(adjustmentMeasures.some(measure=>rows.some(row=>{const value=amount(row,measure.field);return value!==null&&value<0;}))&&!mixedAdjustmentSigns&&!groupNotes.includes('Negative discount/refund values are treated as already signed reductions when deriving revenue.'))groupNotes.push('Negative discount/refund values are treated as already signed reductions when deriving revenue.');
  const recordedAsGross=!ambiguousRevenueAdjustmentCandidates.length&&revenueBasis.recordedMatches==='GROSS'&&recorded?.value!==null&&recorded?recorded:null;
  const recordedAsNet=!ambiguousRevenueAdjustmentCandidates.length&&revenueBasis.recordedMatches==='NET'&&recorded?.value!==null&&recorded?recorded:null;
  const grossDerived=(!grossDirect||grossDirect.value===null)&&netDirect&&netDirect.value!==null&&adjustmentNetEffect!==null&&!unresolvedAdjustmentAlignment
   ?{field:[netDirect.field,...adjustmentFields].join(', '),value:netDirect.value-adjustmentNetEffect}:null;
  const grossRevenue=grossDirect?.value!==null&&grossDirect?grossDirect:recordedAsGross??grossDerived;
  const netDerived=(!netDirect||netDirect.value===null)&&grossDirect&&grossDirect.value!==null&&adjustmentNetEffect!==null&&!unresolvedAdjustmentAlignment
   ?{field:[grossDirect.field,...adjustmentFields].join(', '),value:grossDirect.value+adjustmentNetEffect}:null;
  const netRevenue=netDirect?.value!==null&&netDirect?netDirect:recordedAsNet??netDerived;
  const cogsOrUnitCost=cogs?.value!==null&&cogs?cogs:unitCostTotal??cogs;
  const costPrimaryField=cogs?.value!==null&&cogs?cogs.field:unitCostTotal?unitCostField:null;
  const unitCostIncomplete=Boolean(unitCostField&&(!cogs||cogs.value===null)&&(!unitCostTotal||unitCostTotal.value===null));
  if(unitCostField&&((costDirect?.value!==null&&costDirect)||(cogs?.value!==null&&cogs))&&!groupNotes.includes('Unit cost was not added separately because a direct cost/COGS measure is already available; this avoids double counting.'))groupNotes.push('Unit cost was not added separately because a direct cost/COGS measure is already available; this avoids double counting.');
  if(unitCostField&&unitCostIncomplete&&!groupNotes.includes('A unit-cost field was identified, but complete quantity and row-grain evidence are not available; it is not multiplied into total cost.'))groupNotes.push('A unit-cost field was identified, but complete quantity and row-grain evidence are not available; it is not multiplied into total cost.');
  const costParts=[cogsOrUnitCost,operating,otherCost].filter((part):part is {field:string;value:number|null}=>Boolean(part));
  const presentCostFields=[costPrimaryField,measureField('OPERATING_EXPENSE'),measureField('OTHER_COST')].filter((source):source is string=>Boolean(source));
  const totalCostFromCategories=!ambiguousCostCandidates.length&&!unitCostIncomplete&&presentCostFields.length>0&&costParts.length===presentCostFields.length&&costParts.every(part=>part.value!==null)
   ?{field:costParts.map(part=>part.field).join(', '),value:costParts.reduce((total,part)=>total+(part.value??0),0)}:null;
  const hasClassifiedCostFields=Boolean(directTotalCost?.field||cogs?.field||unitCostField||operating?.field||otherCost?.field);
  const totalCost=directTotalCost?.value!==null&&directTotalCost?directTotalCost:hasClassifiedCostFields?totalCostFromCategories:ambiguousCostCandidates.length?null:costDirect;
  if(costDirect&&hasClassifiedCostFields&&!groupNotes.includes('A generic recorded-cost field coexists with separately classified cost categories; it is kept as its own measure and excluded from total cost to avoid possible double-counting.'))groupNotes.push('A generic recorded-cost field coexists with separately classified cost categories; it is kept as its own measure and excluded from total cost to avoid possible double-counting.');
  const hasRevenueAdjustments=Boolean(discount?.field||refund?.field||ambiguousRevenueAdjustmentCandidates.length);
  const supportedRevenueBasis=netRevenue?.value!==null&&netRevenue?netRevenue:!hasRevenueAdjustments?grossRevenue:null;
  const taxFieldAmbiguous=ambiguousTaxShippingCandidates.some(item=>item.alternatives.includes('TAX'));
  const recordedTaxTreatmentSupported=!taxFieldAmbiguous&&(!tax?.field||Boolean(tax&&tax.value===0&&revenueBasis.taxAligned===true)||revenueBasis.taxIncluded===false||Boolean(revenueBasis.taxIncluded===true&&revenueBasis.taxAligned===true&&tax?.value!==null));
  const recordedProfitRevenue=recorded?.value!==null&&recorded&&recordedTaxTreatmentSupported
   ?{field:recorded.field+(revenueBasis.taxIncluded===true&&tax?.field?', '+tax.field:''),value:recorded.value-(revenueBasis.taxIncluded===true?(tax?.value??0):0)}
   :null;
  const revenueBasisUsesRecorded=Boolean(supportedRevenueBasis&&recorded&&supportedRevenueBasis.field.split(', ').includes(recorded.field));
  const grossProfitRevenueBasis=supportedRevenueBasis?.value!==null&&supportedRevenueBasis&&recordedTaxTreatmentSupported
   ?revenueBasisUsesRecorded?recordedProfitRevenue:supportedRevenueBasis
   :null;
  const profitRevenueBasis=grossProfitRevenueBasis??recordedProfitRevenue;
  if(revenueBasis.shippingIncluded===true&&!groupNotes.includes('Recorded revenue includes shipping; shipping remains part of the source-reported revenue measure and is not subtracted without a separate accounting basis.'))groupNotes.push('Recorded revenue includes shipping; shipping remains part of the source-reported revenue measure and is not subtracted without a separate accounting basis.');
  const dateFilter=filters.find(filter=>filter.type==='DATE_RANGE');
  const period=dateFilter?.type==='DATE_RANGE'&&dateFilter.end?{start:dateFilter.value,end:dateFilter.end}:null;
  const lineage=(sources:(string|null|undefined)[],unit?:string)=>({datasetVersionId:versionId,...(unit?{unit}:{}),fields:[...new Set(sources.filter((value):value is string=>Boolean(value)).flatMap(value=>value.split(', ')))],rowCount:rows.length,period,currency,definitionVersion:'finance-independent-v2',filters});
  const emit=(key:string,value:number|null,sourceFields:(string|null|undefined)[],reason:string|null,format?:'COUNT'|'CURRENCY'|'PERCENT',unit?:string,requires?:string[])=>{
   const definition={...financeDefinition(key),...(requires?{requires}:{}),...(format?{format}: {})};
   const currencyRequired=definition.format==='CURRENCY';
   const blockedByCurrency=currencyRequired&&(currencyBlocked||groupInterpreted.currency.conflict===true||Boolean(currencyField&&group.currencyRaw==='')||ambiguousCurrencyLabel(group.currencyRaw));
   const outcomeValue=blockedByCurrency?null:value;
   const outcomeReason=blockedByCurrency?'Currency evidence is ambiguous or incomplete; this monetary measure is withheld without blocking independent count measures.':reason;
   const warnings=[...groupNotes,...(blockedByCurrency?['Currency evidence is insufficient for monetary aggregation; non-monetary measures remain available.']:[])];
   outcomes.push({key:definition.key,status:outcomeValue!==null&&Number.isFinite(outcomeValue)?'READY':'UNAVAILABLE',value:outcomeValue!==null&&Number.isFinite(outcomeValue)?outcomeValue:null,reason:outcomeValue!==null&&Number.isFinite(outcomeValue)?null:outcomeReason??'The supplied data does not support this measure independently.',definition,lineage:lineage(sourceFields,unit),...(group.currencyRaw&&!currency?{currencyLabel:group.currencyRaw}:{}),evidence:[...interpreted.fields.filter(item=>item.role&&sourceFields.filter((source):source is string=>Boolean(source)).some(source=>source.split(', ').includes(item.sourceField))).flatMap(item=>item.evidence),currency?'Currency group: '+currency+'.':group.currencyRaw?'Currency group has missing or unrecognized currency values.':'Currency not established; amount is not assigned a currency.'],warnings});
  };
  emit('RECORDED_REVENUE',recorded?.value??null,[recorded?.field],issueFor(recorded,'Recorded revenue','No unique recorded-revenue field was identified.'));
  emit('REVENUE',revenueAlias?.value??null,[revenueAlias?.field],issueFor(revenueAlias,'Revenue','No unique revenue field was identified.'));
  emit('GROSS_REVENUE',grossRevenue?.value??null,[grossRevenue?.field],issueFor(grossRevenue,'Gross revenue','Gross revenue was not supplied and could not be safely derived.'));
  emit('NET_REVENUE',netRevenue?.value??null,[netRevenue?.field],issueFor(netRevenue,'Net revenue','Net revenue was not supplied as a distinct source measure.'));
  emit('DISCOUNTS',discount?.value??null,[discount?.field],issueFor(discount,'Discount','No separate discount amount was supplied.'));
  emit('REFUNDS',refund?.value??null,[refund?.field],issueFor(refund,'Refund','No separate refund amount was supplied.'));
  const usableReturnAmount=returnAmount?.value!==null&&returnAmount&&revenueBasis.returnAmountAligned===true?returnAmount:null;
  const usableReturnQuantity=returnQuantity?.value!==null&&returnQuantity&&revenueBasis.returnQuantityAligned===true?returnQuantity:null;
  const returnsMeasure=usableReturnAmount??usableReturnQuantity;
  const returnsValue=returnsMeasure?.value??null;
  const returnsField=returnsMeasure?.field;
  const returnsReason=returnsValue!==null?'':returnAmount||returnQuantity?'Return amounts or quantities are present but cannot be safely aggregated at an established row grain.':'No return amount or returned quantity was supplied.';
  emit('RETURNS',returnsValue,[returnsField],returnsReason,usableReturnAmount?'CURRENCY':usableReturnQuantity?'COUNT':'CURRENCY',usableReturnQuantity?returnUnit.label:undefined,usableReturnQuantity?['RETURN_QUANTITY']:['RETURN_AMOUNT']);
  emit('TAX',tax?.value??null,[tax?.field],issueFor(tax,'Tax','No separate tax amount was supplied.'));
  emit('SHIPPING',shipping?.value??null,[shipping?.field],issueFor(shipping,'Shipping','No separate shipping amount was supplied.'));
  emit('COGS',cogs?.value??null,[cogs?.field],issueFor(cogs,'COGS','COGS was not separately identified.'));
  emit('COST',costDirect?.value??null,[costDirect?.field],issueFor(costDirect,'Recorded cost','No direct total-cost field was supplied.'));
  emit('TOTAL_COST',totalCost?.value??null,[totalCost?.field],totalCost?'':issueFor(directTotalCost??costDirect,'Total cost','Total cost could not be established from a direct total or complete non-overlapping cost categories.'));
  emit('OPERATING_EXPENSES',operating?.value??null,[operating?.field],issueFor(operating,'Operating expenses','No separate operating-expense field was supplied.'));
  emit('OTHER_COST',otherCost?.value??null,[otherCost?.field],issueFor(otherCost,'Other cost','No other identifiable cost category was supplied.'));
  const grossProfit=grossProfitRevenueBasis&&cogs&&grossProfitRevenueBasis.value!==null&&cogs.value!==null?grossProfitRevenueBasis.value-cogs.value:null;
  emit('GROSS_PROFIT',grossProfit,[grossProfitRevenueBasis?.field,cogs?.field],grossProfit!==null?'':'Gross profit requires a supported gross/net revenue basis (including established tax treatment) and separately identified COGS.');
  emit('GROSS_MARGIN',grossProfit!==null&&grossProfitRevenueBasis?.value?grossProfit/grossProfitRevenueBasis.value:null,[grossProfitRevenueBasis?.field,cogs?.field],grossProfit!==null&&grossProfitRevenueBasis?.value?'':'Gross margin requires supported gross profit and a non-zero matching revenue basis.');
  const operatingProfit=grossProfit!==null&&operating?.value!==null&&operating?grossProfit-operating.value:null;
  emit('OPERATING_PROFIT',operatingProfit,[grossProfitRevenueBasis?.field,cogs?.field,operating?.field],operatingProfit!==null?'':'Operating profit requires gross profit and separately identified operating expenses.');
  const profitRevenue=profitRevenueBasis;
  const profitCost=totalCost?.value!==null&&totalCost?totalCost:!hasClassifiedCostFields&&!ambiguousCostCandidates.length?costDirect:null;
  const profit=profitRevenue?.value!==null&&profitRevenue&&profitCost?.value!==null&&profitCost?profitRevenue.value-profitCost.value:null;
  emit('PROFIT',profit,[profitRevenue?.field,profitCost?.field],profit!==null?'':'Profit using recorded costs requires a supported revenue measure with established tax treatment and a compatible recorded-cost measure.');
 }
 if(!selectedGroups.length){
  const unavailableReason=ambiguousCurrencyMapping?'Currency field mapping is unresolved or excluded; monetary totals are withheld rather than combined.':interpreted.currency.mode==='MULTI'&&!currencyField?'Multiple source currencies were inferred but no row-level currency field can partition the records; monetary totals are withheld.':currencyField&&currencyRawValues.length>0&&currencyRawValues.every(value=>!value)?'All rows have missing currency values; monetary totals are withheld.':'No rows match the selected filters.';
  for(const definition of FINANCE_METRIC_DEFINITIONS)outcomes.push({key:definition.key,status:'UNAVAILABLE',value:null,reason:unavailableReason,definition,lineage:{datasetVersionId:versionId,fields:[],rowCount:0,period:null,currency:null,definitionVersion:'finance-independent-v2',filters},evidence:[],warnings:notes});
 }
 return outcomes;
}

/** Recalculate both comparison periods using the same independent Finance definitions. */
export function calculateFinanceAnalysis(prepared:DashboardPreparedData,versionId:string,confirmationInput:unknown,qualityStatus:'PASS'|'FAIL',query:AnalysisQuery){
 const raw=confirmationInput&&typeof confirmationInput==='object'?confirmationInput as {confirmedMappings?:unknown;metricRules?:unknown}:{};
 const confirmation=financeAnalysisConfirmationSchema.parse({confirmedMappings:raw.confirmedMappings??[],metricRules:raw.metricRules??{versionId}});
 const periods=analysisComparisonPeriods(query),currentQuery:AnalysisQuery={...query,filters:effectiveAnalysisFilters(query,periods)};
 const outcomes=calculateFinanceMetrics(prepared,versionId,confirmation,qualityStatus,currentQuery);
 const notes=[...new Set(outcomes.flatMap(metric=>[...(metric.notes??[]),...(metric.warnings??[]),...(metric.evidence??[])]).map(note=>note.trim()).filter(Boolean))];
 if(!periods)return {outcomes,notes,comparison:null,comparisonPeriods:undefined as undefined};
 const date=currentQuery.filters.find(filter=>filter.type==='DATE_RANGE');if(!date||!date.end)throw Error('COMPARISON_REQUIRES_ONE_DATE_RANGE');
 const previousQuery:AnalysisQuery={filters:currentQuery.filters.map(filter=>filter===date?{...filter,value:periods.previous.start,end:periods.previous.end}:filter),compare:false};
 const previous=calculateFinanceMetrics(prepared,versionId,confirmation,qualityStatus,previousQuery);
 const comparison=Object.fromEntries(outcomes.map(metric=>{
  const prior=previous.find(item=>item.key===metric.key&&item.lineage.currency===metric.lineage.currency&&item.currencyLabel===metric.currencyLabel);
  const currentValue=metric.status==='READY'?metric.value:null,previousValue=prior?.status==='READY'?prior.value:null;
  const currencyKey=metric.lineage.currency??metric.currencyLabel;
  return [metric.key+(currencyKey?'_'+currencyKey:''),{current:currentValue,previous:previousValue,...(currentValue!==null&&previousValue!==null?{absolute:currentValue-previousValue,percentage:previousValue===0?null:(currentValue-previousValue)/Math.abs(previousValue)}:{absolute:null,percentage:null})}];
 }));
 return {outcomes,notes,comparison,comparisonPeriods:periods};
}
export function calculateFinanceFromContract(contract:FinanceCalculationContract):FinanceMetricOutcome[]{
 const parsed=financeAnalysisConfirmationSchema.safeParse(contract.confirmation);
 if(!parsed.success||parsed.data.metricRules.versionId!==contract.versionId)throw Error('INVALID_FINANCE_CONTRACT');
 return calculateFinanceMetrics(contract.prepared,contract.versionId,parsed.data,contract.qualityStatus,contract.query);
}
,'¥','￥','£','kr','fr','r','₨','dollar','dollars','peso','pesos','pound','pounds','franc','francs']).has(String(value??'').trim().toLowerCase());}
export function calculateFinanceMetrics(prepared:DashboardPreparedData,versionId:string,confirmationInput:unknown,qualityStatus:'PASS'|'FAIL'='PASS',query:AnalysisQuery={filters:[],compare:false}):FinanceMetricOutcome[]{
 const raw=confirmationInput&&typeof confirmationInput==='object'?confirmationInput as {confirmedMappings?:unknown;metricRules?:unknown}: {};
 const confirmation=financeAnalysisConfirmationSchema.parse({confirmedMappings:raw.confirmedMappings??[],metricRules:raw.metricRules??{versionId}});
 const rules=confirmation.metricRules as FinanceMetricRules;
 const suppliedMappings:MetricMapping[]=confirmation.confirmedMappings.map(mapping=>({sourceField:mapping.sourceField,canonicalConcept:mapping.canonicalConcept,status:'CONFIRMED',role:mapping.role??(mapping.canonicalConcept==='IGNORE'?'IGNORE':'MEASURE')}));
 const names=new Set(prepared.columns.map(column=>column.name));
 const suppliedOverrides:Record<string,FinanceFieldRole>={},suppliedOverrideSources:Record<string,'AUTO'|'USER'>={};
 for(const mapping of suppliedMappings){suppliedOverrides[mapping.sourceField]=mapping.canonicalConcept as FinanceFieldRole;suppliedOverrideSources[mapping.sourceField]='USER';}
 const interpreted=interpretFinance(prepared,suppliedOverrides,suppliedOverrideSources);
 const mappingBySource=new Map<string,MetricMapping>();
 for(const mapping of interpreted.confirmedMappings)mappingBySource.set(mapping.sourceField,{sourceField:mapping.sourceField,canonicalConcept:mapping.canonicalConcept,status:'CONFIRMED',role:mapping.canonicalConcept==='IGNORE'?'IGNORE':'MEASURE'});
 for(const mapping of suppliedMappings)if(mappingBySource.has(mapping.sourceField))mappingBySource.set(mapping.sourceField,mapping);
 const mappings=[...mappingBySource.values()];
 const field=(...concepts:string[])=>{for(const concept of concepts){const found=uniqueField(mappings,names,[concept]);if(found)return found;}return null;};
 const measureField=(...concepts:string[])=>{const measureMappings=mappings.filter(mapping=>mapping.role!=='DIMENSION'&&mapping.role!=='IGNORE');for(const concept of concepts){const found=uniqueField(measureMappings,names,[concept]);if(found)return found;}return null;};
 const currencyField=field('CURRENCY');
 const currencyRawValues=currencyField?[...new Set(prepared.rows.map(row=>present(row[currencyField])?String(row[currencyField]).trim().toUpperCase():''))]:[];
 const ambiguousCurrencyCandidates=interpreted.fields.filter(item=>!item.role&&item.alternatives.includes('CURRENCY')&&item.confidence>=0.68&&!item.evidence.some(evidence=>evidence.includes('Another source column was explicitly selected')));
 const ambiguousCurrencyMapping=mappings.filter(mapping=>mapping.canonicalConcept==='CURRENCY'&&mapping.role!=='IGNORE').length>1||ambiguousCurrencyCandidates.length>0;
 const ambiguousCostCandidates=interpreted.fields.filter(item=>!item.role&&item.confidence>=0.68&&!item.evidence.some(evidence=>evidence.includes('Another source column was explicitly selected'))&&item.alternatives.some(role=>['TOTAL_COST','COST','UNIT_COST','COGS','OPERATING_EXPENSE','OTHER_COST'].includes(role)));
 const ambiguousTaxShippingCandidates=interpreted.fields.filter(item=>!item.role&&item.confidence>=0.68&&!item.evidence.some(evidence=>evidence.includes('Another source column was explicitly selected'))&&item.alternatives.some(role=>['TAX','SHIPPING'].includes(role)));
 const ambiguousRevenueAdjustmentCandidates=interpreted.fields.filter(item=>!item.role&&item.confidence>=0.68&&!item.evidence.some(evidence=>evidence.includes('Another source column was explicitly selected'))&&item.alternatives.some(role=>['DISCOUNT','REFUND'].includes(role)));
 const inferredCurrencyValues=interpreted.currency.values;
 const currencyBlocked=ambiguousCurrencyMapping||(!currencyField&&interpreted.currency.mode==='MULTI')||Boolean(currencyField&&currencyRawValues.length>0&&currencyRawValues.every(value=>!value));
 const groups=currencyField
  ?currencyRawValues.map(currencyRaw=>({currency:/^[A-Z]{3}$/.test(currencyRaw)?currencyRaw:null,currencyRaw,rows:prepared.rows.filter(row=>(present(row[currencyField])?String(row[currencyField]).trim().toUpperCase():'')===currencyRaw)}))
  :[{currency:inferredCurrencyValues.length===1&&/^[A-Z]{3}$/.test(inferredCurrencyValues[0])?inferredCurrencyValues[0]:null,currencyRaw:inferredCurrencyValues.length===1?inferredCurrencyValues[0]:null,rows:prepared.rows}];
 const unresolvedDuplicateRows=Boolean(prepared.duplicateResolution?.unresolved)||(prepared.duplicateCount>0&&!prepared.duplicateResolution);
 const duplicateAffectedFields=new Set<string>();
 if(unresolvedDuplicateRows){
  const unresolvedDecisions=(prepared.duplicateDecisions??[]).filter(item=>item.decision==='RETAINED_UNRESOLVED');
  const provenance=prepared.profile.provenance as {preparedSourceRowIndexes?:number[]}|undefined;
  if(!unresolvedDecisions.length||!provenance?.preparedSourceRowIndexes?.length)for(const column of prepared.columns)if(column.dataType==='NUMBER')duplicateAffectedFields.add(column.name);
  const preparedIndexBySource=new Map((provenance?.preparedSourceRowIndexes??[]).map((sourceIndex,index)=>[sourceIndex,index] as const));
  for(const decision of unresolvedDecisions){
   const sourceRow=prepared.rawRows[decision.sourceRowIndex];if(!sourceRow)continue;
   const decisionPreparedIndex=preparedIndexBySource.get(decision.sourceRowIndex);
   let affectedSourceIndexes=[decision.sourceRowIndex];
   if(decision.identityField&&present(sourceRow[decision.identityField])){
    const identity=decisionPreparedIndex===undefined?sourceRow[decision.identityField]:prepared.rows[decisionPreparedIndex][decision.identityField];
    affectedSourceIndexes=prepared.rows.flatMap((row,index)=>String(row[decision.identityField]??'')===String(identity)?[(provenance?.preparedSourceRowIndexes??[])[index]??index]:[]);
   }
   const affectedRows=affectedSourceIndexes.map(index=>preparedIndexBySource.get(index)).filter((index):index is number=>index!==undefined).map(index=>prepared.rows[index]);
   for(const column of prepared.columns)if(column.dataType==='NUMBER'&&affectedRows.some(row=>amount(row,column.name)!==null))duplicateAffectedFields.add(column.name);
  }
 }
 const filters=query.filters??[];
 const selectedGroups=groups.map(group=>({...group,rows:group.rows.filter(row=>filters.every(filter=>{
  if(filter.type==='MISSING')return row[filter.field]===null||row[filter.field]===undefined;
  if(filter.type==='CATEGORY')return present(row[filter.field])&&String(row[filter.field])===filter.value;
  if(filter.type==='DATE_RANGE'){if(!filter.end)return false;const day=rules.timezone?dashboardBusinessDay(row[filter.field],rules.timezone):sourceCalendarDay(row[filter.field]);return Boolean(day&&day>=filter.value&&day<=filter.end);}
  return true;
 }))})).filter(group=>group.rows.length>0);
 const documentField=field('ORDER')??field('INVOICE')??field('TRANSACTION');
 const candidateDocumentFields=interpreted.fields.filter(item=>!item.role&&item.confidence>=0.68&&!item.evidence.some(evidence=>evidence.includes('Another source column was explicitly selected'))&&item.alternatives.some(role=>['ORDER','INVOICE','TRANSACTION'].includes(role))&&/(order|invoice|transaction)/i.test(item.sourceField)&&/(id|number|no|ref|reference)/i.test(item.sourceField)).map(item=>item.sourceField);
 const documentFields=[...new Set([documentField,...candidateDocumentFields].filter((value):value is string=>Boolean(value)))];
 const notes=[...interpreted.warnings.filter(warning=>!warning.startsWith('Row grain could not be established')&&!warning.startsWith('Recorded revenue gross/net basis is not established')),...interpreted.notes.filter(note=>note!==interpreted.rowGrain.evidence&&!(interpreted.currency.conflict&&note===interpreted.currency.evidence))];
 if(filters.some(filter=>filter.type==='DATE_RANGE')&&!rules.timezone)notes.push('Date-range filters use the source calendar date because no business timezone is established.');
 if(currencyRawValues.length>1)notes.push('Currency totals are presented separately; amounts in different currencies are never added together.');
 if(currencyField&&currencyRawValues.includes(''))notes.push('Rows with missing currency values are excluded from monetary totals rather than combined with a known or unknown currency group.');
 if(!currencyField&&ambiguousCurrencyMapping)notes.push('A currency-like source field is unresolved or explicitly excluded; monetary totals are withheld rather than combined.');
 if(interpreted.currency.mode==='MULTI'&&!currencyField)notes.push('Multiple source currency codes were inferred, but no row-level currency field can partition the records; monetary measures are withheld rather than combined.');
 if(ambiguousCostCandidates.length)notes.push('One or more cost-category fields are ambiguous; total cost is not derived from an incomplete set of cost categories. Any directly supplied total cost and independently supported cost measures remain available.');
 if(ambiguousTaxShippingCandidates.length)notes.push('Tax or shipping fields are ambiguous; their amounts are not folded into gross or net revenue.');
 if(ambiguousRevenueAdjustmentCandidates.length)notes.push('Discount or refund fields are ambiguous; derived net/gross revenue and gross profit are withheld where those adjustments are required.');
 if(qualityStatus==='FAIL')notes.push('Shared dataset checks reported a quality issue. Finance applies field- and measure-specific safeguards so an unrelated issue does not suppress every financial measure.');
 if(unresolvedDuplicateRows)notes.push('Unresolved duplicate source rows remain. Only numeric source fields present on affected duplicate rows are withheld; independent financial measures remain available.');
 const outcomes:FinanceMetricOutcome[]=[];
 for(const group of selectedGroups){
  const cancellation=interpreted.cancellation;
  const cancellationFields=cancellation.statusFields?.length?cancellation.statusFields:cancellation.statusField?[cancellation.statusField]:[];
  const rows=group.rows.filter(row=>!cancellationFields.some(source=>cancellation.excludedStatuses.includes(String(row[source]??'').trim().toLowerCase()))),currency=group.currency;
  const groupOverrides:Record<string,FinanceFieldRole>={},groupOverrideSources:Record<string,'AUTO'|'USER'>={};
  for(const mapping of mappings){groupOverrides[mapping.sourceField]=mapping.canonicalConcept as FinanceFieldRole;groupOverrideSources[mapping.sourceField]=suppliedMappings.some(supplied=>supplied.sourceField===mapping.sourceField)?'USER':'AUTO';}
  const groupInterpreted=interpretFinance({...prepared,rows},groupOverrides,groupOverrideSources);
  const revenueBasis=groupInterpreted.revenueBasis;
  const repeatedFields=new Set<string>(),repeatedNotes:string[]=[];
  if(documentFields.length){
   for(const concept of monetaryConcepts){
    const source=measureField(concept);if(!source)continue;
    if(!isDocumentTotalField(source)){
     for(const keyField of documentFields){const byDocument=new Map<string,number[]>();for(const row of rows){const id=row[keyField],value=amount(row,source);if(!present(id)||value===null)continue;const key=String(id);byDocument.set(key,[...(byDocument.get(key)??[]),value]);}const repeated=[...byDocument.values()].some(values=>values.length>1&&values.every(value=>value===values[0]));if(repeated){repeatedFields.add(source);const note=source+' repeats identical values within document groups, but its field name does not establish whether the value is a document total or an equal row-level value; its additive total is withheld rather than guessed.';if(!repeatedNotes.includes(note))repeatedNotes.push(note);break;}}
     continue;
    }
    for(const keyField of documentFields){
     const byDocument=new Map<string,number[]>();
     for(const row of rows){const id=row[keyField],value=amount(row,source);if(!present(id)||value===null)continue;const key=String(id);byDocument.set(key,[...(byDocument.get(key)??[]),value]);}
     const count=[...byDocument.values()].filter(values=>values.length>1&&values.every(value=>value===values[0])).length;
     if(count){repeatedFields.add(source);repeatedNotes.push(source+' repeats the same value on multiple rows within '+count+' document group(s) keyed by '+keyField+'; this field is withheld from additive totals to prevent possible double-counting.');break;}
    }
   }
  }
  const groupNotes=[...notes,...repeatedNotes,groupInterpreted.rowGrain.evidence,...(groupInterpreted.currency.conflict?[groupInterpreted.currency.evidence]:[]),...(currencyField&&group.currencyRaw===''?['Currency values are missing for this group; monetary measures are unavailable for these rows.']:[])];
  const sum=(concepts:string[])=>{const source=measureField(...concepts);return source?{field:source,value:groupInterpreted.rowGrain.level==='UNKNOWN'||duplicateAffectedFields.has(source)||repeatedFields.has(source)?null:sumField(rows,source)}:null;};
  const issueFor=(measure:{field:string;value:number|null}|null,label:string,missing:string)=>{if(!measure)return missing;if(duplicateAffectedFields.has(measure.field))return 'Unresolved duplicate rows affect this source field; its additive total is withheld while independent measures remain available.';if(repeatedFields.has(measure.field))return label+' repeats identical values within documents or has an ambiguous repeated-document pattern; its additive total is withheld to prevent double-counting.';if(groupInterpreted.rowGrain.level==='UNKNOWN')return 'Finance could not establish the supplied row grain from the available complete fields; this additive measure cannot be aggregated safely.';if(measure.value===null)return label+' values are incomplete or invalid.';return '';};
  const recordedDirect=sum(['RECORDED_REVENUE']),genericRevenueDirect=sum(['REVENUE']);
  const recorded=recordedDirect?.value!==null&&recordedDirect?recordedDirect:genericRevenueDirect??recordedDirect;
  const revenueAlias=genericRevenueDirect?.value!==null&&genericRevenueDirect?genericRevenueDirect:recordedDirect??genericRevenueDirect;
  const grossDirect=sum(['GROSS_REVENUE','GROSS']);
  const netDirect=sum(['NET_REVENUE']);
  const discount=sum(['DISCOUNT']),refund=sum(['REFUND']),returnAmount=sum(['RETURN_AMOUNT']);
  const returnQuantityRaw=sum(['RETURN_QUANTITY']);
  const returnUnitRule=returnQuantityRaw?.field?rules.units?.[returnQuantityRaw.field]:undefined;
  const returnUnit=returnUnitRule?canonicalUnit(returnUnitRule):{label:'items',factor:1};
  const returnQuantity=returnQuantityRaw&&returnQuantityRaw.value!==null?{...returnQuantityRaw,value:rows.every(row=>{const value=amount(row,returnQuantityRaw.field);return value!==null&&value>=0;})&&Number.isFinite(returnQuantityRaw.value*returnUnit.factor)&&Math.abs(returnQuantityRaw.value*returnUnit.factor)<=Number.MAX_SAFE_INTEGER?returnQuantityRaw.value*returnUnit.factor:null}:returnQuantityRaw;
  const tax=sum(['TAX']),shipping=sum(['SHIPPING']);
  const cogs=sum(['COGS']),operating=sum(['OPERATING_EXPENSE']),otherCost=sum(['OTHER_COST']);
  const costDirect=sum(['COST']);
  const directTotalCost=sum(['TOTAL_COST']);
  const unitCostField=measureField('UNIT_COST'),quantityField=measureField('QUANTITY');
  const unitCostCanAggregate=Boolean(unitCostField&&quantityField&&groupInterpreted.rowGrain.level!=='UNKNOWN'&&!duplicateAffectedFields.has(unitCostField)&&!duplicateAffectedFields.has(quantityField)&&!repeatedFields.has(quantityField)&&rows.every(row=>{const unitCost=amount(row,unitCostField),quantity=amount(row,quantityField);return unitCost!==null&&quantity!==null&&unitCost>=0&&quantity>=0;}));
  const unitCostTotalValue=unitCostCanAggregate&&unitCostField&&quantityField?rows.reduce((total,row)=>total+(amount(row,unitCostField)??0)*(amount(row,quantityField)??0),0):null;
  const unitCostTotal=unitCostField&&quantityField&&unitCostTotalValue!==null?{field:unitCostField+', '+quantityField,value:Number.isFinite(unitCostTotalValue)?unitCostTotalValue:null}:null;
  const unresolvedAdjustmentAlignment=Boolean((discount&&revenueBasis.discountsAligned!==true)||(refund&&revenueBasis.refundsAligned!==true));
  const adjustmentMeasures=[...(discount&&revenueBasis.discountsAligned===true?[discount]:[]),...(refund&&revenueBasis.refundsAligned===true?[refund]:[])];
  if(interpreted.cancellation.excludedRows&&!groupNotes.includes(interpreted.cancellation.evidence))groupNotes.push(interpreted.cancellation.evidence);
  if(revenueBasis.refundRelationshipEvidence&&!groupNotes.includes(revenueBasis.refundRelationshipEvidence))groupNotes.push(revenueBasis.refundRelationshipEvidence);
  if(revenueBasis.evidence&&!groupNotes.includes(revenueBasis.evidence))groupNotes.push(revenueBasis.evidence);
  const adjustmentFields=adjustmentMeasures.map(measure=>measure.field);
  const adjustmentSignsSupported=adjustmentMeasures.length>0&&!unresolvedAdjustmentAlignment&&!ambiguousRevenueAdjustmentCandidates.length&&adjustmentMeasures.every(measure=>measure.value!==null&&rows.every(row=>amount(row,measure.field)!==null))&&adjustmentMeasures.every(measure=>{
   const values=rows.map(row=>amount(row,measure.field) as number);
   return values.every(value=>value>=0)||values.every(value=>value<=0);
  });
  const adjustmentNetEffect=adjustmentSignsSupported?adjustmentMeasures.reduce((total,measure)=>{
   const values=rows.map(row=>amount(row,measure.field) as number);
   const signed=values.every(value=>value<=0)?measure.value??0:-(measure.value??0);
   return total+signed;
  },0):null;
  const mixedAdjustmentSigns=adjustmentMeasures.some(measure=>{
   const values=rows.map(row=>amount(row,measure.field)).filter((value):value is number=>value!==null);
   return values.some(value=>value<0)&&values.some(value=>value>0);
  });
  if(mixedAdjustmentSigns&&!groupNotes.includes('Discount or refund fields contain mixed positive and negative signs; derived gross/net revenue is withheld because the sign convention is ambiguous.'))groupNotes.push('Discount or refund fields contain mixed positive and negative signs; derived gross/net revenue is withheld because the sign convention is ambiguous.');
  if(adjustmentMeasures.some(measure=>rows.some(row=>{const value=amount(row,measure.field);return value!==null&&value<0;}))&&!mixedAdjustmentSigns&&!groupNotes.includes('Negative discount/refund values are treated as already signed reductions when deriving revenue.'))groupNotes.push('Negative discount/refund values are treated as already signed reductions when deriving revenue.');
  const recordedAsGross=!ambiguousRevenueAdjustmentCandidates.length&&revenueBasis.recordedMatches==='GROSS'&&recorded?.value!==null&&recorded?recorded:null;
  const recordedAsNet=!ambiguousRevenueAdjustmentCandidates.length&&revenueBasis.recordedMatches==='NET'&&recorded?.value!==null&&recorded?recorded:null;
  const grossDerived=(!grossDirect||grossDirect.value===null)&&netDirect&&netDirect.value!==null&&adjustmentNetEffect!==null&&!unresolvedAdjustmentAlignment
   ?{field:[netDirect.field,...adjustmentFields].join(', '),value:netDirect.value-adjustmentNetEffect}:null;
  const grossRevenue=grossDirect?.value!==null&&grossDirect?grossDirect:recordedAsGross??grossDerived;
  const netDerived=(!netDirect||netDirect.value===null)&&grossDirect&&grossDirect.value!==null&&adjustmentNetEffect!==null&&!unresolvedAdjustmentAlignment
   ?{field:[grossDirect.field,...adjustmentFields].join(', '),value:grossDirect.value+adjustmentNetEffect}:null;
  const netRevenue=netDirect?.value!==null&&netDirect?netDirect:recordedAsNet??netDerived;
  const cogsOrUnitCost=cogs?.value!==null&&cogs?cogs:unitCostTotal??cogs;
  const costPrimaryField=cogs?.value!==null&&cogs?cogs.field:unitCostTotal?unitCostField:null;
  const unitCostIncomplete=Boolean(unitCostField&&(!cogs||cogs.value===null)&&(!unitCostTotal||unitCostTotal.value===null));
  if(unitCostField&&((costDirect?.value!==null&&costDirect)||(cogs?.value!==null&&cogs))&&!groupNotes.includes('Unit cost was not added separately because a direct cost/COGS measure is already available; this avoids double counting.'))groupNotes.push('Unit cost was not added separately because a direct cost/COGS measure is already available; this avoids double counting.');
  if(unitCostField&&unitCostIncomplete&&!groupNotes.includes('A unit-cost field was identified, but complete quantity and row-grain evidence are not available; it is not multiplied into total cost.'))groupNotes.push('A unit-cost field was identified, but complete quantity and row-grain evidence are not available; it is not multiplied into total cost.');
  const costParts=[cogsOrUnitCost,operating,otherCost].filter((part):part is {field:string;value:number|null}=>Boolean(part));
  const presentCostFields=[costPrimaryField,measureField('OPERATING_EXPENSE'),measureField('OTHER_COST')].filter((source):source is string=>Boolean(source));
  const totalCostFromCategories=!ambiguousCostCandidates.length&&!unitCostIncomplete&&presentCostFields.length>0&&costParts.length===presentCostFields.length&&costParts.every(part=>part.value!==null)
   ?{field:costParts.map(part=>part.field).join(', '),value:costParts.reduce((total,part)=>total+(part.value??0),0)}:null;
  const hasClassifiedCostFields=Boolean(directTotalCost?.field||cogs?.field||unitCostField||operating?.field||otherCost?.field);
  const totalCost=directTotalCost?.value!==null&&directTotalCost?directTotalCost:hasClassifiedCostFields?totalCostFromCategories:ambiguousCostCandidates.length?null:costDirect;
  if(costDirect&&hasClassifiedCostFields&&!groupNotes.includes('A generic recorded-cost field coexists with separately classified cost categories; it is kept as its own measure and excluded from total cost to avoid possible double-counting.'))groupNotes.push('A generic recorded-cost field coexists with separately classified cost categories; it is kept as its own measure and excluded from total cost to avoid possible double-counting.');
  const hasRevenueAdjustments=Boolean(discount?.field||refund?.field||ambiguousRevenueAdjustmentCandidates.length);
  const supportedRevenueBasis=netRevenue?.value!==null&&netRevenue?netRevenue:!hasRevenueAdjustments?grossRevenue:null;
  const taxFieldAmbiguous=ambiguousTaxShippingCandidates.some(item=>item.alternatives.includes('TAX'));
  const recordedTaxTreatmentSupported=!taxFieldAmbiguous&&(!tax?.field||Boolean(tax&&tax.value===0&&revenueBasis.taxAligned===true)||revenueBasis.taxIncluded===false||Boolean(revenueBasis.taxIncluded===true&&revenueBasis.taxAligned===true&&tax?.value!==null));
  const recordedProfitRevenue=recorded?.value!==null&&recorded&&recordedTaxTreatmentSupported
   ?{field:recorded.field+(revenueBasis.taxIncluded===true&&tax?.field?', '+tax.field:''),value:recorded.value-(revenueBasis.taxIncluded===true?(tax?.value??0):0)}
   :null;
  const revenueBasisUsesRecorded=Boolean(supportedRevenueBasis&&recorded&&supportedRevenueBasis.field.split(', ').includes(recorded.field));
  const grossProfitRevenueBasis=supportedRevenueBasis?.value!==null&&supportedRevenueBasis&&recordedTaxTreatmentSupported
   ?revenueBasisUsesRecorded?recordedProfitRevenue:supportedRevenueBasis
   :null;
  const profitRevenueBasis=grossProfitRevenueBasis??recordedProfitRevenue;
  if(revenueBasis.shippingIncluded===true&&!groupNotes.includes('Recorded revenue includes shipping; shipping remains part of the source-reported revenue measure and is not subtracted without a separate accounting basis.'))groupNotes.push('Recorded revenue includes shipping; shipping remains part of the source-reported revenue measure and is not subtracted without a separate accounting basis.');
  const dateFilter=filters.find(filter=>filter.type==='DATE_RANGE');
  const period=dateFilter?.type==='DATE_RANGE'&&dateFilter.end?{start:dateFilter.value,end:dateFilter.end}:null;
  const lineage=(sources:(string|null|undefined)[],unit?:string)=>({datasetVersionId:versionId,...(unit?{unit}:{}),fields:[...new Set(sources.filter((value):value is string=>Boolean(value)).flatMap(value=>value.split(', ')))],rowCount:rows.length,period,currency,definitionVersion:'finance-independent-v2',filters});
  const emit=(key:string,value:number|null,sourceFields:(string|null|undefined)[],reason:string|null,format?:'COUNT'|'CURRENCY'|'PERCENT',unit?:string)=>{
   const definition={...financeDefinition(key),...(format?{format}: {})};
   const currencyRequired=definition.format==='CURRENCY';
   const blockedByCurrency=currencyRequired&&(currencyBlocked||groupInterpreted.currency.conflict===true||Boolean(currencyField&&group.currencyRaw===''));
   const outcomeValue=blockedByCurrency?null:value;
   const outcomeReason=blockedByCurrency?'Currency evidence is ambiguous or incomplete; this monetary measure is withheld without blocking independent count measures.':reason;
   const warnings=[...groupNotes,...(blockedByCurrency?['Currency evidence is insufficient for monetary aggregation; non-monetary measures remain available.']:[])];
   outcomes.push({key:definition.key,status:outcomeValue!==null&&Number.isFinite(outcomeValue)?'READY':'UNAVAILABLE',value:outcomeValue!==null&&Number.isFinite(outcomeValue)?outcomeValue:null,reason:outcomeValue!==null&&Number.isFinite(outcomeValue)?null:outcomeReason??'The supplied data does not support this measure independently.',definition,lineage:lineage(sourceFields,unit),...(group.currencyRaw&&!currency?{currencyLabel:group.currencyRaw}:{}),evidence:[...interpreted.fields.filter(item=>item.role&&sourceFields.filter((source):source is string=>Boolean(source)).some(source=>source.split(', ').includes(item.sourceField))).flatMap(item=>item.evidence),currency?'Currency group: '+currency+'.':group.currencyRaw?'Currency group has missing or unrecognized currency values.':'Currency not established; amount is not assigned a currency.'],warnings});
  };
  emit('RECORDED_REVENUE',recorded?.value??null,[recorded?.field],issueFor(recorded,'Recorded revenue','No unique recorded-revenue field was identified.'));
  emit('REVENUE',revenueAlias?.value??null,[revenueAlias?.field],issueFor(revenueAlias,'Revenue','No unique revenue field was identified.'));
  emit('GROSS_REVENUE',grossRevenue?.value??null,[grossRevenue?.field],issueFor(grossRevenue,'Gross revenue','Gross revenue was not supplied and could not be safely derived.'));
  emit('NET_REVENUE',netRevenue?.value??null,[netRevenue?.field],issueFor(netRevenue,'Net revenue','Net revenue was not supplied as a distinct source measure.'));
  emit('DISCOUNTS',discount?.value??null,[discount?.field],issueFor(discount,'Discount','No separate discount amount was supplied.'));
  emit('REFUNDS',refund?.value??null,[refund?.field],issueFor(refund,'Refund','No separate refund amount was supplied.'));
  const usableReturnAmount=returnAmount?.value!==null&&returnAmount&&revenueBasis.returnAmountAligned===true?returnAmount:null;
  const usableReturnQuantity=returnQuantity?.value!==null&&returnQuantity&&revenueBasis.returnQuantityAligned===true?returnQuantity:null;
  const returnsMeasure=usableReturnAmount??usableReturnQuantity;
  const returnsValue=returnsMeasure?.value??null;
  const returnsField=returnsMeasure?.field;
  const returnsReason=returnsValue!==null?'':returnAmount||returnQuantity?'Return amounts or quantities are present but cannot be safely aggregated at an established row grain.':'No return amount or returned quantity was supplied.';
  emit('RETURNS',returnsValue,[returnsField],returnsReason,usableReturnAmount?'CURRENCY':usableReturnQuantity?'COUNT':'CURRENCY',usableReturnQuantity?returnUnit.label:undefined);
  emit('TAX',tax?.value??null,[tax?.field],issueFor(tax,'Tax','No separate tax amount was supplied.'));
  emit('SHIPPING',shipping?.value??null,[shipping?.field],issueFor(shipping,'Shipping','No separate shipping amount was supplied.'));
  emit('COGS',cogs?.value??null,[cogs?.field],issueFor(cogs,'COGS','COGS was not separately identified.'));
  emit('COST',costDirect?.value??null,[costDirect?.field],issueFor(costDirect,'Recorded cost','No direct total-cost field was supplied.'));
  emit('TOTAL_COST',totalCost?.value??null,[totalCost?.field],totalCost?'':issueFor(directTotalCost??costDirect,'Total cost','Total cost could not be established from a direct total or complete non-overlapping cost categories.'));
  emit('OPERATING_EXPENSES',operating?.value??null,[operating?.field],issueFor(operating,'Operating expenses','No separate operating-expense field was supplied.'));
  emit('OTHER_COST',otherCost?.value??null,[otherCost?.field],issueFor(otherCost,'Other cost','No other identifiable cost category was supplied.'));
  const grossProfit=grossProfitRevenueBasis&&cogs&&grossProfitRevenueBasis.value!==null&&cogs.value!==null?grossProfitRevenueBasis.value-cogs.value:null;
  emit('GROSS_PROFIT',grossProfit,[grossProfitRevenueBasis?.field,cogs?.field],grossProfit!==null?'':'Gross profit requires a supported gross/net revenue basis (including established tax treatment) and separately identified COGS.');
  emit('GROSS_MARGIN',grossProfit!==null&&grossProfitRevenueBasis?.value?grossProfit/grossProfitRevenueBasis.value:null,[grossProfitRevenueBasis?.field,cogs?.field],grossProfit!==null&&grossProfitRevenueBasis?.value?'':'Gross margin requires supported gross profit and a non-zero matching revenue basis.');
  const operatingProfit=grossProfit!==null&&operating?.value!==null&&operating?grossProfit-operating.value:null;
  emit('OPERATING_PROFIT',operatingProfit,[grossProfitRevenueBasis?.field,cogs?.field,operating?.field],operatingProfit!==null?'':'Operating profit requires gross profit and separately identified operating expenses.');
  const profitRevenue=profitRevenueBasis;
  const profitCost=totalCost?.value!==null&&totalCost?totalCost:!hasClassifiedCostFields&&!ambiguousCostCandidates.length?costDirect:null;
  const profit=profitRevenue?.value!==null&&profitRevenue&&profitCost?.value!==null&&profitCost?profitRevenue.value-profitCost.value:null;
  emit('PROFIT',profit,[profitRevenue?.field,profitCost?.field],profit!==null?'':'Profit using recorded costs requires a supported revenue measure with established tax treatment and a compatible recorded-cost measure.');
 }
 if(!selectedGroups.length){
  const unavailableReason=ambiguousCurrencyMapping?'Currency field mapping is unresolved or excluded; monetary totals are withheld rather than combined.':interpreted.currency.mode==='MULTI'&&!currencyField?'Multiple source currencies were inferred but no row-level currency field can partition the records; monetary totals are withheld.':currencyField&&currencyRawValues.length>0&&currencyRawValues.every(value=>!value)?'All rows have missing currency values; monetary totals are withheld.':'No rows match the selected filters.';
  for(const definition of FINANCE_METRIC_DEFINITIONS)outcomes.push({key:definition.key,status:'UNAVAILABLE',value:null,reason:unavailableReason,definition,lineage:{datasetVersionId:versionId,fields:[],rowCount:0,period:null,currency:null,definitionVersion:'finance-independent-v2',filters},evidence:[],warnings:notes});
 }
 return outcomes;
}

/** Recalculate both comparison periods using the same independent Finance definitions. */
export function calculateFinanceAnalysis(prepared:DashboardPreparedData,versionId:string,confirmationInput:unknown,qualityStatus:'PASS'|'FAIL',query:AnalysisQuery){
 const raw=confirmationInput&&typeof confirmationInput==='object'?confirmationInput as {confirmedMappings?:unknown;metricRules?:unknown}:{};
 const confirmation=financeAnalysisConfirmationSchema.parse({confirmedMappings:raw.confirmedMappings??[],metricRules:raw.metricRules??{versionId}});
 const periods=analysisComparisonPeriods(query),currentQuery:AnalysisQuery={...query,filters:effectiveAnalysisFilters(query,periods)};
 const outcomes=calculateFinanceMetrics(prepared,versionId,confirmation,qualityStatus,currentQuery);
 const notes=[...new Set(outcomes.flatMap(metric=>[...(metric.notes??[]),...(metric.warnings??[]),...(metric.evidence??[])]).map(note=>note.trim()).filter(Boolean))];
 if(!periods)return {outcomes,notes,comparison:null,comparisonPeriods:undefined as undefined};
 const date=currentQuery.filters.find(filter=>filter.type==='DATE_RANGE');if(!date||!date.end)throw Error('COMPARISON_REQUIRES_ONE_DATE_RANGE');
 const previousQuery:AnalysisQuery={filters:currentQuery.filters.map(filter=>filter===date?{...filter,value:periods.previous.start,end:periods.previous.end}:filter),compare:false};
 const previous=calculateFinanceMetrics(prepared,versionId,confirmation,qualityStatus,previousQuery);
 const comparison=Object.fromEntries(outcomes.map(metric=>{
  const prior=previous.find(item=>item.key===metric.key&&item.lineage.currency===metric.lineage.currency&&item.currencyLabel===metric.currencyLabel);
  const currentValue=metric.status==='READY'?metric.value:null,previousValue=prior?.status==='READY'?prior.value:null;
  const currencyKey=metric.lineage.currency??metric.currencyLabel;
  return [metric.key+(currencyKey?'_'+currencyKey:''),{current:currentValue,previous:previousValue,...(currentValue!==null&&previousValue!==null?{absolute:currentValue-previousValue,percentage:previousValue===0?null:(currentValue-previousValue)/Math.abs(previousValue)}:{absolute:null,percentage:null})}];
 }));
 return {outcomes,notes,comparison,comparisonPeriods:periods};
}
export function calculateFinanceFromContract(contract:FinanceCalculationContract):FinanceMetricOutcome[]{
 const parsed=financeAnalysisConfirmationSchema.safeParse(contract.confirmation);
 if(!parsed.success||parsed.data.metricRules.versionId!==contract.versionId)throw Error('INVALID_FINANCE_CONTRACT');
 return calculateFinanceMetrics(contract.prepared,contract.versionId,parsed.data,contract.qualityStatus,contract.query);
}
