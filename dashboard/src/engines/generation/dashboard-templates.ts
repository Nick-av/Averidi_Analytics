import type {MetricKey,MetricOutcome} from "../metrics/metric-engine";
import {METRIC_DEFINITIONS,PRODUCT_METRIC_DEFINITIONS,INVENTORY_METRIC_DEFINITIONS} from "../metrics/metric-catalog";
import {SALES_CUSTOMER_METRIC_DEFINITIONS} from "../sales/custom-measures";
import {MARKETING_METRIC_DEFINITIONS} from "../marketing/metric-definitions";
import {OPERATIONS_METRIC_DEFINITIONS} from "../operation/metric-definitions";
import {FINANCE_METRIC_DEFINITIONS} from "../finance/metric-definitions";
import {generateSalesDashboardConfig,salesDashboardMetricSelection} from "../sales/dashboard-presentation";
import {resolveDomainVisualizationConfig,type DomainVisualizationConfig} from "../visualization/domain-visual-contracts";
export type DashboardTemplateKey="SALES"|"EXECUTIVE"|"CUSTOMER"|"FINANCIAL"|"PRODUCT"|"MARKETING"|"OPERATIONS"|"INVENTORY"|"CUSTOM";
export type DashboardWidgetKind="KPI"|"BAR"|"LINE"|"TABLE"|"HORIZONTAL_BAR"|"DONUT"|"SALES_TREND";
export type DashboardWidget={id:string;kind:DashboardWidgetKind;metricKey:MetricKey;secondaryMetricKey?:MetricKey;title:string;visible:boolean;order:number;dimensionField?:string};
export const DASHBOARD_SECTION_DEFAULTS={metrics:"Dashboard metrics and charts",inventory:"Inventory performance",operations:"Operations performance",marketing:"Marketing performance",product:"Product performance",customer:"Customer overview"} as const;
export type DashboardSectionKey=keyof typeof DASHBOARD_SECTION_DEFAULTS;
export type DashboardConfig={schemaVersion:1;template:DashboardTemplateKey;templateVersion:number;name:string;sectionTitles?:Partial<Record<DashboardSectionKey,string>>;widgets:DashboardWidget[];visualization?:DomainVisualizationConfig;auto?:{engine:'AUTO';category:'MARKETING'|'FINANCE'|'OPERATIONS';hidden?:string[];order?:string[];breakdown?:string|null;shareChart?:'DONUT'|'BAR';trend?:string[]|null}};
export const DASHBOARD_TEMPLATES:{key:DashboardTemplateKey;name:string;description:string;primary:MetricKey[];supporting:MetricKey[];minimum:number}[]=[
 {key:"SALES",name:"Sales performance",description:"Revenue, orders and customer activity.",primary:[],supporting:[],minimum:0},
 {key:"EXECUTIVE",name:"Business overview",description:"A concise summary of the business.",primary:["REVENUE","ORDERS","CUSTOMERS"],supporting:["PROFIT","GROSS_MARGIN","UNITS"],minimum:2},
 {key:"CUSTOMER",name:"Customer overview",description:"Acquisition, repeat purchases, period retention and observed historical customer value.",primary:["CUSTOMERS"],supporting:["NEW_CUSTOMERS","REPEAT_CUSTOMERS","REPEAT_PURCHASE_RATE","RETAINED_CUSTOMERS","CUSTOMER_RETENTION_RATE","OBSERVED_CUSTOMER_VALUE","ORDERS","AVERAGE_ORDER_VALUE"],minimum:1},
 {key:"FINANCIAL",name:"Financial performance",description:"Independent revenue, adjustments, costs and profitability where supported.",primary:["RECORDED_REVENUE","GROSS_REVENUE","NET_REVENUE","DISCOUNTS","REFUNDS","RETURNS","TAX","SHIPPING","COST","TOTAL_COST","COGS","OPERATING_EXPENSES","OTHER_COST","PROFIT","GROSS_PROFIT","GROSS_MARGIN","OPERATING_PROFIT"],supporting:[],minimum:1},
 {key:"PRODUCT",name:"Product performance",description:"Product volume, net revenue, gross profit, margin and contribution.",primary:["UNITS"],supporting:["REVENUE","AVERAGE_UNIT_PRICE","PROFIT","GROSS_MARGIN","PRODUCT_REVENUE_SHARE","PRODUCT_PROFIT_SHARE"],minimum:1},
 {key:"MARKETING",name:"Marketing performance",description:"Supported commercial outcomes; no inferred ad attribution.",primary:["MARKETING_SPEND","ATTRIBUTED_CONVERSIONS","ATTRIBUTED_REVENUE"],supporting:["MARKETING_CONVERSIONS","MARKETING_REPORTED_REVENUE","MARKETING_CONVERSION_RATE","MARKETING_ROAS","MARKETING_ROI"],minimum:1},
 {key:"OPERATIONS",name:"Operations overview",description:"Available completed-work, labor, cycle-time and operational-quality metrics from confirmed source measures.",primary:["OPERATIONS_COMPLETED_TOTAL","OPERATIONS_PRODUCTIVITY"],supporting:["OPERATIONS_LABOR_HOURS","OPERATIONS_AVG_CYCLE_HOURS","OPERATIONS_ERRORS_TOTAL","OPERATIONS_INSPECTED_TOTAL","OPERATIONS_DEFECT_RATE"],minimum:1},
 {key:"CUSTOM",name:"Custom dashboard",description:"Start with confirmed metrics, then add approved charts and rearrange the layout.",primary:[],supporting:[],minimum:0},
 {key:"INVENTORY",name:"Inventory overview",description:"Latest stock levels, zero-stock exposure and confirmed product demand.",primary:["INVENTORY_STOCK_ON_HAND","INVENTORY_STOCKOUT_PRODUCTS","INVENTORY_STOCKOUT_RATE"],supporting:["INVENTORY_VALUE_TOTAL","INVENTORY_TURNOVER","INVENTORY_DEMAND_UNITS","INVENTORY_REORDER_PRODUCTS","INVENTORY_REORDER_GAP"],minimum:1},
];
export function confirmedDashboardMetricKeys(metrics:MetricOutcome[]){
 return new Set(metrics.filter(m=>m.status==="READY"&&typeof m.value==="number"&&Number.isFinite(m.value)&&Boolean(m.lineage?.datasetVersionId)&&m.lineage.rowCount>0).map(m=>m.key));
}
export function recommendDashboardTemplates(metrics:MetricOutcome[],_marketingReady=false,operationsReady=false,inventoryReady=false){
 const ready=confirmedDashboardMetricKeys(metrics);
 const operationsKeys=[...DASHBOARD_TEMPLATES.find(template=>template.key==="OPERATIONS")!.primary,...DASHBOARD_TEMPLATES.find(template=>template.key==="OPERATIONS")!.supporting];
 const operationsEligible=operationsKeys.some(key=>ready.has(key));
 const inventoryEligible=ready.has("INVENTORY_STOCK_ON_HAND")&&ready.has("INVENTORY_STOCKOUT_RATE");
 const marketingKeys=[...DASHBOARD_TEMPLATES.find(template=>template.key==='MARKETING')!.primary,...DASHBOARD_TEMPLATES.find(template=>template.key==='MARKETING')!.supporting];
 const marketingEligible=marketingKeys.some(key=>ready.has(key));
 return DASHBOARD_TEMPLATES.map(t=>{
  const salesSelection=t.key==="SALES"?salesDashboardMetricSelection(ready):null;
  const supported=salesSelection?.supported??(t.key==="OPERATIONS"||t.key==="MARKETING"?[...t.primary,...t.supporting].filter(key=>ready.has(key)):t.primary.filter(key=>ready.has(key)));
  const missing=salesSelection?.missing??(t.key==="OPERATIONS"||t.key==="MARKETING"?[...t.primary,...t.supporting].filter(key=>!ready.has(key)):t.primary.filter(key=>!ready.has(key)));
  const specializedGap=(t.key==="INVENTORY"&&!inventoryEligible)||(t.key==="MARKETING"&&!marketingEligible)||(t.key==="OPERATIONS"&&!operationsEligible);
  const available=(t.key==="SALES"?salesSelection!.available:t.key==="CUSTOM"?ready.size>0:t.key==="MARKETING"?marketingEligible:t.key==="OPERATIONS"?operationsEligible:t.key==="INVENTORY"?inventoryEligible:supported.length>=t.minimum)&&!specializedGap;
  return {key:t.key,name:t.name,description:t.description,available,supported,missing,reason:available?null:specializedGap?"This template requires confirmed domain-specific metrics that are not yet part of the governed catalog.":"The required business metrics are not yet available."};
 });
}
export function generateDashboardConfig(template:DashboardTemplateKey,metrics:MetricOutcome[],name?:string,marketingReady=false,operationsReady=false,inventoryReady=false,confirmedDimensions:readonly {field:string;role:'DATE'|'DIMENSION';concept?:string}[]=[]):DashboardConfig{
 const selected=DASHBOARD_TEMPLATES.find(t=>t.key===template);
 if(!selected)throw new Error("Unknown dashboard template.");
 const recommendation=recommendDashboardTemplates(metrics,marketingReady,operationsReady,inventoryReady).find(r=>r.key===template);
 if(!recommendation?.available)throw new Error("Dashboard template is not compatible with confirmed data.");
 const ready=confirmedDashboardMetricKeys(metrics);
 const definitions=template==='FINANCIAL'?[...METRIC_DEFINITIONS.filter(m=>!['REVENUE','COST','PROFIT','GROSS_MARGIN'].includes(m.key)),...FINANCE_METRIC_DEFINITIONS,...SALES_CUSTOMER_METRIC_DEFINITIONS,...PRODUCT_METRIC_DEFINITIONS,...MARKETING_METRIC_DEFINITIONS,...INVENTORY_METRIC_DEFINITIONS,...OPERATIONS_METRIC_DEFINITIONS]:[...METRIC_DEFINITIONS,...SALES_CUSTOMER_METRIC_DEFINITIONS,...PRODUCT_METRIC_DEFINITIONS,...MARKETING_METRIC_DEFINITIONS,...INVENTORY_METRIC_DEFINITIONS,...OPERATIONS_METRIC_DEFINITIONS];
 if(template==="SALES")return generateSalesDashboardConfig(name,selected.name,ready,confirmedDimensions);
 const productField=template==='PRODUCT'?metrics.find(m=>m.key==='PRODUCT_REVENUE_SHARE'&&m.status==='READY')?.lineage.fields[0]:undefined;
 const candidateKeys=[...selected.primary,...selected.supporting];
 const keys=(template==="CUSTOM"?definitions.map(m=>m.key).filter(k=>ready.has(k)).slice(0,3):candidateKeys.filter(k=>ready.has(k)||template==="CUSTOMER"&&metrics.some(m=>m.key===k&&m.requiresPeriod===true))).filter((key,index,all)=>all.indexOf(key)===index).slice(0,30);
 const selectedKeys=keys.slice(0,30);
 const financeDateField=template==='FINANCIAL'?confirmedDimensions.find(d=>d.role==='DATE')?.field:undefined;
 const financeCategoryField=template==='FINANCIAL'?confirmedDimensions.find(d=>d.role==='DIMENSION'&&d.concept==='CATEGORY')?.field:undefined;
 const widgets:DashboardWidget[]=selectedKeys.map((key,index)=>{
  const financeTrend=template==='FINANCIAL'&&Boolean(financeDateField)&&['REVENUE','COST'].includes(key);
  return {id:financeTrend?'finance-'+key.toLowerCase()+'-trend':"metric-"+key.toLowerCase(),kind:productField?"BAR":financeTrend?"LINE":"KPI",dimensionField:productField??(financeTrend?financeDateField:undefined),metricKey:key,title:definitions.find(m=>m.key===key)!.label+(productField?" by product":financeTrend?" over time":""),visible:true,order:index};
 });
 if(template==='FINANCIAL'&&financeCategoryField&&ready.has('COST')&&!widgets.some(widget=>widget.id==='finance-cost-by-category'))
  widgets.push({id:'finance-cost-by-category',kind:'BAR',dimensionField:financeCategoryField,metricKey:'COST',title:'Cost by category',visible:true,order:widgets.length});
 if(template==='OPERATIONS'){
  const operationsDateField=confirmedDimensions.find(d=>d.role==='DATE')?.field;
  const categoryField=confirmedDimensions.find(d=>d.role==='DIMENSION'&&d.concept==='CATEGORY')?.field;
  const statusField=confirmedDimensions.find(d=>d.role==='DIMENSION'&&d.concept==='STATUS')?.field;
  const addOperationsWidget=(id:string,kind:DashboardWidgetKind,metricKey:MetricKey,title:string,dimensionField:string)=>{
   if(!widgets.some(widget=>widget.id===id||widget.metricKey===metricKey&&widget.dimensionField===dimensionField))
    widgets.push({id,kind,metricKey,title,dimensionField,visible:true,order:widgets.length});
  };
  if(operationsDateField){
   for(const [key,id] of [['OPERATIONS_COMPLETED_TOTAL','operations-completed-trend'],['OPERATIONS_LABOR_HOURS','operations-labor-hours-trend'],['OPERATIONS_ERRORS_TOTAL','operations-errors-trend'],['OPERATIONS_AVG_CYCLE_HOURS','operations-cycle-hours-trend']] as const)
    if(ready.has(key))addOperationsWidget(id,'LINE',key,definitions.find(m=>m.key===key)!.label+' over time',operationsDateField);
  }
  if(categoryField){
   if(ready.has('OPERATIONS_COMPLETED_TOTAL'))addOperationsWidget('operations-completed-by-category','BAR','OPERATIONS_COMPLETED_TOTAL','Completed work by category',categoryField);
   if(ready.has('OPERATIONS_ERRORS_TOTAL'))addOperationsWidget('operations-errors-by-category','BAR','OPERATIONS_ERRORS_TOTAL','Operational errors by category',categoryField);
  }
  if(statusField&&ready.has('OPERATIONS_COMPLETED_TOTAL'))
   addOperationsWidget('operations-completed-by-status','BAR','OPERATIONS_COMPLETED_TOTAL','Completed work by status',statusField);
 }
 if(template==='MARKETING'){
  const marketingDateField=confirmedDimensions.find(d=>d.role==='DATE')?.field;
  const campaignField=confirmedDimensions.find(d=>d.role==='DIMENSION'&&d.concept==='CAMPAIGN')?.field;
  const channelField=confirmedDimensions.find(d=>d.role==='DIMENSION'&&d.concept==='CHANNEL')?.field;
  const addMarketingWidget=(id:string,kind:DashboardWidgetKind,metricKey:MetricKey,title:string,dimensionField:string)=>{
   if(!widgets.some(widget=>widget.id===id||widget.metricKey===metricKey&&widget.dimensionField===dimensionField))
    widgets.push({id,kind,metricKey,title,dimensionField,visible:true,order:widgets.length});
  };
  if(marketingDateField){
   for(const [key,id] of [['MARKETING_SPEND','marketing-spend-trend'],['ATTRIBUTED_REVENUE','marketing-attributed-revenue-trend'],['ATTRIBUTED_CONVERSIONS','marketing-conversions-trend']] as const)
    if(ready.has(key))addMarketingWidget(id,'LINE',key,definitions.find(m=>m.key===key)!.label+' over time',marketingDateField);
  }
  if(channelField){
   if(ready.has('MARKETING_SPEND'))addMarketingWidget('marketing-spend-by-channel','BAR','MARKETING_SPEND','Marketing spend by channel',channelField);
   if(ready.has('ATTRIBUTED_REVENUE'))addMarketingWidget('marketing-revenue-by-channel','BAR','ATTRIBUTED_REVENUE','Attributed revenue by channel',channelField);
  }
  if(campaignField){
   if(ready.has('MARKETING_SPEND'))addMarketingWidget('marketing-spend-by-campaign','BAR','MARKETING_SPEND','Marketing spend by campaign',campaignField);
   if(ready.has('ATTRIBUTED_CONVERSIONS'))addMarketingWidget('marketing-conversions-by-campaign','BAR','ATTRIBUTED_CONVERSIONS','Attributed conversions by campaign',campaignField);
  }
 }
 return {schemaVersion:1,template,templateVersion:1,name:name?.trim().slice(0,120)||selected.name,widgets,visualization:resolveDomainVisualizationConfig(template,widgets)};
}
export function customizeDashboardConfig(original:DashboardConfig,input:{widgets?:Array<{id:string;visible?:boolean;order?:number;title?:string}>;name?:string;sectionTitles?:Partial<Record<DashboardSectionKey,string>>}):DashboardConfig{
 if(input.sectionTitles!==undefined){if(!input.sectionTitles||typeof input.sectionTitles!=="object"||Array.isArray(input.sectionTitles))throw new Error("Invalid section titles.");for(const [key,value] of Object.entries(input.sectionTitles)){if(!(key in DASHBOARD_SECTION_DEFAULTS)||typeof value!=="string"||!value.trim()||value.length>80)throw new Error("Invalid section title.");}}
 const ids=new Set(original.widgets.map(w=>w.id));
 if(input.widgets?.some(w=>!ids.has(w.id)||typeof w.visible!=="undefined"&&typeof w.visible!=="boolean"||typeof w.order!=="undefined"&&(!Number.isInteger(w.order)||w.order<0||w.order>1000)||typeof w.title!=="undefined"&&(typeof w.title!=="string"||w.title.trim().length===0||w.title.length>80)))throw new Error("Invalid dashboard customization.");
 if(input.widgets&&new Set(input.widgets.map(w=>w.id)).size!==input.widgets.length)throw new Error("Duplicate dashboard widget.");
 const byId=new Map(input.widgets?.map(w=>[w.id,w]));
 return {...original,sectionTitles:input.sectionTitles?{...original.sectionTitles,...Object.fromEntries(Object.entries(input.sectionTitles).map(([k,v])=>[k,v!.trim()]))}:original.sectionTitles,name:typeof input.name==="string"?input.name.trim().slice(0,120)||original.name:original.name,widgets:original.widgets.map(w=>{const update=byId.get(w.id);return {...w,visible:update?.visible??w.visible,order:update?.order??w.order,title:update?.title?.trim()??w.title}}).sort((a,b)=>a.order-b.order)};
}

export function resetDashboardConfig(current:DashboardConfig,metrics:MetricOutcome[]):DashboardConfig{
 const defaults=generateDashboardConfig(current.template,metrics,current.name);
 // Restore the template layout and labels while keeping the customer-chosen dashboard name.
 // sectionTitles intentionally reset to their default fallback (undefined).
 return {...defaults,sectionTitles:undefined};
}
export function addDashboardWidget(current:DashboardConfig,metricKey:MetricKey,kind:DashboardWidgetKind,dimensionField:string|undefined,readyMetrics:MetricOutcome[],approvedDimensions:string[]):DashboardConfig{
 if(!(["KPI","BAR","LINE","TABLE","HORIZONTAL_BAR","DONUT","SALES_TREND"] as string[]).includes(kind))throw new Error("Unsupported dashboard widget type.");
 if(current.widgets.length>=30)throw new Error("Dashboard widget limit reached.");
 const metric=readyMetrics.find(m=>m.key===metricKey&&m.status==="READY");
 if(!metric)throw new Error("Metric is not available for this widget.");
 if(kind==="SALES_TREND")throw new Error("The combined trend is generated from confirmed Sales metrics only.");
 if(kind!=="KPI"&&(!dimensionField||!approvedDimensions.includes(dimensionField)))throw new Error("Choose a confirmed grouping field.");
 const id="widget-"+Math.random().toString(36).slice(2)+"-"+Date.now().toString(36);
 return {...current,widgets:[...current.widgets,{id,kind,metricKey,title:metric.definition.label,visible:true,order:current.widgets.length,dimensionField:kind==="KPI"?undefined:dimensionField}]};
}

/** Only compatible presentations of an existing, governed breakdown are interchangeable. */
export function chartAlternatives(kind:DashboardWidgetKind,role:"DATE"|"DIMENSION"):DashboardWidgetKind[]{
 if(kind==="KPI"||kind==="SALES_TREND")return [];
 return role==="DATE"?["LINE","TABLE"]:["BAR","HORIZONTAL_BAR","TABLE","DONUT"];
}
export function changeDashboardWidgetKind(current:DashboardConfig,id:string,kind:DashboardWidgetKind,role:"DATE"|"DIMENSION"):DashboardConfig{
 const widget=current.widgets.find(w=>w.id===id);
 if(!widget||!widget.dimensionField||!chartAlternatives(widget.kind,role).includes(kind))
  throw new Error("This chart alternative is not compatible with its confirmed dimension.");
 const widgets=current.widgets.map(w=>w.id===id?{...w,kind}:w);
 return {...current,widgets,visualization:resolveDomainVisualizationConfig(current.template,widgets)};
}
