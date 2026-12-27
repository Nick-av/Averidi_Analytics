import type {DashboardConfig,DashboardWidget} from "../generation/dashboard-templates";
import type {MetricKey,MetricOutcome} from "../metrics/metric-engine";
import {METRIC_DEFINITIONS} from "../metrics/metric-catalog";
import {SALES_EXTENDED_DEFINITIONS} from "./custom-measures";
import type {DashboardPreparedData} from '../ingestion/ingest';
import {dashboardBusinessDay} from '../metrics/business-period';


/** Sales-only visualization policy. Shared widget orchestration consumes this policy without owning Sales semantics. */
const salesCoreMetricKeys=new Set<MetricKey>(["REVENUE","COST","PROFIT","GROSS_MARGIN","ORDERS","CUSTOMERS","UNITS","AVERAGE_ORDER_VALUE","AVERAGE_UNIT_PRICE"]);
export function isSalesCoreMetric(key:MetricKey):boolean{return salesCoreMetricKeys.has(key);}
const salesTopNWidgetIds=new Set(["sales-top-customers","sales-top-products","sales-top-subcategories"]);
export function isSalesDateWidget(kind:string,widgetId:string):boolean{
 return kind==="SALES_TREND"||widgetId==="sales-order-date-heatmap";
}
export function salesWidgetPolicy(widgetId:string){
 const topN=salesTopNWidgetIds.has(widgetId);
 const extraMetricKeys=widgetId==="sales-revenue-category"||widgetId==="sales-top-subcategories"?["PROFIT"]:widgetId==="sales-segment-performance"?["ORDERS","CUSTOMERS","PROFIT","GROSS_MARGIN"]:widgetId==="sales-region-map"?["PROFIT","GROSS_MARGIN"]:widgetId==="sales-top-customers"?["ORDERS","AVERAGE_ORDER_VALUE"]:widgetId==="sales-top-products"?["REVENUE","GROSS_MARGIN"]:[];
 return {topN,groupLimit:topN?5000:100,extraMetricKeys};
}
export function salesDateGroupLabel(kind:string,widgetId:string,day:string|null):string|null{
 return isSalesDateWidget(kind,widgetId)?day?.slice(0,7)??null:day;
}
type SalesRankablePoint={label:string;value:number|null;missing:boolean;segmentMetrics?:Record<string,number|null>};
export function rankSalesWidgetSeries<T extends SalesRankablePoint>(series:T[],widgetId:string):{series:T[];profitRanked?:T[]}|null{
 if(!salesTopNWidgetIds.has(widgetId))return null;
 const ranked=series.filter(point=>point.value!==null&&Number.isFinite(point.value)&&!point.missing).sort((a,b)=>(b.value??0)-(a.value??0)||a.label.localeCompare(b.label)).slice(0,5);
 const profitRanked=widgetId==="sales-top-subcategories"?series.filter(point=>point.segmentMetrics?.PROFIT!==null&&point.segmentMetrics?.PROFIT!==undefined&&!point.missing).sort((a,b)=>(b.segmentMetrics?.PROFIT??0)-(a.segmentMetrics?.PROFIT??0)||a.label.localeCompare(b.label)).slice(0,5):undefined;
 return {series:ranked,...(profitRanked?{profitRanked}:{})};
}
/** Sales-only filter options retain bounded, nonempty source values from confirmed dimensions. */
export function salesFilterOptions(rows:DashboardPreparedData['rows'],dimensions:readonly {field:string;concept:string;role:'DATE'|'DIMENSION'}[]){
 const concepts=['GEOGRAPHY','CATEGORY','CUSTOMER_SEGMENT'] as const;
 return Object.fromEntries(concepts.map(concept=>{
  const dimension=dimensions.find(d=>d.concept===concept&&d.role==='DIMENSION');
  if(!dimension)return [concept,[]] as const;
  const values=new Set<string>();
  for(const row of rows){const value=row[dimension.field];if(value!==null&&value!==undefined){const text=String(value);if(text&&text.length<=512)values.add(text);}}
  return [concept,[...values].sort((a,b)=>a.localeCompare(b))] as const;
 })) as Record<typeof concepts[number],string[]>;
}
/** Observed Sales source dates only; no guessed month boundaries or synthetic data. */
export function salesDateExtent(rows:DashboardPreparedData['rows'],dimensions:readonly {field:string;role:'DATE'|'DIMENSION'}[],timezone:string|null|undefined){
 const dimension=dimensions.find(d=>d.role==='DATE');if(!dimension||!timezone)return null;
 let start:string|null=null,end:string|null=null;
 for(const row of rows){const day=dashboardBusinessDay(row[dimension.field],timezone);if(!day)continue;if(start===null||day<start)start=day;if(end===null||day>end)end=day;}
 return start&&end?{start,end}:null;
}

const salesKpiKeys:MetricKey[]=["REVENUE","PROFIT","GROSS_MARGIN","ORDERS","CUSTOMERS","AVERAGE_ORDER_VALUE"];
const salesTemplatePrimaryKeys:MetricKey[]=["REVENUE","ORDERS"];

/** Validate Sales-only trend semantics without embedding Sales rules in the saved-view service. */
export function isValidSalesTrendWidget(widget:{kind:string;metricKey:string;secondaryMetricKey?:string},template:string,outcomes:readonly MetricOutcome[]):boolean{
 if(widget.kind!=="SALES_TREND")return true;
 return template==="SALES"&&widget.metricKey==="REVENUE"&&(widget.secondaryMetricKey===undefined||(widget.secondaryMetricKey==="PROFIT"&&outcomes.some(metric=>metric.key==="PROFIT"&&metric.status==="READY"&&metric.value!==null)));
}

/** Apply selected Sales hierarchy levels to the canonical Sales widgets. */
export function applySalesBreakdowns<T extends DashboardConfig>(definition:T,breakdowns:{GEOGRAPHY?:string;CATEGORY?:string}):T{
 if(definition.template!=="SALES")throw Error("INVALID_QUERY");
 return {...definition,widgets:definition.widgets.map(widget=>widget.id==="sales-region-map"&&breakdowns.GEOGRAPHY?{...widget,dimensionField:breakdowns.GEOGRAPHY}:widget.id==="sales-revenue-category"&&breakdowns.CATEGORY?{...widget,dimensionField:breakdowns.CATEGORY}:widget)};
}

/** Sales-owned template eligibility and KPI selection. */
export function salesDashboardMetricSelection(ready:ReadonlySet<MetricKey>){
 return {supported:salesTemplatePrimaryKeys.filter(key=>ready.has(key)),missing:salesTemplatePrimaryKeys.filter(key=>!ready.has(key)),available:salesTemplatePrimaryKeys.some(key=>ready.has(key))};
}

/** Sales-owned default dashboard layout; only confirmed metrics and dimensions are eligible. */
export function generateSalesDashboardConfig(name:string|undefined,defaultName:string,ready:ReadonlySet<MetricKey>,confirmedDimensions:readonly {field:string;role:'DATE'|'DIMENSION';concept?:string}[]):DashboardConfig{
 const definitions=[...METRIC_DEFINITIONS,...SALES_EXTENDED_DEFINITIONS];
 const keys=salesKpiKeys.filter(k=>ready.has(k)).slice(0,30);
 const groupable=(d:{field:string})=>!/(^|[\\s_-])(id|ids|reference|ref|uuid|guid|sku|code|line reference|number)$/i.test(d.field.trim());
 const salesTrend=ready.has("REVENUE")?confirmedDimensions.find(d=>d.concept==="TIME"&&d.role==="DATE"):undefined;
 const salesCategory=ready.has("REVENUE")?confirmedDimensions.find(d=>d.concept==="CATEGORY"&&d.role==="DIMENSION"&&groupable(d)):undefined;
 const salesSubcategory=ready.has("REVENUE")?confirmedDimensions.find(d=>d.concept==="SUBCATEGORY"&&d.role==="DIMENSION"&&groupable(d)):undefined;
 const salesSegment=ready.has("REVENUE")?confirmedDimensions.find(d=>d.concept==="CUSTOMER_SEGMENT"&&d.role==="DIMENSION"&&groupable(d)):undefined;
 const salesCustomer=ready.has("REVENUE")?confirmedDimensions.find(d=>d.concept==="CUSTOMER"&&d.role==="DIMENSION"):undefined;
 const salesProduct=ready.has("REVENUE")?(confirmedDimensions.find(d=>d.concept==="PRODUCT"&&d.role==="DIMENSION"&&groupable(d))??confirmedDimensions.find(d=>d.concept==="PRODUCT"&&d.role==="DIMENSION")):undefined;
 const salesRegion=ready.has("REVENUE")?confirmedDimensions.find(d=>d.concept==="GEOGRAPHY"&&d.role==="DIMENSION"&&groupable(d)):undefined;
 const salesHeatmap=ready.has("REVENUE")?confirmedDimensions.find(d=>d.concept==="TIME"&&d.role==="DATE"):undefined;
 const chartCount=[salesCategory,salesTrend,salesSubcategory,salesSegment,salesCustomer,salesProduct,salesRegion,salesHeatmap].filter(Boolean).length;
 const selectedKeys=keys.slice(0,30-chartCount);
 const widgets:DashboardWidget[]=selectedKeys.map((key,index)=>({id:"metric-"+key.toLowerCase(),kind:"KPI",metricKey:key,title:({REVENUE:"Total Sales",PROFIT:"Profit",GROSS_MARGIN:"Profit Margin",ORDERS:"Orders",CUSTOMERS:"Customers",AVERAGE_ORDER_VALUE:"Average Order Value"} as Partial<Record<MetricKey,string>>)[key]??definitions.find(m=>m.key===key)!.label,visible:true,order:index}));
 if(salesTrend)widgets.push({id:"sales-profit-trend",kind:"SALES_TREND",metricKey:"REVENUE",...(ready.has("PROFIT")?{secondaryMetricKey:"PROFIT" as MetricKey}:{}),title:ready.has("PROFIT")?"Sales and Profit Trend":"Sales Trend",visible:true,order:widgets.length,dimensionField:salesTrend.field});
 if(salesCategory)widgets.push({id:"sales-revenue-category",kind:"DONUT",metricKey:"REVENUE",title:"Sales by Category",visible:true,order:widgets.length,dimensionField:salesCategory.field});
 if(salesSubcategory)widgets.push({id:"sales-top-subcategories",kind:"HORIZONTAL_BAR",metricKey:"REVENUE",title:"Top 5 Sub-Categories by Sales",visible:true,order:widgets.length,dimensionField:salesSubcategory.field});
 if(salesSegment)widgets.push({id:"sales-segment-performance",kind:"TABLE",metricKey:"REVENUE",title:"Customer Segment Performance",visible:true,order:widgets.length,dimensionField:salesSegment.field});
 if(salesRegion)widgets.push({id:"sales-region-map",kind:"BAR",metricKey:"REVENUE",title:"Sales by Region",visible:true,order:widgets.length,dimensionField:salesRegion.field});
 if(salesHeatmap)widgets.push({id:"sales-order-date-heatmap",kind:"TABLE",metricKey:"REVENUE",title:"Sales by Order Date",visible:true,order:widgets.length,dimensionField:salesHeatmap.field});
 if(salesCustomer)widgets.push({id:"sales-top-customers",kind:"TABLE",metricKey:"REVENUE",title:"Top 5 Customers by Sales",visible:true,order:widgets.length,dimensionField:salesCustomer.field});
 if(salesProduct)widgets.push({id:"sales-top-products",kind:"TABLE",metricKey:ready.has("PROFIT")?"PROFIT":"REVENUE",title:ready.has("PROFIT")?"Top 5 Products by Profit":"Top 5 Products by Sales",visible:true,order:widgets.length,dimensionField:salesProduct.field});
 const metricOrder:MetricKey[]=["REVENUE","PROFIT","GROSS_MARGIN","ORDERS","CUSTOMERS","AVERAGE_ORDER_VALUE"];
 const panelOrder=["sales-profit-trend","sales-revenue-category","sales-top-subcategories","sales-region-map","sales-segment-performance","sales-order-date-heatmap","sales-top-customers","sales-top-products"];
 const order=(w:DashboardWidget)=>w.kind==="KPI"?metricOrder.indexOf(w.metricKey):6+panelOrder.indexOf(w.id);
 widgets.sort((left,right)=>order(left)-order(right)).forEach((widget,index)=>widget.order=index);
 return {schemaVersion:1,template:"SALES",templateVersion:1,name:name?.trim().slice(0,120)||defaultName,widgets};
}

/** Canonical Sales panels replace obsolete visual layouts while retaining saved extra widgets for exports/tools. */
export function salesPresentationConfig(stored:DashboardConfig,metrics:MetricOutcome[],dimensions:readonly {field:string;role:'DATE'|'DIMENSION';concept?:string}[],generateCanonical:(template:'SALES',metrics:MetricOutcome[],name?:string,marketingReady?:boolean,operationsReady?:boolean,inventoryReady?:boolean,confirmedDimensions?:readonly {field:string;role:'DATE'|'DIMENSION';concept?:string}[])=>DashboardConfig):DashboardConfig{
 if(stored.template!=='SALES')return stored;
 const canonical=generateCanonical('SALES',metrics,stored.name,false,false,false,dimensions);
 const ids=new Set(canonical.widgets.map(widget=>widget.id));
 const extras=stored.widgets.filter(widget=>!ids.has(widget.id));
 return {...canonical,widgets:[...canonical.widgets,...extras].slice(0,30).map((widget,order)=>({...widget,order}))};
}
