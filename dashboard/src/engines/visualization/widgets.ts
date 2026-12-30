import {selectAnalysisRows} from '../analysis/selection';
import {effectiveAnalysisFilters} from '../analysis/query-contracts';
import {dashboardBusinessDay} from '../metrics/business-period';
import {generateDashboardConfig,type DashboardConfig,type DashboardWidget} from '../generation/dashboard-templates';
import {salesPresentationConfig,isSalesCoreMetric,salesWidgetPolicy,salesDateGroupLabel,isSalesDateWidget,rankSalesWidgetSeries} from '../sales/dashboard-presentation';
export {salesFilterOptions,salesDateExtent} from '../sales/dashboard-presentation';
import type {DashboardPreparedData} from '../ingestion/ingest';
import {analyzeDashboardData,type AnalysisConfirmation,type AnalysisQuery} from '../analysis/pipeline';
import {calculateFinanceAnalysis} from '../finance/metrics';
import {financeAnalysisConfirmationSchema} from '../finance/contracts';
import {prepareMarketingInterpretation} from '../../features/marketing/preparation';
import {marketingAnalysisConfirmationSchema} from '../marketing/contracts';
import {buildDomainChartContract,resolveDomainVisualizationConfig} from './domain-visual-contracts';
export function buildDashboardWidgets(definition:DashboardConfig,prepared:DashboardPreparedData,versionId:string,confirmation:AnalysisConfirmation,query:AnalysisQuery,freshness?:{refreshedAt:string;calculatedAt:string}){
 const salesGroups=new Map<string,ReturnType<typeof analyzeDashboardData>>();
 const financeOwned=definition.template==='FINANCIAL';
 const operationsOwned=definition.template==='OPERATIONS';
 const marketingOwned=definition.template==='MARKETING';
 const financeConfirmation=financeOwned?financeAnalysisConfirmationSchema.parse({confirmedMappings:confirmation.confirmedMappings,metricRules:confirmation.metricRules}):null;
 const analysis=analyzeDashboardData(prepared,versionId,confirmation,query,prepared.rows,financeOwned?'FINANCE':marketingOwned?'MARKETING':operationsOwned?'OPERATIONS':'ALL');
 if(financeOwned&&financeConfirmation)Object.assign(analysis,calculateFinanceAnalysis(prepared,versionId,financeConfirmation,analysis.quality.status,query));
 if(definition.template==='SALES'&&analysis.outcomes.some(m=>['REVENUE','ORDERS'].includes(m.key)&&m.status==='READY')){
  const current=salesPresentationConfig(definition,analysis.outcomes,analysis.dimensions,generateDashboardConfig);
  definition={...current,widgets:current.widgets.map(w=>{const previous=definition.widgets.find(p=>p.id===w.id);return previous?.dimensionField&&analysis.dimensions.some(d=>d.field===previous.dimensionField)?{...w,dimensionField:previous.dimensionField}:w;})};
 }
 if(freshness)analysis.outcomes=analysis.outcomes.map(outcome=>({...outcome,lineage:{...outcome.lineage,...freshness}}));
 // Existing saved Finance dashboards may predate the domain presentation defaults.
 // Add stable, governed visual panels at read time without rewriting saved definitions.
 const presentationWidgets:DashboardWidget[]=[...definition.widgets];
 if(financeOwned){
  const dateField=analysis.dimensions.find(d=>d.role==='DATE')?.field;
  const categoryField=analysis.dimensions.find(d=>d.role==='DIMENSION'&&d.concept==='CATEGORY')?.field;
  const appendFinancePanel=(widget:DashboardWidget)=>{
   if(!presentationWidgets.some(existing=>existing.id===widget.id||existing.metricKey===widget.metricKey&&existing.dimensionField===widget.dimensionField))
    presentationWidgets.push(widget);
  };
  if(dateField&&confirmation.metricRules.timezone){
   for(const key of ['REVENUE','COST'] as const){
    const metric=analysis.outcomes.find(item=>item.key===key);
    if(metric?.status==='READY')appendFinancePanel({id:'finance-'+key.toLowerCase()+'-trend',kind:'LINE',metricKey:key,title:metric.definition.label+' over time',visible:true,order:presentationWidgets.length,dimensionField:dateField});
   }
  }
  const cost=analysis.outcomes.find(item=>item.key==='COST');
  if(categoryField&&cost?.status==='READY')appendFinancePanel({id:'finance-cost-by-category',kind:'BAR',metricKey:'COST',title:'Cost by category',visible:true,order:presentationWidgets.length,dimensionField:categoryField});
 }
 // Add domain-owned Marketing panels for older saved definitions without mutating persistence.
 if(marketingOwned){
  const dateField=analysis.dimensions.find(d=>d.role==='DATE')?.field;
  const campaignField=analysis.dimensions.find(d=>d.role==='DIMENSION'&&d.concept==='CAMPAIGN')?.field;
  const channelField=analysis.dimensions.find(d=>d.role==='DIMENSION'&&d.concept==='CHANNEL')?.field;
  const appendMarketingPanel=(widget:DashboardWidget)=>{
   if(!presentationWidgets.some(existing=>existing.id===widget.id||existing.metricKey===widget.metricKey&&existing.dimensionField===widget.dimensionField))
    presentationWidgets.push(widget);
  };
  const ready=(key:string)=>analysis.outcomes.find(item=>item.key===key)?.status==='READY';
  if(ready('MARKETING_CAC'))appendMarketingPanel({id:'marketing-cac-kpi',kind:'KPI',metricKey:'MARKETING_CAC',title:'Customer acquisition cost (CAC)',visible:true,order:presentationWidgets.length});
  if(dateField&&confirmation.metricRules.timezone){
   for(const [key,id] of [['MARKETING_SPEND','marketing-spend-trend'],['MARKETING_CONVERSIONS','marketing-reported-conversions-trend'],['MARKETING_REPORTED_REVENUE','marketing-reported-revenue-trend'],['ATTRIBUTED_REVENUE','marketing-attributed-revenue-trend'],['ATTRIBUTED_CONVERSIONS','marketing-attributed-conversions-trend']] as const){
    const metric=analysis.outcomes.find(item=>item.key===key);
    if(metric?.status==='READY')appendMarketingPanel({id,kind:'LINE',metricKey:key,title:metric.definition.label+' over time',visible:true,order:presentationWidgets.length,dimensionField:dateField});
   }
  }
  if(channelField){
   if(ready('MARKETING_SPEND'))appendMarketingPanel({id:'marketing-spend-by-channel',kind:'BAR',metricKey:'MARKETING_SPEND',title:'Marketing spend by channel',visible:true,order:presentationWidgets.length,dimensionField:channelField});
   if(ready('ATTRIBUTED_REVENUE'))appendMarketingPanel({id:'marketing-revenue-by-channel',kind:'BAR',metricKey:'ATTRIBUTED_REVENUE',title:'Attributed revenue by channel',visible:true,order:presentationWidgets.length,dimensionField:channelField});
  }
  if(campaignField){
   if(ready('MARKETING_SPEND'))appendMarketingPanel({id:'marketing-spend-by-campaign',kind:'BAR',metricKey:'MARKETING_SPEND',title:'Marketing spend by campaign',visible:true,order:presentationWidgets.length,dimensionField:campaignField});
   if(ready('ATTRIBUTED_CONVERSIONS'))appendMarketingPanel({id:'marketing-conversions-by-campaign',kind:'BAR',metricKey:'ATTRIBUTED_CONVERSIONS',title:'Attributed conversions by campaign',visible:true,order:presentationWidgets.length,dimensionField:campaignField});
  }
 }
 // Existing Operations definitions receive missing domain panels at read time without persistence changes.
 if(operationsOwned){
  const dateField=analysis.dimensions.find(d=>d.role==='DATE')?.field;
  const categoryField=analysis.dimensions.find(d=>d.role==='DIMENSION'&&d.concept==='CATEGORY')?.field;
  const statusField=analysis.dimensions.find(d=>d.role==='DIMENSION'&&d.concept==='STATUS')?.field;
  const appendOperationsPanel=(widget:DashboardWidget)=>{
   if(!presentationWidgets.some(existing=>existing.id===widget.id||existing.metricKey===widget.metricKey&&existing.dimensionField===widget.dimensionField))
    presentationWidgets.push(widget);
  };
  const ready=(key:string)=>analysis.outcomes.find(item=>item.key===key)?.status==='READY';
  if(dateField&&confirmation.metricRules.timezone){
   for(const [key,id] of [['OPERATIONS_COMPLETED_TOTAL','operations-completed-trend'],['OPERATIONS_LABOR_HOURS','operations-labor-hours-trend'],['OPERATIONS_ERRORS_TOTAL','operations-errors-trend'],['OPERATIONS_AVG_CYCLE_HOURS','operations-cycle-hours-trend']] as const){
    const metric=analysis.outcomes.find(item=>item.key===key);
    if(metric?.status==='READY')appendOperationsPanel({id,kind:'LINE',metricKey:key,title:metric.definition.label+' over time',visible:true,order:presentationWidgets.length,dimensionField:dateField});
   }
  }
  if(categoryField){
   if(ready('OPERATIONS_COMPLETED_TOTAL'))appendOperationsPanel({id:'operations-completed-by-category',kind:'BAR',metricKey:'OPERATIONS_COMPLETED_TOTAL',title:'Completed work by category',visible:true,order:presentationWidgets.length,dimensionField:categoryField});
   if(ready('OPERATIONS_ERRORS_TOTAL'))appendOperationsPanel({id:'operations-errors-by-category',kind:'BAR',metricKey:'OPERATIONS_ERRORS_TOTAL',title:'Operational errors by category',visible:true,order:presentationWidgets.length,dimensionField:categoryField});
  }
  if(statusField&&ready('OPERATIONS_COMPLETED_TOTAL'))appendOperationsPanel({id:'operations-completed-by-status',kind:'BAR',metricKey:'OPERATIONS_COMPLETED_TOTAL',title:'Completed work by status',visible:true,order:presentationWidgets.length,dimensionField:statusField});
 }
 return {analysis,widgets:presentationWidgets.filter(w=>w.visible).sort((a,b)=>a.order-b.order).map(widget=>{
  const outcome=analysis.outcomes.find(m=>m.key===widget.metricKey)!;
  if(widget.kind==='KPI')return {...widget,outcome,series:[]};
  const financeCurrencyOutcomes=financeOwned?analysis.outcomes.filter(item=>item.key===widget.metricKey):[];
  const financeCurrencies=[...new Set(financeCurrencyOutcomes.map(item=>item.lineage.currency??item.currencyLabel??'UNSPECIFIED'))];
  if(financeOwned&&financeCurrencies.length>1){
   const dimension=analysis.dimensions.find(d=>d.field===widget.dimensionField);
   if(!dimension)throw Error('UNCONFIRMED_DIMENSION');
   const currencyLabels=financeCurrencies.map(currency=>currency==='UNSPECIFIED'?'unspecified currency':currency);
   return {...widget,outcome:{...outcome,status:'UNAVAILABLE' as const,value:null,reason:`This chart covers multiple reporting currencies (${currencyLabels.join(', ')}). Select a single currency to view this chart; Finance keeps each currency's metric separate.`},series:[],chart:buildDomainChartContract(definition.template,widget,dimension,outcome.definition.format)};
  }
  if(outcome.status!=='READY')return {...widget,outcome,series:[]};
  const dimension=analysis.dimensions.find(d=>d.field===widget.dimensionField);
  if(!dimension)throw Error('UNCONFIRMED_DIMENSION');
  const groups=new Map<string,{label:string;missing:boolean;rows:typeof prepared.rows}>();
  const currentFilters=analysis.outcomes[0]?.lineage.filters??effectiveAnalysisFilters(query);
  const marketingTimezone=marketingOwned?prepareMarketingInterpretation(prepared,marketingAnalysisConfirmationSchema.parse({confirmedMappings:confirmation.confirmedMappings,metricRules:confirmation.metricRules})).sourceMetadata.timezone??confirmation.metricRules.timezone:confirmation.metricRules.timezone;
  const labelFor=(row:typeof prepared.rows[number])=>{const value=row[dimension.field],missing=value===null||value===undefined,day=dimension.role==='DATE'&&!missing?dashboardBusinessDay(value,marketingTimezone!):null,label=missing?'(Missing)':dimension.role==='DATE'?(definition.template==='SALES'?salesDateGroupLabel(widget.kind,widget.id,day):day):String(value);return {label,missing,key:JSON.stringify([missing,label])};};
  const selected=definition.template==='SALES'||marketingOwned?selectAnalysisRows(prepared.rows,analysis.dimensions,marketingTimezone,currentFilters):null;
  const selectedKeys=selected?new Set(selected.map(row=>labelFor(row).key)):null;
  const scopedQuery=definition.template==='SALES'?{...query,filters:[...query.filters,...currentFilters.filter(f=>f.type==='CATEGORY'&&!query.filters.some(q=>q.field===f.field))]}:query;
  // Each group is calculated with the same query. Ratios and distinct counts are
  // recalculated from records, never summed from pre-aggregated KPI values.
  if(dimension.role==='DATE'&&!marketingTimezone)throw Error('CONFIRMED_TIMEZONE_REQUIRED');
  for(const row of prepared.rows){if(selectedKeys&&!selectedKeys.has(labelFor(row).key))continue;const value=row[dimension.field],missing=value===null||value===undefined;const day=dimension.role==='DATE'&&!missing?dashboardBusinessDay(value,marketingTimezone!):null;const label=missing?'(Missing)':dimension.role==='DATE'?(definition.template==='SALES'?salesDateGroupLabel(widget.kind,widget.id,day):day):String(value);if(label===null||label===undefined)throw Error('INVALID_DATE_VALUES');const key=JSON.stringify([missing,label]),group=groups.get(key);if(group)group.rows.push(row);else groups.set(key,{label,missing,rows:[row]});}
  const salesPolicy=definition.template==='SALES'?salesWidgetPolicy(widget.id):null;
  const groupLimit=salesPolicy?.groupLimit??100;
  if(groups.size>groupLimit){
   if(definition.template!=='SALES')throw Error('TOO_MANY_CHART_GROUPS');
   return {...widget,outcome:{...outcome,status:'UNAVAILABLE' as const,value:null,reason:`This chart has ${groups.size} groups, above its ${groupLimit}-group limit. Choose a filter above to narrow the chart; headline totals still include the full selection.`},series:[],chart:buildDomainChartContract(definition.template,widget,dimension,outcome.definition.format)};
  }
  if(definition.template==='SALES'&&isSalesDateWidget(widget.kind,widget.id)&&[...groups.values()].some(group=>group.missing))throw Error('INVALID_DATE_VALUES');
  const series=[...groups].sort(([,a],[,b])=>a.label.localeCompare(b.label)||Number(a.missing)-Number(b.missing)).map(([groupKey,{label,missing,rows}])=>{
   const core=definition.template==='SALES'&&isSalesCoreMetric(widget.metricKey);
   const cacheKey=dimension.field+':'+groupKey+':'+String(core);
   let result=core?salesGroups.get(cacheKey):undefined;
   if(!result){if(definition.template==='FINANCIAL'){const finance=calculateFinanceAnalysis({...prepared,rows,duplicateCount:0},versionId,financeConfirmation!,analysis.quality.status,scopedQuery);result={...analysis,...finance};}else result=analyzeDashboardData({...prepared,rows,duplicateCount:0},versionId,confirmation,scopedQuery,prepared.rows,marketingOwned?'MARKETING':operationsOwned?'OPERATIONS':core?'SALES_CHART':'ALL');if(core)salesGroups.set(cacheKey,result);}
   const m=result.outcomes.find(m=>m.key===widget.metricKey)!;
   const second=widget.kind==='SALES_TREND'?result.outcomes.find(metric=>metric.key==='PROFIT'):undefined;
   const extraKeys=salesPolicy?.extraMetricKeys??[];
   const segmentMetrics=extraKeys.length?Object.fromEntries(extraKeys.map(key=>{const metric=result.outcomes.find(item=>item.key===key);return [key,metric?.status==='READY'?metric.value:null];})):undefined;
   return {label,groupKey,missing,segmentMetrics,value:m.status==='READY'?m.value:null,secondaryValue:second?.status==='READY'?second.value:null,status:m.status,reason:m.reason,rowCount:m.lineage.rowCount,comparison:result.comparison?.[widget.metricKey]};
  }).filter(point=>point.rowCount>0);
  const ranked=definition.template==='SALES'?rankSalesWidgetSeries(series,widget.id):null;
  if(ranked)return {...widget,outcome,series:ranked.series,...(ranked.profitRanked?{profitRanked:ranked.profitRanked}:{})};
  return {...widget,outcome,series,chart:buildDomainChartContract(definition.template,widget,dimension, outcome.definition.format)};
 }),visualization:resolveDomainVisualizationConfig(definition.template,presentationWidgets,definition.visualization)};
}
export type DashboardWidgetData=ReturnType<typeof buildDashboardWidgets>;

