
import {ANALYSIS_ENGINE_VERSION,OPERATIONS_ANALYSIS_ENGINE_VERSION,FINANCE_ANALYSIS_ENGINE_VERSION,MARKETING_ANALYSIS_ENGINE_VERSION,analysisConfirmationSchema,type AnalysisConfirmation,analysisComparisonPeriods,effectiveAnalysisFilters} from "./query-contracts";
export {ANALYSIS_ENGINE_VERSION,OPERATIONS_ANALYSIS_ENGINE_VERSION,FINANCE_ANALYSIS_ENGINE_VERSION,MARKETING_ANALYSIS_ENGINE_VERSION,analysisEngineVersionForDashboard,analysisConfirmationSchema,type AnalysisConfirmation,analysisComparisonPeriods,effectiveAnalysisFilters} from "./query-contracts";
import {analysisQuerySchema,type AnalysisQuery} from "./query-contracts";
export {analysisQuerySchema,type AnalysisQuery} from "./query-contracts";
import {normalizeBusinessUnits,canonicalUnit} from '../metrics/units';
import {calculateProductMetrics} from '../metrics/customer-product-metrics';
import {calculateSalesAnalysisExtendedMetrics,calculateSalesCustomerMetrics,prepareSalesAnalysisPopulation,salesChartAnalysisResult} from '../sales/custom-measures';
import {salesMetricRulesToEngineSemantics} from '../sales/metric-rules';
import {isMeasureConcept,isDimensionConcept} from './mapping-roles';
import {salesAnalysisConfirmationSchema} from '../sales/contracts';
import type {DashboardMetricRules} from '../../features/datasets/metric-rules';
import {z} from 'zod';
import {newRowGrainValid} from '../understanding/row-grain';
import {selectAnalysisRows} from './selection';
import type {DashboardPreparedData,DashboardRow} from '../ingestion/ingest';
import {calculateDashboardMetrics,comparablePeriods,metricComparison,type MetricOutcome} from '../metrics/metric-engine';
import {evaluateSalesAdjustments,evaluateSalesDecimalMetric} from '../sales/revenue';
import {calculateOperationsFromContract} from '../operation/metrics';
import {inferOperationsStructure} from '../operation/interpret';
import type {OperationsMetricRules} from '../operation/contracts';
import {calculateDashboardInventoryMetrics} from '../metrics/inventory-metrics';
import {calculateMarketingFromContract} from '../marketing/metrics';
import {prepareMarketingInterpretation} from '../../features/marketing/preparation';
import type {MarketingMetricRules} from '../marketing/contracts';
import {dashboardBusinessDay} from '../metrics/business-period';

import {comparisonOptionsSchema,resolveComparisonPeriods,type ComparisonPeriods} from '../metrics/comparison-periods';







export function confirmedDimensions(confirmation:AnalysisConfirmation,scope:'ALL'|'SALES_CHART'|'FINANCE'|'MARKETING'|'OPERATIONS'='ALL'){return confirmation.confirmedMappings.filter(m=>isDimensionConcept(m.canonicalConcept)&&(scope==='MARKETING'||m.canonicalConcept!=='CAMPAIGN')).map(m=>({field:m.sourceField,concept:m.canonicalConcept,role:m.canonicalConcept==='TIME'?'DATE' as const:'DIMENSION' as const}));}
export function retainedTextFields(confirmation:AnalysisConfirmation){return confirmation.confirmedMappings.filter(m=>!isMeasureConcept(m.canonicalConcept)&&m.canonicalConcept!=='IGNORE'&&m.canonicalConcept!=='TIME').map(m=>m.sourceField);}
export type DashboardAnalysis={frame?:import('../columnar/engine').ColumnarFrame;engineVersion:number;quality:{status:'FAIL'|'PASS';issues:{code:string;message:string}[];warnings:{code:string;message:string}[];sourceRows:number;selectedRows:number;duplicateRows:number};outcomes:MetricOutcome[];notes?:string[];dimensions:{field:string;concept:string;role:'DATE'|'DIMENSION'}[];comparison:Record<string,{current:number|null;previous:number|null;absolute:number|null;percentage:number|null}>|null;comparisonPeriods?:ComparisonPeriods};
function collectDomainDatasetNotes(outcomes:MetricOutcome[],qualityWarnings:{code:string;message:string}[]){
 const notes=[...qualityWarnings.map(item=>item.message),...outcomes.flatMap(metric=>[
  ...(metric.notes??[]),...(metric.warnings??[]),...(metric.evidence??[]),
  ...(metric.status!=='READY'&&metric.reason?[metric.definition.label+': '+metric.reason]:[])
 ])];
 return [...new Set(notes.map(note=>note.trim()).filter(Boolean))];
}
export function analyzeDashboardData(prepared:DashboardPreparedData,versionId:string,confirmation:AnalysisConfirmation,query:AnalysisQuery={filters:[],compare:false},historyRows:DashboardRow[]=prepared.rows,scope:'ALL'|'SALES_CHART'|'FINANCE'|'MARKETING'|'OPERATIONS'='ALL'):DashboardAnalysis{
 const mappings=confirmation.confirmedMappings.map(m=>({...m,status:'CONFIRMED',role:m.canonicalConcept==='IGNORE'?'IGNORE':isMeasureConcept(m.canonicalConcept)?'MEASURE':'DIMENSION'}));
 // Shared orchestration reads only neutral metadata. Sales policy is parsed only
 // for Sales scopes and never acts as the validation contract for other domains.
 const salesConfirmation=(scope==='ALL'||scope==='SALES_CHART')?salesAnalysisConfirmationSchema.parse(confirmation):null;
 const salesRules=salesConfirmation?.metricRules;
 let rules:DashboardMetricRules=confirmation.metricRules;
 if(salesRules&& (scope==='ALL'||scope==='SALES_CHART'))for(const m of mappings){const rule=salesRules.units?.[m.sourceField];if(rule)(m as typeof m&{unit?:string}).unit=canonicalUnit(rule).label;}
 const isolated=scope==='FINANCE'||scope==='MARKETING'||scope==='OPERATIONS';
 const normalized=isolated?{rows:prepared.rows,units:new Map<string,string>()}:normalizeBusinessUnits(prepared.rows,mappings,rules.units);let historical=isolated?historyRows:normalizeBusinessUnits(historyRows,mappings,rules.units).rows;
 const periods=analysisComparisonPeriods(query);let filters=effectiveAnalysisFilters(query,periods);
 const issues:{code:string;message:string}[]=[];
 const names=new Set(prepared.columns.map(c=>c.name));
 if((!mappings.length&&scope!=='MARKETING')||mappings.some(m=>!names.has(m.sourceField)))throw Error('INVALID_CONFIRMED_FIELDS');
 const warnings:{code:string;message:string}[]=[];
 const qualityIssues=Array.isArray(prepared.profile?.qualityIssues)?prepared.profile.qualityIssues as Array<Record<string,unknown>>:[];
 for(const issue of qualityIssues){if(issue.kind==='INVALID_TYPED_VALUES'&&typeof issue.field==='string'&&Number(issue.count)>0)warnings.push({code:'INVALID_TYPED_VALUES',message:`${Number(issue.count)} values in ${issue.field} could not be safely converted and were retained as missing.`});}
 const uncertainDates=Array.isArray(prepared.profile?.uncertainDateFields)?prepared.profile.uncertainDateFields:[];
 for(const field of uncertainDates)if(typeof field==='string')warnings.push({code:'AMBIGUOUS_DATE_FORMAT',message:`Date format in ${field} is ambiguous; original values were preserved as text.`});
 const duplicateResolution=prepared.duplicateResolution??(prepared.profile?.duplicateResolution as DashboardPreparedData['duplicateResolution']|undefined);
 if(duplicateResolution?.unresolved)issues.push({code:'DUPLICATE_ROWS_UNRESOLVED',message:`${duplicateResolution.unresolved} duplicate candidates were retained because the source did not prove they were safe to remove.`});
 else if(prepared.duplicateCount&&!duplicateResolution)issues.push({code:'DUPLICATE_ROWS_UNRESOLVED',message:'Duplicate rows have no verified resolution metadata and cannot proceed to calculation.'});
 const grainConcept=({ORDER:'ORDER',TRANSACTION:'IDENTIFIER',CUSTOMER:'CUSTOMER',PRODUCT:'PRODUCT',PERIOD:'TIME',RECORD:null,INVOICE:null,INVOICE_ITEM:null,ORDER_ITEM:null,DAY:null} as const)[rules.grain];
 if(grainConcept&&scope!=='MARKETING'){
  const identity=mappings.filter(m=>m.canonicalConcept===grainConcept);
  const values=identity.length===1?prepared.rows.map(r=>r[identity[0].sourceField]):[];
  if(identity.length!==1||values.some(v=>v===null||v===undefined||String(v).trim()===''||typeof v==='number'&&!Number.isSafeInteger(v))||new Set(values.map(String)).size!==prepared.rows.length)
   issues.push({code:'ROW_GRAIN',message:`${rules.grain} rows require one complete, unique ${grainConcept} field. Choose the actual row grain or correct the data.`});
 }
 if(scope!=='MARKETING'&&["INVOICE","INVOICE_ITEM","ORDER_ITEM","DAY"].includes(rules.grain)&&!newRowGrainValid(prepared.rows,mappings,rules.grain,rules.timezone))
  issues.push({code:"ROW_GRAIN",message:"Confirmed row grain requires complete, unique document/line keys, or one valid business day per row in the confirmed timezone. Review identity fields and grain."});
 const dims=confirmedDimensions(confirmation,scope);
 const population=isolated?{rows:normalized.rows,rules,historical,filters,queryFilters:filters}:prepareSalesAnalysisPopulation({
  enabled:Boolean(salesConfirmation?.salesEngine),mappings,normalizedRows:normalized.rows,
  dimensions:dims,timezone:rules.timezone,historical,rules:salesRules!,filters,queryFilters:query.filters
 });
 const rows=scope==='OPERATIONS'?selectAnalysisRows(normalized.rows,dims,rules.timezone,filters):population.rows;
 rules=population.rules;
 historical=population.historical;
 filters=population.filters;
 const resolvedQuery={...query,filters:population.queryFilters};
 const operationsEvidence=scope==='OPERATIONS'?inferOperationsStructure({...prepared,rows},mappings):undefined;
 if(isolated){
  // Row-grain uncertainty is a calculation constraint, not proof that the prepared
  // dataset is unusable. Each domain engine owns the measures that need a unique grain.
  const grainIssues=issues.filter(issue=>issue.code==='ROW_GRAIN');
  if(grainIssues.length){
   for(const issue of grainIssues)warnings.push({code:scope+'_ROW_GRAIN_UNRESOLVED',message:issue.message+' Only measures that require this grain should be withheld.'});
   const retained=issues.filter(issue=>issue.code!=='ROW_GRAIN');
   issues.splice(0,issues.length,...retained);
  }
  // Finance independently checks unresolved duplicate rows and withholds additive
  // amounts. Keep that evidence visible without converting every Finance metric
  // (including independently supported measures) into a dataset-wide failure.
  if(scope==='FINANCE'){
   const duplicateIssues=issues.filter(issue=>issue.code==='DUPLICATE_ROWS_UNRESOLVED');
   if(duplicateIssues.length){
    for(const issue of duplicateIssues)warnings.push({code:'FINANCE_AGGREGATION_LIMITED',message:issue.message+' Finance withholds affected additive totals while retaining independently supported measures.'});
    const retained=issues.filter(issue=>issue.code!=='DUPLICATE_ROWS_UNRESOLVED');
    issues.splice(0,issues.length,...retained);
   }
  }
 }
 if(scope==='OPERATIONS'){
  if(operationsEvidence){
   if(operationsEvidence.rowGrain.level==='UNKNOWN'&&!warnings.some(item=>item.code==='OPERATIONS_ROW_GRAIN_UNRESOLVED'))
    warnings.push({code:'OPERATIONS_ROW_GRAIN_UNKNOWN',message:operationsEvidence.rowGrain.evidence});
   if(!operationsEvidence.periodCoverage.length)
    warnings.push({code:'OPERATIONS_PERIOD_NOT_IDENTIFIED',message:'No explicit operational date or period field was identified. Measures cover all selected prepared records.'});
   else if(operationsEvidence.periodCoverage.some(period=>!period.complete))
    warnings.push({code:'OPERATIONS_PERIOD_INCOMPLETE',message:'At least one candidate operational date/period field has missing or unparseable values; period coverage is reported only where complete.'});
   if(operationsEvidence.repeatedTotals.length)
    warnings.push({code:'OPERATIONS_REPEATED_TOTALS',message:operationsEvidence.repeatedTotals.length+' potential repeated aggregate values were identified across operational grouping identifiers. Affected measures are withheld only where distinct detail-row evidence confirms repetition.'});
   if(!operationsEvidence.populationRelationships.labor.compatible)
    warnings.push({code:'OPERATIONS_LABOR_POPULATION_LIMITED',message:operationsEvidence.populationRelationships.labor.evidence});
   if(!operationsEvidence.populationRelationships.cycle.compatible)
    warnings.push({code:'OPERATIONS_CYCLE_POPULATION_LIMITED',message:operationsEvidence.populationRelationships.cycle.evidence});
   if(!operationsEvidence.populationRelationships.inspection.compatible)
    warnings.push({code:'OPERATIONS_INSPECTION_POPULATION_LIMITED',message:operationsEvidence.populationRelationships.inspection.evidence});
   const selectedCycleField=mappings.find(mapping=>mapping.canonicalConcept==='OPERATIONS_CYCLE_HOURS')?.sourceField;
   const selectedDefectField=mappings.find(mapping=>mapping.canonicalConcept==='OPERATIONS_ERRORS')?.sourceField;
   if(selectedCycleField&&operationsEvidence.cycleBasis.field===selectedCycleField&&operationsEvidence.cycleBasis.basis==='UNKNOWN')
    warnings.push({code:'OPERATIONS_CYCLE_BASIS_UNRESOLVED',message:operationsEvidence.cycleBasis.evidence});
   if(selectedDefectField&&operationsEvidence.defectSemantics.field===selectedDefectField&&operationsEvidence.defectSemantics.basis==='INCIDENTS_OR_ERRORS')
    warnings.push({code:'OPERATIONS_DEFECT_UNIT_SEMANTICS_UNRESOLVED',message:operationsEvidence.defectSemantics.evidence});
  }
 }
 const duplicateEvidence=duplicateResolution?.unresolved||(!duplicateResolution&&prepared.duplicateCount>0);
 if(scope==='MARKETING'&&duplicateEvidence){
  const duplicateIssues=issues.filter(issue=>issue.code==='DUPLICATE_ROWS_UNRESOLVED');
  for(const issue of duplicateIssues)warnings.push({code:'MARKETING_AGGREGATION_LIMITED',message:issue.message+' Marketing withholds only measures whose source fields are affected; independent measures remain available.'});
  const retained=issues.filter(issue=>issue.code!=='DUPLICATE_ROWS_UNRESOLVED');
  issues.splice(0,issues.length,...retained);
 }
 const operationsDuplicateAffectedFields=(()=>{
  if(!duplicateEvidence)return [] as string[];
  const decisions=(prepared.duplicateDecisions??[]).filter(item=>item.decision==='RETAINED_UNRESOLVED');
  const provenance=prepared.profile.provenance as {preparedSourceRowIndexes?:number[]}|undefined;
  const sourceIndexes=provenance?.preparedSourceRowIndexes??[];
  if(!decisions.length||!sourceIndexes.length)return prepared.columns.filter(column=>column.dataType==='NUMBER').map(column=>column.name);
  const preparedIndexBySource=new Map(sourceIndexes.map((sourceIndex,index)=>[sourceIndex,index] as const));
  const affected=new Set<string>();
  for(const decision of decisions){
   const preparedIndex=preparedIndexBySource.get(decision.sourceRowIndex);if(preparedIndex===undefined)continue;
   const sourceRow=prepared.rows[preparedIndex];let affectedRows:DashboardRow[]=[sourceRow];
   const identityField=decision.identityField;
   if(identityField&&sourceRow[identityField]!==null&&sourceRow[identityField]!==undefined&&String(sourceRow[identityField]).trim()!==''){
    const identity=String(sourceRow[identityField]);affectedRows=prepared.rows.filter(row=>String(row[identityField]??'')===identity);
   }else{
    const signature=JSON.stringify(prepared.columns.map(column=>sourceRow[column.name]??null));
    affectedRows=prepared.rows.filter(row=>JSON.stringify(prepared.columns.map(column=>row[column.name]??null))===signature);
   }
   for(const column of prepared.columns)if(column.dataType==='NUMBER'&&affectedRows.some(row=>typeof row[column.name]==='number'&&Number.isFinite(row[column.name])))affected.add(column.name);
  }
  return [...affected];
 })();
 if(scope==='OPERATIONS'&&duplicateEvidence){
  const duplicateIssues=issues.filter(issue=>issue.code==='DUPLICATE_ROWS_UNRESOLVED');
  for(const issue of duplicateIssues)warnings.push({code:'OPERATIONS_AGGREGATION_LIMITED',message:issue.message+' Operations withholds only measures whose required numeric fields are affected; independent measures remain available.'});
  const retained=issues.filter(issue=>issue.code!=='DUPLICATE_ROWS_UNRESOLVED');
  issues.splice(0,issues.length,...retained);
 }
 const quality={status:issues.length?'FAIL' as const:'PASS' as const,issues,warnings,sourceRows:prepared.rawRows.length,selectedRows:rows.length,duplicateRows:prepared.duplicateCount};
 const calculate=(subset:DashboardRow[],appliedFilters=filters,calculationRules=rules as import('../sales/metric-rules').SalesMetricRules)=>calculateDashboardMetrics({decimalEvaluator:salesConfirmation?.salesEngine?.arithmetic==='DECIMAL'?evaluateSalesDecimalMetric:undefined,adjustmentsEvaluator:evaluateSalesAdjustments,rows:subset,mappings,grain:calculationRules.grain,grainStatus:'CONFIRMED',versionId,qualityStatus:quality.status,currency:calculationRules.currency,currencyMode:calculationRules.currencyMode,timezone:calculationRules.timezone,appliedFilters},salesMetricRulesToEngineSemantics(calculationRules));
 const metricsContext={rows,mappings,grain:rules.grain,grainStatus:'CONFIRMED',versionId,qualityStatus:quality.status,currency:rules.currency,currencyMode:rules.currencyMode,timezone:rules.timezone,appliedFilters:filters} as const;
 const salesMetricsContext={...metricsContext,
  decimalEvaluator:salesConfirmation?.salesEngine?.arithmetic==='DECIMAL'?evaluateSalesDecimalMetric:undefined,
  adjustmentsEvaluator:evaluateSalesAdjustments,
 } as const;
 if(scope==='FINANCE')return {engineVersion:FINANCE_ANALYSIS_ENGINE_VERSION,quality,outcomes:[],dimensions:dims,comparison:null};
 let operations:MetricOutcome[]=[];
 if(scope!=='MARKETING'&&scope!=='SALES_CHART'){
  // Operations owns metric-level population and duplicate safeguards; unrelated duplicate fields do not block independent measures.
  const operationsContext={...metricsContext,dateField:dims.find(dimension=>dimension.role==='DATE')?.field??null,duplicateAffectedFields:operationsDuplicateAffectedFields};
  operations=calculateOperationsFromContract({versionId,context:operationsContext,policy:rules as OperationsMetricRules,evidence:operationsEvidence});
 }
 if(scope==='OPERATIONS'){
  const outcomes=rows.length?operations:operations.map(metric=>({...metric,status:'UNAVAILABLE' as const,value:null,reason:'No rows match the selected filters.'}));
  let comparison:Record<string,{current:number|null;previous:number|null;absolute:number|null;percentage:number|null}>|null=null;
  if(periods){
   const date=resolvedQuery.filters.find(filter=>filter.type==='DATE_RANGE')!;
   const previousQuery={filters:resolvedQuery.filters.map(filter=>filter===date?{...filter,value:periods.previous.start,end:periods.previous.end}:filter),compare:false};
   const prior=analyzeDashboardData(prepared,versionId,confirmation,previousQuery,historyRows,'OPERATIONS').outcomes;
   comparison=Object.fromEntries(outcomes.map(metric=>{
    const previous=prior.find(item=>item.key===metric.key),currentValue=metric.status==='READY'?metric.value:null,previousValue=previous?.status==='READY'?previous.value:null;
    return [metric.key,{current:currentValue,previous:previousValue,...(currentValue!==null&&previousValue!==null?metricComparison(currentValue,previousValue):{absolute:null,percentage:null})}];
   }));
  }
  return {engineVersion:OPERATIONS_ANALYSIS_ENGINE_VERSION,quality,outcomes,notes:collectDomainDatasetNotes(outcomes,warnings),dimensions:dims,comparison,...(periods?{comparisonPeriods:periods}:{})};
 }
 // Sales owns chart result shaping and comparison. The shared pipeline supplies only governed core calculations.
 if(scope==='SALES_CHART'){
  return salesChartAnalysisResult({
   outcomes:calculate(rows),rowCount:rows.length,quantityUnit:normalized.units.get('QUANTITY'),
   periods,filters:resolvedQuery.filters,normalizedRows:normalized.rows,dimensions:dims,timezone:rules.timezone,
   currencyEnabled:Boolean(salesConfirmation?.salesEngine),mappings,historical,rules:rules as import('../sales/metric-rules').SalesMetricRules,calculate,
   engineVersion:ANALYSIS_ENGINE_VERSION,quality
  });
 }
 const marketingInterpretation=prepareMarketingInterpretation(prepared,confirmation as import('../marketing/contracts').MarketingAnalysisConfirmation);
 const marketingPolicy=rules as MarketingMetricRules;
 const explicitMarketingFields=new Set(confirmation.confirmedMappings.map(mapping=>mapping.sourceField));
 const automaticMarketingMappings=marketingInterpretation.confirmedMappings.filter(mapping=>!explicitMarketingFields.has(mapping.sourceField)).map(mapping=>({...mapping,status:'CONFIRMED' as const,role:isMeasureConcept(mapping.canonicalConcept)?'MEASURE' as const:'DIMENSION' as const}));
 const explicitMarketingMappings=mappings.map(mapping=>({...mapping,role:mapping.role==='IGNORE'||mapping.canonicalConcept==='IGNORE'?'IGNORE' as const:isMeasureConcept(mapping.canonicalConcept)?'MEASURE' as const:'DIMENSION' as const}));
 const marketingMappings=[...automaticMarketingMappings,...explicitMarketingMappings];
 const automaticMarketingDimensions=marketingInterpretation.confirmedMappings.filter(mapping=>isDimensionConcept(mapping.canonicalConcept)&&!explicitMarketingFields.has(mapping.sourceField)).map(mapping=>({field:mapping.sourceField,concept:mapping.canonicalConcept,role:mapping.canonicalConcept==='TIME'?'DATE' as const:'DIMENSION' as const}));
 const marketingDimensions=[...automaticMarketingDimensions,...dims];
 if(scope==='MARKETING'){
 if(marketingInterpretation.sourceMetadata.provider!=='UNKNOWN')warnings.push({code:'MARKETING_SOURCE_METADATA',message:marketingInterpretation.sourceMetadata.evidence.join(' ')});
 if(marketingInterpretation.attribution.sourceReported)warnings.push({code:'MARKETING_SOURCE_ATTRIBUTION',message:marketingInterpretation.attribution.evidence.join(' ')});
 else warnings.push({code:'MARKETING_ATTRIBUTION_NOT_ESTABLISHED',message:'Source-reported attribution was not established. Generic revenue and conversions remain separate, non-attributed measures.'});
 if(marketingInterpretation.revenueBasis.reportedField)warnings.push({code:'MARKETING_REVENUE_BASIS',message:marketingInterpretation.revenueBasis.evidence});
 if(marketingInterpretation.acquisitionPopulation.status!=='SAFE')warnings.push({code:'MARKETING_ACQUISITION_POPULATION_LIMITED',message:marketingInterpretation.acquisitionPopulation.evidence});
 if(marketingInterpretation.spendAggregation.status==='SAFE')warnings.push({code:'MARKETING_SPEND_REPETITION_CHECKED',message:marketingInterpretation.spendAggregation.evidence.join(' ')});
 if(marketingInterpretation.spendAggregation.status==='DEDUPLICATED')warnings.push({code:'MARKETING_SPEND_DEDUPLICATED',message:marketingInterpretation.spendAggregation.evidence.join(' ')});
 if(marketingInterpretation.spendAggregation.status==='AMBIGUOUS')warnings.push({code:'MARKETING_SPEND_AMBIGUOUS',message:marketingInterpretation.spendAggregation.evidence.join(' ')});
 if(marketingInterpretation.currency.mode==='MULTI')warnings.push({code:'MARKETING_CURRENCY_SEPARATED',message:marketingInterpretation.currency.evidence+(marketingInterpretation.currency.field?' Recognized currency groups are calculated separately; unidentified or conflicting groups are withheld from monetary calculations.':' Multiple or ambiguous currency evidence prevents safe monetary aggregation.')});
 if(marketingInterpretation.currency.mode==='UNSPECIFIED')warnings.push({code:'MARKETING_CURRENCY_UNSPECIFIED',message:marketingInterpretation.currency.evidence});
 if(marketingInterpretation.rowGrain.level==='UNKNOWN')warnings.push({code:'MARKETING_ROW_GRAIN_UNKNOWN',message:marketingInterpretation.rowGrain.evidence});
 }
 const marketingDuplicateAffectedFields=(()=>{
  if(!duplicateEvidence)return [] as string[];
  const decisions=(prepared.duplicateDecisions??[]).filter(item=>item.decision==='RETAINED_UNRESOLVED');
  const provenance=prepared.profile.provenance as {preparedSourceRowIndexes?:number[]}|undefined;
  const sourceIndexes=provenance?.preparedSourceRowIndexes??[];
  if(!decisions.length||!sourceIndexes.length)return prepared.columns.filter(column=>column.dataType==='NUMBER').map(column=>column.name);
  const preparedIndexBySource=new Map(sourceIndexes.map((sourceIndex,index)=>[sourceIndex,index] as const));
  const affected=new Set<string>();
  for(const decision of decisions){
   const preparedIndex=preparedIndexBySource.get(decision.sourceRowIndex);if(preparedIndex===undefined)continue;
   const sourceRow=prepared.rows[preparedIndex];let affectedRows:DashboardRow[]=[sourceRow];
   const identityField=decision.identityField;
   if(identityField&&sourceRow[identityField]!==null&&sourceRow[identityField]!==undefined&&String(sourceRow[identityField]).trim()!==''){
    const identity=String(sourceRow[identityField]);affectedRows=prepared.rows.filter(row=>String(row[identityField]??'')===identity);
   }else{
    const signature=JSON.stringify(prepared.columns.map(column=>sourceRow[column.name]??null));
    affectedRows=prepared.rows.filter(row=>JSON.stringify(prepared.columns.map(column=>row[column.name]??null))===signature);
   }
   for(const column of prepared.columns)if(column.dataType==='NUMBER'&&affectedRows.some(row=>typeof row[column.name]==='number'&&Number.isFinite(row[column.name])))affected.add(column.name);
  }
  return [...affected];
 })();
 const marketingTimezone=marketingInterpretation.sourceMetadata.timezone??metricsContext.timezone;
 const marketingRows=scope==='MARKETING'?selectAnalysisRows(normalized.rows,marketingDimensions,marketingTimezone,filters):rows;
 if(scope==='MARKETING')quality.selectedRows=marketingRows.length;
 const marketingContext={...metricsContext,rows:marketingRows,mappings:marketingMappings,duplicateAffectedFields:marketingDuplicateAffectedFields,timezone:marketingTimezone,currency:marketingInterpretation.currency.field?null:marketingInterpretation.currency.values[0]??null,currencyMode:marketingInterpretation.currency.mode==='MULTI'?('MULTI' as const):marketingInterpretation.currency.mode==='SINGLE'?('SINGLE' as const):('UNSPECIFIED' as const)};
 const marketing=calculateMarketingFromContract({versionId,context:marketingContext,policy:marketingPolicy,interpretation:marketingInterpretation});
 if(scope==='MARKETING'){
  const outcomes=marketingRows.length?marketing:marketing.map(metric=>({...metric,status:'UNAVAILABLE' as const,value:null,reason:'No rows match the selected filters.'}));
  let comparison:Record<string,{current:number|null;previous:number|null;absolute:number|null;percentage:number|null}>|null=null;
  if(periods){
   const date=resolvedQuery.filters.find(filter=>filter.type==='DATE_RANGE')!;
   const previousQuery={filters:resolvedQuery.filters.map(filter=>filter===date?{...filter,value:periods.previous.start,end:periods.previous.end}:filter),compare:false};
   const prior=analyzeDashboardData(prepared,versionId,confirmation,previousQuery,historyRows,'MARKETING').outcomes;
   comparison=Object.fromEntries(outcomes.map(metric=>{
    const currencyKey=metric.lineage.currency;
    const previous=prior.find(item=>item.key===metric.key&&item.lineage.currency===currencyKey),currentValue=metric.status==='READY'?metric.value:null,previousValue=previous?.status==='READY'?previous.value:null;
    return [metric.key+(currencyKey?'_'+currencyKey:''),{current:currentValue,previous:previousValue,...(currentValue!==null&&previousValue!==null?metricComparison(currentValue,previousValue):{absolute:null,percentage:null})}];
   }));
  }
  return {engineVersion:MARKETING_ANALYSIS_ENGINE_VERSION,quality,outcomes,notes:collectDomainDatasetNotes(outcomes,warnings),dimensions:marketingDimensions,comparison,...(periods?{comparisonPeriods:periods}:{})};
 }
 const inventory=calculateDashboardInventoryMetrics(salesMetricsContext,rules as import('../sales/metric-rules').SalesMetricRules);
 const totalFilters=filters.filter(f=>!mappings.some(m=>m.sourceField===f.field&&m.canonicalConcept==='PRODUCT'));
 const totals=historical.filter(row=>totalFilters.every(f=>f.type==='DATE_RANGE'?Boolean(f.end&&rules.timezone&&dashboardBusinessDay(row[f.field],rules.timezone)!>=f.value&&dashboardBusinessDay(row[f.field],rules.timezone)!<=f.end):f.type==='MISSING'?row[f.field]===null||row[f.field]===undefined:row[f.field]!==null&&row[f.field]!==undefined&&String(row[f.field])===f.value));
 const productMetrics=calculateProductMetrics(salesMetricsContext,salesMetricRulesToEngineSemantics(rules as import('../sales/metric-rules').SalesMetricRules),totals,(rules as import('../sales/metric-rules').SalesMetricRules).customerHistoryConfirmed===true);
 const salesCustomerMetrics=calculateSalesCustomerMetrics(salesMetricsContext,salesMetricRulesToEngineSemantics(rules as import('../sales/metric-rules').SalesMetricRules),historical,(rules as import('../sales/metric-rules').SalesMetricRules).customerHistoryConfirmed===true,normalized.rows.filter(row=>filters.filter(f=>f.type!=='DATE_RANGE').every(f=>f.type==='MISSING'?row[f.field]===null||row[f.field]===undefined:row[f.field]!==null&&row[f.field]!==undefined&&String(row[f.field])===f.value)));
 const sales=calculateSalesAnalysisExtendedMetrics(salesMetricsContext,salesMetricRulesToEngineSemantics(rules as import('../sales/metric-rules').SalesMetricRules),historical,rules as import('../sales/metric-rules').SalesMetricRules);
 const outcomes=[...calculate(rows),...marketing,...inventory,...operations,...productMetrics,...salesCustomerMetrics,...sales].map(m=>rows.length?m:{...m,status:'UNAVAILABLE' as const,value:null,reason:'No rows match the selected filters.'});
 let comparison:Record<string,{current:number|null;previous:number|null;absolute:number|null;percentage:number|null}>|null=null;
 if(periods){
  const date=resolvedQuery.filters.find(f=>f.type==='DATE_RANGE')!;
  const previousQuery={filters:resolvedQuery.filters.map(f=>f===date?{...f,value:periods.previous.start,end:periods.previous.end}:f),compare:false};
  const prior=analyzeDashboardData(prepared,versionId,confirmation,previousQuery,historyRows).outcomes;
  comparison=Object.fromEntries(outcomes.map(m=>{const p=prior.find(p=>p.key===m.key);const a=m.status==='READY'?m.value:null,b=p?.status==='READY'?p.value:null;return [m.key,{current:a,previous:b,...(a!==null&&b!==null?metricComparison(a,b):{absolute:null,percentage:null})}];}));
 }
return {engineVersion:ANALYSIS_ENGINE_VERSION,quality,outcomes:outcomes.map(m=>{const quantity=m.definition.requires.includes('QUANTITY')?'QUANTITY':m.key==='INVENTORY_STOCK_ON_HAND'||m.key==='INVENTORY_REORDER_GAP'?'INVENTORY_ON_HAND':m.key==='INVENTORY_DEMAND_UNITS'?'INVENTORY_DEMAND':null;return quantity&&normalized.units.has(quantity)?{...m,lineage:{...m.lineage,unit:normalized.units.get(quantity)}}:m;}),dimensions:dims,comparison,...(periods?{comparisonPeriods:periods}:{})};
}

