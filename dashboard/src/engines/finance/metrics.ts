import type {DashboardPreparedData,DashboardRow} from '../ingestion/ingest';
import type {AnalysisQuery} from '../analysis/query-contracts';
import type {FinanceCalculationContract} from './contracts';
import {financeAnalysisConfirmationSchema} from './contracts';
import type {MetricOutcome,MetricMapping} from '../metrics/metric-engine';
export type FinanceMetricOutcome=MetricOutcome&{evidence:string[];warnings:string[]};
import {FINANCE_METRIC_DEFINITIONS} from './metric-definitions';
import {dashboardBusinessDay} from '../metrics/business-period';
import {analysisComparisonPeriods,effectiveAnalysisFilters} from '../analysis/query-contracts';
const amount=(row:DashboardRow,field:string)=>typeof row[field]==='number'&&Number.isFinite(row[field])?row[field] as number:null;
export function calculateFinanceMetrics(prepared:DashboardPreparedData,versionId:string,confirmationInput:unknown,qualityStatus:'PASS'|'FAIL'='PASS',query:AnalysisQuery={filters:[],compare:false}):FinanceMetricOutcome[]{
 const raw=confirmationInput&&typeof confirmationInput==='object'?confirmationInput as {confirmedMappings?:unknown;metricRules?:unknown}:{};
 const confirmation=financeAnalysisConfirmationSchema.parse({confirmedMappings:raw.confirmedMappings,metricRules:raw.metricRules});
 const mappings:MetricMapping[]=confirmation.confirmedMappings.map(m=>({sourceField:m.sourceField,canonicalConcept:m.canonicalConcept,status:'CONFIRMED',role:m.canonicalConcept==='IGNORE'?'IGNORE':'MEASURE'}));
 const rules=confirmation.metricRules,names=new Set(prepared.columns.map(c=>c.name));
 const field=(concept:string)=>{const found=mappings.filter(m=>m.canonicalConcept===concept&&m.role!=='IGNORE'&&names.has(m.sourceField));return found.length===1?found[0].sourceField:null;};
 const mappingAmbiguity=(concepts:string[])=>{const duplicates=concepts.filter(concept=>mappings.filter(m=>m.canonicalConcept===concept&&m.role!=='IGNORE'&&names.has(m.sourceField)).length>1);return duplicates.length?'More than one Finance field is confirmed for '+duplicates.join(', ')+'. Correct the field interpretations so each calculation uses one source field.':null;};
 const staleMappingIssue=(concepts:string[])=>{const stale=confirmation.confirmedMappings.filter(mapping=>concepts.includes(mapping.canonicalConcept)&&!names.has(mapping.sourceField));return stale.length?'Confirmed Finance fields are missing from this dataset version: '+stale.map(mapping=>mapping.sourceField).join(', ')+'. Reinterpret the current dataset version.':null;};
 const netRevenueField=field('REVENUE'),grossRevenueField=field('GROSS');
 const revenueField=rules.revenueBasis==='GROSS'?grossRevenueField:rules.revenueBasis==='NET'?netRevenueField:(netRevenueField??grossRevenueField);
 const costField=field('COST'),refundField=field('REFUND'),discountField=field('DISCOUNT'),taxField=field('TAX'),shippingField=field('SHIPPING'),returnField=field('RETURN_QUANTITY'),quantityField=field('QUANTITY'),currencyField=field('CURRENCY'),statusField=field('STATUS');
 const currency=rules.currencyMode==='SINGLE'&&typeof rules.currency==='string'?rules.currency.trim().toUpperCase():null,filters=query.filters??[];
 const unitLabels=new Map<string,string>();let unitError:{message:string}|null=null;
 const unitFactors:Record<string,{label:string;factor:number}>={ITEM:{label:'items',factor:1},CASE:{label:'cases',factor:1},KG:{label:'kg',factor:1},G:{label:'kg',factor:0.001},LB:{label:'kg',factor:0.45359237},OZ:{label:'kg',factor:0.028349523125},LITRE:{label:'litres',factor:1},ML:{label:'litres',factor:0.001},HOUR:{label:'hours',factor:1},MINUTE:{label:'hours',factor:1/60},SECOND:{label:'hours',factor:1/3600},METRE:{label:'metres',factor:1},CM:{label:'metres',factor:0.01}};
 const unitRows=prepared.rows.map(row=>({...row}));
 for(const [sourceField,rule] of Object.entries(rules.units??{})){
  const mapping=mappings.find(item=>item.sourceField===sourceField),concept=mapping?.canonicalConcept;
  if(!mapping||mapping.role==='IGNORE')continue;
  if(!['QUANTITY','RETURN_QUANTITY'].includes(concept??'')){if(['REVENUE','GROSS','COST','REFUND','DISCOUNT','TAX','SHIPPING','CURRENCY','STATUS','ORDER','INVOICE','LINE_ITEM','CUSTOMER','PRODUCT','TIME','CATEGORY','GEOGRAPHY','IDENTIFIER'].includes(concept??''))unitError??={message:'A Finance monetary or identifier field has an incompatible quantity-unit rule.'};continue;}
  const base=unitFactors[rule.unit];if(!base){unitError??={message:'Finance contains an unsupported quantity unit.'};continue;}
  const factor=rule.unit==='CASE'&&rule.itemsPerCase?rule.itemsPerCase:base.factor,label=rule.unit==='CASE'&&rule.itemsPerCase?'items':base.label;
  const previous=unitLabels.get(concept);if(previous&&previous!==label)unitError??={message:'Sold and returned quantities use incompatible units.'};unitLabels.set(concept,label);
  for(const row of unitRows){const value=row[sourceField];if(typeof value!=='number'||!Number.isFinite(value)||value<0){unitError??={message:'Finance quantity values must be complete, finite and nonnegative.'};continue;}const converted=value*factor;if(!Number.isFinite(converted)||Math.abs(converted)>Number.MAX_SAFE_INTEGER)unitError??={message:'Finance quantity conversion exceeds the supported numeric range.'};else row[sourceField]=converted;}
 }
 if(quantityField&&returnField&&(unitLabels.get('QUANTITY')??'items')!==(unitLabels.get('RETURN_QUANTITY')??'items'))unitError??={message:'Sold and returned quantities use incompatible units.'};
 const rows=unitRows.filter(row=>filters.every(filter=>{
  if(filter.type==='MISSING')return row[filter.field]===null||row[filter.field]===undefined;
  if(filter.type==='CATEGORY')return row[filter.field]!==null&&row[filter.field]!==undefined&&String(row[filter.field])===filter.value;
  if(filter.type==='DATE_RANGE'){if(!rules.timezone||!filter.end)return false;const day=dashboardBusinessDay(row[filter.field],rules.timezone);return Boolean(day&&day>=filter.value&&day<=filter.end);}
  return true;
 }));
 const periodFilter=filters.find(filter=>filter.type==='DATE_RANGE');
 const period=periodFilter?.type==='DATE_RANGE'&&periodFilter.end?{start:periodFilter.value,end:periodFilter.end}:null;
 const baseLineage={datasetVersionId:versionId,fields:[] as string[],rowCount:rows.length,period,currency,definitionVersion:'finance-v1',filters};
 const evidence=[`Finance calculation version finance-v1; revenue basis: ${rules.revenueBasis}; cost basis: ${rules.costBasis}.`,...confirmation.confirmedMappings.filter(mapping=>['REVENUE','GROSS','COST','REFUND','DISCOUNT','TAX','SHIPPING','RETURN_QUANTITY','CURRENCY','STATUS','ORDER','INVOICE','LINE_ITEM','IDENTIFIER'].includes(mapping.canonicalConcept)).map(mapping=>`Finance-confirmed ${mapping.canonicalConcept.toLowerCase().replaceAll('_',' ')} field: ${mapping.sourceField}.`)];
 if(currency)evidence.push('Confirmed reporting currency: '+currency+'.');
 for(const [concept,label] of unitLabels)evidence.push('Finance '+concept.toLowerCase().replaceAll('_',' ')+' values normalized to '+label+'.');
 evidence.push('Finance row grain: '+rules.grain+'.');
 if(refundField)evidence.push('Refund treatment: '+(rules.refundsIncluded===true?'already included in recorded revenue':rules.refundsIncluded===false?'separate refund amounts deducted from recorded revenue':'unconfirmed')+'.');
 if(discountField)evidence.push('Discount treatment: '+(rules.discountsIncluded===true?'already included in recorded revenue':rules.discountsIncluded===false?'separate discount amounts deducted from recorded revenue':'unconfirmed')+'.');
 if(taxField)evidence.push('Tax treatment: '+(rules.taxIncluded===true?'included in recorded revenue and removed for net revenue':rules.taxIncluded===false?'excluded from recorded revenue':'unconfirmed')+'.');
 if(shippingField)evidence.push('Shipping treatment: '+(rules.shippingIncluded===true?'included in recorded revenue and removed for net revenue':rules.shippingIncluded===false?'excluded from recorded revenue':'unconfirmed')+'.');
 if(returnField)evidence.push('Return treatment: '+String(rules.returnTreatment)+'.');
 if(statusField)evidence.push('Cancellation treatment: '+String(rules.cancellationTreatment)+'.');
 const statusValues=statusField?rows.map(r=>String(r[statusField]??'').trim().toUpperCase()):[];
 const validStatuses=new Set(['CANCELLED','CANCELED','VOID','VOIDED','COMPLETE','COMPLETED','PAID','FULFILLED','SHIPPED','PROCESSING','PENDING','OPEN']);
 let cancellationError:string|null=null;
 if(statusField&&rules.cancellationTreatment==='UNKNOWN')cancellationError='Confirm whether cancelled records are already excluded.';
 if(rules.cancellationTreatment==='EXCLUDE_ROWS'&&(!statusField||!statusValues.every(v=>validStatuses.has(v))))cancellationError='Excluding cancellations requires one complete status field with recognized values.';
 const activeRows=rules.cancellationTreatment==='EXCLUDE_ROWS'&&!cancellationError?rows.filter((_,i)=>!['CANCELLED','CANCELED','VOID','VOIDED'].includes(statusValues[i])):rows;
 const unique=(source:string|null)=>Boolean(source&&activeRows.length>0&&activeRows.every(r=>r[source]!==null&&r[source]!==undefined&&String(r[source]).trim()!=='')&&new Set(activeRows.map(r=>String(r[source]))).size===activeRows.length);
 let grainError:string|null=null;
 if(['ORDER','INVOICE','TRANSACTION'].includes(rules.grain)){const identity=rules.grain==='ORDER'?field('ORDER'):rules.grain==='INVOICE'?field('INVOICE'):field('IDENTIFIER');if(!unique(identity))grainError='The confirmed '+rules.grain.toLowerCase()+' grain requires one complete, unique identifier.';}
 if(['ORDER_ITEM','INVOICE_ITEM'].includes(rules.grain)){
  const document=rules.grain==='ORDER_ITEM'?field('ORDER'):field('INVOICE'),line=field('LINE_ITEM');
  if(!document||!line||!activeRows.every(r=>r[document]!==null&&r[document]!==undefined&&r[line]!==null&&r[line]!==undefined)||new Set(activeRows.map(r=>JSON.stringify([r[document!],r[line!]]))).size!==activeRows.length)grainError='Line-item grain requires complete, unique document and line-item identifiers.';
  else if(rules.rowAmountsConfirmed!==true)grainError='Confirm that monetary amounts are line-level values, not repeated document totals.';
 }
 if(rules.rowAmountsConfirmed!==true)grainError??='Confirm that each recorded monetary amount is valid once at the selected row grain.';
 const sum=(source:string|null)=>{if(!source||!activeRows.length)return null;let total=0;for(const row of activeRows){const value=amount(row,source);if(value===null)return null;total+=value;}return Number.isFinite(total)?total:null;};
 let revenue:number|null=sum(revenueField),cost:number|null=sum(costField),revenueIssue:string|null=null;
 if(qualityStatus!=='PASS')revenueIssue='Data-quality checks failed.';
 else if(staleMappingIssue(['REVENUE','GROSS','REFUND','DISCOUNT','TAX','SHIPPING','RETURN_QUANTITY','CURRENCY','STATUS','ORDER','INVOICE','LINE_ITEM','IDENTIFIER']))revenueIssue=staleMappingIssue(['REVENUE','GROSS','REFUND','DISCOUNT','TAX','SHIPPING','RETURN_QUANTITY','CURRENCY','STATUS','ORDER','INVOICE','LINE_ITEM','IDENTIFIER']);
 else if(mappingAmbiguity(['REVENUE','GROSS','REFUND','DISCOUNT','TAX','SHIPPING','RETURN_QUANTITY','CURRENCY','STATUS']))revenueIssue=mappingAmbiguity(['REVENUE','GROSS','REFUND','DISCOUNT','TAX','SHIPPING','RETURN_QUANTITY','CURRENCY','STATUS']);
 else if(rules.revenueBasis==='NET'&&!netRevenueField&&grossRevenueField)revenueIssue='The source field is identified as gross revenue. Correct its Finance interpretation or confirm a net revenue field.';
 else if(rules.revenueBasis==='GROSS'&&!grossRevenueField&&netRevenueField)revenueIssue='The source field is identified as net revenue. Correct its Finance interpretation or confirm a gross revenue field.';
 else if(!revenueField)revenueIssue='A unique Finance-confirmed revenue field is required.';
 else if(revenue===null)revenueIssue='Revenue values are incomplete, invalid, or no rows match the selected filters.';
 else if(!['NET','GROSS'].includes(String(rules.revenueBasis)))revenueIssue='Confirm whether the recorded revenue is net or gross.';
 else if(refundField&&typeof rules.refundsIncluded!=='boolean'||discountField&&typeof rules.discountsIncluded!=='boolean'||taxField&&typeof rules.taxIncluded!=='boolean'||shippingField&&typeof rules.shippingIncluded!=='boolean')revenueIssue='Confirm how the supplied refund, discount, tax and shipping fields are represented in recorded revenue.';
 else if(returnField&&!['ALREADY_NETTED','DEDUCT_RETURNED_UNITS'].includes(String(rules.returnTreatment)))revenueIssue='Confirm how returned quantities are represented.';
 else if(returnField&&rules.returnTreatment==='DEDUCT_RETURNED_UNITS'&&(!refundField||rules.refundsIncluded!==false))revenueIssue='Deducting returned units from revenue requires separate confirmed refund amounts that are not already included in recorded revenue.';
 else if(cancellationError)revenueIssue=cancellationError;
 else if(grainError)revenueIssue=grainError;
 else if(unitError)revenueIssue=unitError.message;
 else if(currencyField&&activeRows.some(row=>String(row[currencyField]??'').trim().toUpperCase()!==currency))revenueIssue='Source rows contain currencies that do not match the confirmed Finance reporting currency.';
 else if(rules.currencyMode!=='SINGLE'||!currency)revenueIssue='A single confirmed reporting currency is required.';
 if(revenue!==null&&!revenueIssue){
  if(refundField&&rules.refundsIncluded===false){const values=activeRows.map(row=>amount(row,refundField));if(values.some(value=>value===null||value<0))revenueIssue='Refund values must be complete, valid and nonnegative.';else{revenue-=values.reduce<number>((total,value)=>total+(value??0),0);evidence.push('Separate refunds deducted once from recorded revenue.');}}
  if(discountField&&rules.discountsIncluded===false){const values=activeRows.map(row=>amount(row,discountField));if(values.some(value=>value===null||value<0))revenueIssue='Discount values must be complete, valid and nonnegative.';else{revenue-=values.reduce<number>((total,value)=>total+(value??0),0);evidence.push('Separate discounts deducted once from recorded revenue.');}}
  if(taxField&&rules.taxIncluded===true){const values=activeRows.map(row=>amount(row,taxField));if(values.some(value=>value===null||value<0))revenueIssue='Tax values must be complete, valid and nonnegative.';else{revenue-=values.reduce<number>((total,value)=>total+(value??0),0);evidence.push('Included tax deducted once from recorded revenue.');}}
  if(shippingField&&rules.shippingIncluded===true){const values=activeRows.map(row=>amount(row,shippingField));if(values.some(value=>value===null||value<0))revenueIssue='Shipping values must be complete, valid and nonnegative.';else{revenue-=values.reduce<number>((total,value)=>total+(value??0),0);evidence.push('Included shipping charges deducted once from recorded revenue.');}}
 }
 const costIssue=staleMappingIssue(['COST','CURRENCY','STATUS','RETURN_QUANTITY','ORDER','INVOICE','LINE_ITEM','IDENTIFIER'])??mappingAmbiguity(['COST','CURRENCY','STATUS','RETURN_QUANTITY'])??(!costField?'A unique Finance-confirmed cost field is required.':qualityStatus!=='PASS'?'Data-quality checks failed.':unitError?unitError.message:currencyField&&activeRows.some(row=>String(row[currencyField]??'').trim().toUpperCase()!==currency)?'Source rows contain currencies that do not match the confirmed Finance reporting currency.':cost===null?'Cost values are incomplete, invalid, or no rows match the selected filters.':rules.costBasis!=='COGS'?'Confirm that the cost field represents cost of goods sold.':returnField&&rules.returnTreatment==='DEDUCT_RETURNED_UNITS'?'Deducting returned units from COGS requires confirmed returned-cost amounts.':cancellationError??grainError??(rules.currencyMode!=='SINGLE'||!currency?'A single confirmed reporting currency is required.':null);
 return FINANCE_METRIC_DEFINITIONS.map(definition=>{
  const fields=(definition.key==='REVENUE'?[revenueField,refundField,discountField,taxField,shippingField,returnField,statusField,currencyField]:definition.key==='COST'?[costField,statusField,currencyField]:[revenueField,costField,refundField,discountField,taxField,shippingField,statusField,currencyField]).filter((v):v is string=>Boolean(v));
  const lineage={...baseLineage,fields,rowCount:activeRows.length};
  const warnings:string[]=[];
  const unavailable=(reason:string,status:'NEEDS_CONFIRMATION'|'UNAVAILABLE'='NEEDS_CONFIRMATION'):FinanceMetricOutcome=>({key:definition.key,status,value:null,reason,definition,lineage,evidence:[...evidence],warnings:[reason]});
  if(qualityStatus!=='PASS')return unavailable('Data-quality checks failed.','UNAVAILABLE');
  if(definition.key==='REVENUE')return revenueIssue?unavailable(revenueIssue):{key:definition.key,status:'READY',value:revenue!,reason:null,definition,lineage,evidence:[...evidence],warnings};
  if(definition.key==='COST')return costIssue?unavailable(costIssue):{key:definition.key,status:'READY',value:cost!,reason:null,definition,lineage,evidence:[...evidence],warnings};
  if(revenueIssue)return unavailable(revenueIssue);
  if(costIssue)return unavailable(costIssue);
  if(revenue===null||cost===null)return unavailable('Revenue and cost contain missing or invalid amounts.','UNAVAILABLE');
  if(revenue===0&&definition.key==='GROSS_MARGIN')return unavailable('Gross margin is undefined when revenue is zero.','UNAVAILABLE');
  const profit=revenue-cost,value=definition.key==='PROFIT'?profit:profit/revenue;
  return Number.isFinite(value)?{key:definition.key,status:'READY',value,reason:null,definition,lineage,evidence:[...evidence],warnings}:unavailable('Finance calculation produced a non-finite result.','UNAVAILABLE');
 });
}


/** Finance-owned comparison: both periods are recalculated from source rows with
 * identical non-date filters and the same confirmed Finance assumptions. */
export function calculateFinanceAnalysis(
 prepared:DashboardPreparedData,versionId:string,confirmationInput:unknown,
 qualityStatus:'PASS'|'FAIL',query:AnalysisQuery
){
 const raw=confirmationInput&&typeof confirmationInput==='object'?confirmationInput as {confirmedMappings?:unknown;metricRules?:unknown}:{};
 const confirmation=financeAnalysisConfirmationSchema.parse({confirmedMappings:raw.confirmedMappings,metricRules:raw.metricRules});
 const periods=analysisComparisonPeriods(query);
 const currentQuery:AnalysisQuery={...query,filters:effectiveAnalysisFilters(query,periods)};
 const outcomes=calculateFinanceMetrics(prepared,versionId,confirmation,qualityStatus,currentQuery);
 if(!periods)return {outcomes,comparison:null,comparisonPeriods:undefined as undefined};
 const date=currentQuery.filters.find(filter=>filter.type==='DATE_RANGE');
 if(!date||!date.end)throw Error('COMPARISON_REQUIRES_ONE_DATE_RANGE');
 const previousQuery:AnalysisQuery={filters:currentQuery.filters.map(filter=>filter===date?{...filter,value:periods.previous.start,end:periods.previous.end}:filter),compare:false};
 const previous=calculateFinanceMetrics(prepared,versionId,confirmation,qualityStatus,previousQuery);
 const comparison=Object.fromEntries(outcomes.map(metric=>{
  const prior=previous.find(item=>item.key===metric.key);
  const currentValue=metric.status==='READY'?metric.value:null;
  const previousValue=prior?.status==='READY'?prior.value:null;
  return [metric.key,{current:currentValue,previous:previousValue,...(currentValue!==null&&previousValue!==null?{absolute:currentValue-previousValue,percentage:previousValue===0?null:(currentValue-previousValue)/Math.abs(previousValue)}:{absolute:null,percentage:null})}];
 }));
 return {outcomes,comparison,comparisonPeriods:periods};
}

/** Domain entry point: validates Finance policy before invoking the Finance calculator. */
export function calculateFinanceFromContract(contract:FinanceCalculationContract):FinanceMetricOutcome[]{
 const parsed=financeAnalysisConfirmationSchema.safeParse(contract.confirmation);
 if(!parsed.success||parsed.data.metricRules.versionId!==contract.versionId)throw Error("INVALID_FINANCE_CONTRACT");
 return calculateFinanceMetrics(contract.prepared,contract.versionId,parsed.data,contract.qualityStatus,contract.query);
}
