import {createHash} from 'node:crypto';
import {salesDecimalOperation} from './decimal-values';
import type {SalesCustomMeasure} from './contracts';

import type {DashboardPreparedData,DashboardRow} from '../ingestion/ingest';
import {selectAnalysisRows} from '../analysis/selection';
import {dashboardBusinessDay,comparablePeriods} from '../metrics/business-period';
import {projectDashboardBusinessRows} from '../metrics/canonical-metric-rows';
import {calculateDashboardMetrics,eligibleMetricMappings,metricComparison,type MetricContext,type MetricDefinition,type MetricOutcome,type MetricSemantics} from '../metrics/metric-engine';
import {effectiveAnalysisFilters,analysisComparisonPeriods,type AnalysisQuery} from '../analysis/query-contracts';
import type {ComparisonPeriods} from '../metrics/comparison-periods';
import {salesToDate,salesRollingRevenue,salesMovingDailyAverage,salesCagr,salesRevenuePerCustomer,salesUnitsPerOrder,salesPeriodRevenue,salesRankedSegments,salesTopNConcentration,type SalesDay,type SalesWindowResult} from './revenue';

/** Sales-only calculation context; arithmetic policy is not part of the shared metric contract. */
type SalesMetricContext=MetricContext&{arithmetic?:'DECIMAL'};

/** Pure, input-governed advanced sales measures. No guessed source fields or values. */
export type SalesResult={status:'READY';value:number}|{status:'UNAVAILABLE';value:null;reason:string};
const fail=(reason:string):SalesResult=>({status:'UNAVAILABLE',value:null,reason});
const ok=(value:number):SalesResult=>Number.isFinite(value)?{status:'READY',value}:fail('Non-finite result.');
const nums=(...v:number[])=>v.every(Number.isFinite);
export function salesDiscountRate(discount:number,preDiscountSales:number):SalesResult{
 return nums(discount,preDiscountSales)&&discount>=0&&preDiscountSales>0&&discount<=preDiscountSales?ok(discount/preDiscountSales):fail('Confirm nonnegative discounts and positive pre-discount sales.');
}
export function salesRefundRate(refundedValue:number,eligibleSales:number):SalesResult{
 return nums(refundedValue,eligibleSales)&&refundedValue>=0&&eligibleSales>0&&refundedValue<=eligibleSales?ok(refundedValue/eligibleSales):fail('Refund and eligible-sales definitions must match.');
}
export function salesReturnRate(returnedUnits:number,soldUnits:number):SalesResult{
 return nums(returnedUnits,soldUnits)&&returnedUnits>=0&&soldUnits>0&&returnedUnits<=soldUnits?ok(returnedUnits/soldUnits):fail('Returns must be nonnegative and match the sold-unit period and population.');
}
export function salesPerRepresentative(revenue:number,representatives:number):SalesResult{
 return nums(revenue,representatives)&&Number.isSafeInteger(representatives)&&representatives>0?ok(revenue/representatives):fail('Confirm attributed revenue and eligible representative count.');
}
export function salesTargetAttainment(actual:number,target:number):SalesResult{
 return nums(actual,target)&&target>0?ok(actual/target):fail('Confirm a positive matching-period sales target.');
}
export function salesBudgetVariance(actual:number,budget:number):SalesResult{
 return nums(actual,budget)?ok(actual-budget):fail('Confirm actual sales and matching-period budget.');
}
export function salesPerSellingDay(revenue:number,eligibleDays:number):SalesResult{
 return nums(revenue,eligibleDays)&&Number.isSafeInteger(eligibleDays)&&eligibleDays>0?ok(revenue/eligibleDays):fail('Confirm a positive number of eligible selling days.');
}
export function salesRevenuePerTransaction(revenue:number,distinctTransactions:number):SalesResult{
 return nums(revenue,distinctTransactions)&&Number.isSafeInteger(distinctTransactions)&&distinctTransactions>0?ok(revenue/distinctTransactions):fail('Confirm transaction identities and revenue.');
}
export function salesConversionRate(sales:number,qualifiedOpportunities:number):SalesResult{
 return nums(sales,qualifiedOpportunities)&&Number.isSafeInteger(sales)&&Number.isSafeInteger(qualifiedOpportunities)&&sales>=0&&qualifiedOpportunities>0&&sales<=qualifiedOpportunities?ok(sales/qualifiedOpportunities):fail('Confirm a consistent qualified opportunity cohort and outcome.');
}
export function salesPipelineCoverage(qualifiedPipeline:number,target:number):SalesResult{
 return nums(qualifiedPipeline,target)&&qualifiedPipeline>=0&&target>0?ok(qualifiedPipeline/target):fail('Confirm open qualified pipeline and same-horizon positive target.');
}
export function salesWinRate(won:number,lost:number):SalesResult{
 return nums(won,lost)&&Number.isSafeInteger(won)&&Number.isSafeInteger(lost)&&won>=0&&lost>=0&&won+lost>0?ok(won/(won+lost)):fail('Confirm distinct closed won and lost opportunities.');
}
export function salesAverageCycleDays(elapsedDays:number[]):SalesResult{
 return elapsedDays.length&&elapsedDays.every(x=>nums(x)&&x>=0)?ok(elapsedDays.reduce((a,b)=>a+b,0)/elapsedDays.length):fail('Confirm valid nonnegative opportunity open-to-close durations.');
}
export type SalesProductPeriod={product:string;quantity:number;revenue:number};
export function salesPriceVolumeDecomposition(previous:SalesProductPeriod[],current:SalesProductPeriod[]){
 const invalid=(reason:string)=>({status:'UNAVAILABLE' as const,reason});
 const unique=(items:SalesProductPeriod[])=>new Set(items.map(x=>x.product)).size===items.length;
 if(!previous.length||!current.length||!unique(previous)||!unique(current)||[...previous,...current].some(x=>!x.product.trim()||!nums(x.quantity,x.revenue)||x.quantity<=0||x.revenue<0))
  return invalid('Confirm complete, comparable product revenue and positive quantities for both periods.');
 const a=new Map(previous.map(x=>[x.product,x])),b=new Map(current.map(x=>[x.product,x]));
 if(a.size!==b.size||[...a.keys()].some(k=>!b.has(k)))return invalid('Product additions or removals require a separately governed decomposition model.');
 let price=0,volume=0,previousRevenue=0,currentRevenue=0;
 for(const [key,p] of a){const c=b.get(key)!;const p0=p.revenue/p.quantity,p1=c.revenue/c.quantity;price+=(p1-p0)*c.quantity;volume+=(c.quantity-p.quantity)*p0;previousRevenue+=p.revenue;currentRevenue+=c.revenue;}
 const change=currentRevenue-previousRevenue;
 return nums(price,volume,change)&&Math.abs(price+volume-change)<=1e-8*Math.max(1,Math.abs(change))?{status:'READY' as const,priceEffect:price,volumeEffect:volume,revenueChange:change,method:'prior-price volume effect and current-volume price effect' as const}:invalid('Revenue change failed reconciliation.');
}
/** Portfolio sales mix at current vs prior baseline realized product prices. */
export function salesProductMixEffect(previous:SalesProductPeriod[],current:SalesProductPeriod[]):SalesResult{
 const result=salesPriceVolumeDecomposition(previous,current);
 if(result.status!=='READY')return fail(result.reason);
 const old=new Map(previous.map(x=>[x.product,x])),priorTotal=previous.reduce((s,x)=>s+x.quantity,0),nowTotal=current.reduce((s,x)=>s+x.quantity,0);
 if(priorTotal<=0||nowTotal<=0)return fail('Total quantities must be positive.');
 const mix=current.reduce((s,x)=>s+(x.quantity-nowTotal*(old.get(x.product)!.quantity/priorTotal))*(old.get(x.product)!.revenue/old.get(x.product)!.quantity),0);
 return nums(mix)?ok(mix):fail('Invalid mix effect.');
}
export function salesVolatility(values:number[]):SalesResult{
 if(values.length<2||!values.every(Number.isFinite))return fail('At least two comparable period sales values are required.');
 const mean=values.reduce((s,v)=>s+v,0)/values.length;
 return ok(Math.sqrt(values.reduce((s,v)=>s+(v-mean)**2,0)/(values.length-1)));
}
export function salesGrowthContribution(segmentChange:number,totalChange:number):SalesResult{
 return nums(segmentChange,totalChange)&&totalChange!==0?ok(segmentChange/totalChange):fail('Confirm segment changes and nonzero total change.');
}
export function salesForecastErrors(actual:number[],forecast:number[]){
 if(!actual.length||actual.length!==forecast.length||![...actual,...forecast].every(Number.isFinite))return {status:'UNAVAILABLE' as const,reason:'Matched actual and forecast observations are required.'};
 const residual=actual.map((a,i)=>a-forecast[i]),absolute=residual.map(Math.abs);
 const mae=absolute.reduce((a,b)=>a+b,0)/actual.length,rmse=Math.sqrt(residual.reduce((a,b)=>a+b*b,0)/actual.length),denominator=actual.reduce((a,b)=>a+Math.abs(b),0);
 return {status:'READY' as const,mae,rmse,wape:denominator>0?absolute.reduce((a,b)=>a+b,0)/denominator:null};
}
/** Transparent seasonal-naive forecast; caller must supply complete, ordered, equally spaced periods. */
export function salesSeasonalNaiveForecast(history:number[],seasonLength:number,horizon:number){
 if(!Number.isSafeInteger(seasonLength)||seasonLength<1||history.length<2*seasonLength||!Number.isSafeInteger(horizon)||horizon<1||horizon>366||!history.every(x=>Number.isFinite(x)&&x>=0))
  return {status:'UNAVAILABLE' as const,reason:'Forecast requires at least two complete nonnegative seasons, a valid cadence, and a bounded horizon.'};
 const last=history.slice(-seasonLength);
 const forecast=Array.from({length:horizon},(_,i)=>last[i%seasonLength]);
 const backtestActual=history.slice(-seasonLength),backtestPredicted=history.slice(-2*seasonLength,-seasonLength);
 return {status:'READY' as const,forecast,method:'seasonal naive' as const,backtest:salesForecastErrors(backtestActual,backtestPredicted)};
}
export function salesCohortRevenuePerActiveCustomer(revenue:number,activeCustomers:number):SalesResult{
 return nums(revenue,activeCustomers)&&Number.isSafeInteger(activeCustomers)&&activeCustomers>0?ok(revenue/activeCustomers):fail('Confirm cohort membership, revenue, and distinct active customers for the same period.');
}

export const SALES_EXTENDED_DEFINITIONS:MetricDefinition[]=[
 {key:'SALES_MTD',label:'Month-to-date revenue',description:'Confirmed net revenue from the calendar month start to the selected ending day.',formula:'SUM(governed daily net revenue from month start through end)',requires:['REVENUE','TIME'],format:'CURRENCY'},
 {key:'SALES_QTD',label:'Quarter-to-date revenue',description:'Confirmed net revenue since the calendar-quarter start.',formula:'SUM(governed daily net revenue from quarter start through end)',requires:['REVENUE','TIME'],format:'CURRENCY'},
 {key:'SALES_YTD',label:'Year-to-date revenue',description:'Confirmed net revenue since the calendar-year start.',formula:'SUM(governed daily net revenue from year start through end)',requires:['REVENUE','TIME'],format:'CURRENCY'},
 {key:'SALES_ROLLING_30D',label:'Trailing 30-day revenue',description:'Confirmed net revenue in the inclusive trailing 30-day calendar window.',formula:'SUM(governed daily net revenue over 30 calendar days)',requires:['REVENUE','TIME'],format:'CURRENCY'},
 {key:'SALES_ROLLING_12M',label:'Trailing 12-month revenue',description:'Confirmed net revenue over the preceding 12 calendar months through the selected day.',formula:'SUM(governed net revenue over trailing twelve calendar months)',requires:['REVENUE','TIME'],format:'CURRENCY'},
 {key:'SALES_MOVING_30D_AVERAGE',label:'Trailing 30-day average revenue',description:'Average governed net revenue per calendar day over the trailing 30 days.',formula:'trailing 30-day net revenue / 30',requires:['REVENUE','TIME'],format:'CURRENCY'},
 {key:'SALES_CUMULATIVE',label:'Cumulative revenue',description:'Net revenue over the confirmed observation history through the selected day.',formula:'SUM(governed daily net revenue from confirmed observation start)',requires:['REVENUE','TIME'],format:'CURRENCY'},
 {key:'SALES_CAGR',label:'Annualized sales growth',description:'Annualized growth between two confirmed, equal-duration yearly sales periods.',formula:'(recent annual revenue / earlier annual revenue)^(1 / elapsed years) - 1',requires:['REVENUE','TIME'],format:'PERCENT'},
 {key:'SALES_CONTRIBUTION_SHARE',label:'Selected segment revenue share',description:'Selected segment share of total governed revenue within the same date and other filters.',formula:'selected segment net revenue / all eligible segments net revenue',requires:['REVENUE'],format:'PERCENT'},
 {key:'SALES_REVENUE_RANK',label:'Selected segment revenue rank',description:'Selected category value ranked descending by governed revenue within the same comparison population.',formula:'RANK_DESC(net revenue per segment)',requires:['REVENUE'],format:'COUNT'},
 {key:'SALES_TOP_N_CONCENTRATION',label:'Top-N sales concentration',description:'Share of governed net sales earned by the top N confirmed groups in the selected population.',formula:'SUM(top N group net revenues) / total net revenue',requires:['REVENUE'],format:'PERCENT'},
 {key:'SALES_DISCOUNT_RATE',label:'Sales discount rate',description:'Confirmed discount amounts divided by comparable pre-discount selling value.',formula:'SUM(discounts) / SUM(pre-discount sales)',requires:['DISCOUNT','PRE_DISCOUNT_SALES'],format:'PERCENT'},
 {key:'SALES_REFUND_RATE',label:'Sales refund rate',description:'Confirmed positive monetary refunds divided by the comparable eligible pre-refund sales base.',formula:'SUM(refunds) / SUM(refund-eligible sales)',requires:['REFUND','REFUND_ELIGIBLE_SALES'],format:'PERCENT'},
 {key:'SALES_RETURN_RATE',label:'Sales unit return rate',description:'Confirmed units returned divided by comparable original gross units sold.',formula:'SUM(returned units) / SUM(gross units before returns)',requires:['RETURN_QUANTITY','GROSS_SOLD_QUANTITY'],format:'PERCENT'},
 {key:'SALES_FORECAST_MAE',label:'Sales forecast validation MAE',description:'Mean absolute error for chronological one-season holdout forecasts.',formula:'MEAN(absolute forecast errors)',requires:['REVENUE','TIME'],format:'CURRENCY'},
 {key:'SALES_FORECAST_RMSE',label:'Sales forecast validation RMSE',description:'Root mean square error for chronological one-season holdout forecasts.',formula:'SQRT(MEAN(squared forecast errors))',requires:['REVENUE','TIME'],format:'CURRENCY'},
 {key:'SALES_FORECAST_WAPE',label:'Sales forecast validation WAPE',description:'One-season chronological holdout weighted absolute percentage error of seasonal naive sales predictions.',formula:'SUM(absolute holdout forecast errors) / SUM(absolute holdout actual sales)',requires:['REVENUE','TIME'],format:'PERCENT'},
 {key:'SALES_FORECAST_GROWTH',label:'Next-horizon forecast growth',description:'Seasonal naive forecast total relative to the preceding equally sized complete observed period.',formula:'(next horizon forecast total / last horizon actual total) - 1',requires:['REVENUE','TIME'],format:'PERCENT'},
 {key:'SALES_COHORT_REVENUE_PER_ACTIVE_CUSTOMER',label:'Cohort revenue per active customer',description:'Selected first-purchase month cohort revenue during the selected period divided by distinct active cohort customers during that period.',formula:'net revenue from active members of selected acquisition cohort / COUNT(DISTINCT active cohort customers)',requires:['REVENUE','CUSTOMER','ORDER','TIME'],format:'CURRENCY'},
 {key:'SALES_PRODUCT_MIX_EFFECT',label:'Product mix effect',description:'Prior-price mix shift at current total quantity, separately from total volume and price effects.',formula:'SUM((current product units - current total units * prior unit share) * prior realized product price)',requires:['REVENUE','QUANTITY','PRODUCT','TIME'],format:'CURRENCY'},
 {key:'SALES_VOLATILITY',label:'Sales volatility',description:'Sample standard deviation of net revenue across complete consecutive calendar days in a confirmed selected period.',formula:'STDEV.S(complete daily governed net revenue)',requires:['REVENUE','TIME'],format:'CURRENCY'},
 {key:'SALES_GROWTH_CONTRIBUTION',label:'Selected segment growth contribution',description:'Change in one selected segment revenue divided by change in comparable total revenue across two periods.',formula:'(current segment revenue - prior segment revenue) / (current total revenue - prior total revenue)',requires:['REVENUE','TIME'],format:'PERCENT'},
 {key:'SALES_AVG_CYCLE_DAYS',label:'Average sales cycle (days)',description:'Average elapsed calendar days from opportunity opening to close among confirmed closed qualified opportunities.',formula:'AVG(closed date minus opened date for qualified WON or LOST opportunities)',requires:['SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED','SALES_OPPORTUNITY_OPENED','SALES_OPPORTUNITY_CLOSED'],format:'COUNT'},
 {key:'SALES_PRICE_EFFECT',label:'Sales price effect',description:'Current-quantity weighted realized selling price change on matching products across two confirmed comparable sales periods.',formula:'SUM((current price - prior price) * current quantity)',requires:['REVENUE','QUANTITY','PRODUCT','TIME'],format:'CURRENCY'},
 {key:'SALES_VOLUME_EFFECT',label:'Sales volume effect',description:'Prior-price weighted quantity change on matching products across two confirmed comparable sales periods.',formula:'SUM((current quantity - prior quantity) * prior price)',requires:['REVENUE','QUANTITY','PRODUCT','TIME'],format:'CURRENCY'},
 {key:'SALES_CONVERSION_RATE',label:'Qualified opportunity conversion rate',description:'Won sales opportunities divided by all distinct qualified opportunities in a complete confirmed cohort.',formula:'COUNT(qualified WON opportunities) / COUNT(all qualified opportunities)',requires:['SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED'],format:'PERCENT'},
 {key:'SALES_PIPELINE_COVERAGE',label:'Qualified open pipeline coverage',description:'Snapshot value of qualified OPEN opportunities divided by confirmed positive same-horizon sales target.',formula:'SUM(qualified OPEN opportunity value) / confirmed target',requires:['SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED','SALES_OPEN_PIPELINE_VALUE'],format:'COUNT'},
 {key:'SALES_WIN_RATE',label:'Closed opportunity win rate',description:'Distinct qualified WON opportunities divided by all qualified WON and LOST opportunities.',formula:'COUNT(qualified WON) / COUNT(qualified WON or LOST)',requires:['SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED'],format:'PERCENT'},
 {key:'SALES_PER_REPRESENTATIVE',label:'Revenue per sales representative',description:'Governed revenue divided by distinct confirmed sales representatives in the selected period.',formula:'net revenue / COUNT(DISTINCT sales representative)',requires:['REVENUE','SALES_REPRESENTATIVE'],format:'CURRENCY'},
 {key:'SALES_TARGET_ATTAINMENT',label:'Sales target attainment',description:'Actual governed net revenue divided by the confirmed positive sales target for the exact selected reporting period.',formula:'governed net revenue / confirmed sales target',requires:['REVENUE','TIME'],format:'PERCENT'},
 {key:'SALES_BUDGET_VARIANCE',label:'Sales budget variance',description:'Actual governed net revenue less the confirmed revenue budget for the exact selected period.',formula:'governed net revenue - confirmed revenue budget',requires:['REVENUE','TIME'],format:'CURRENCY'},
 {key:'SALES_PER_SELLING_DAY',label:'Revenue per eligible selling day',description:'Governed net revenue divided by the explicitly confirmed number of eligible selling days for the selected period.',formula:'net revenue / confirmed eligible selling days',requires:['REVENUE','TIME'],format:'CURRENCY'},
 {key:'SALES_REVENUE_PER_TRANSACTION',label:'Revenue per transaction',description:'Governed net revenue divided by distinct confirmed transaction identifiers.',formula:'net revenue / COUNT(DISTINCT transaction identifier)',requires:['REVENUE','IDENTIFIER'],format:'CURRENCY'},
 {key:'SALES_REVENUE_PER_CUSTOMER',label:'Revenue per customer',description:'Confirmed period net revenue per distinct purchasing customer.',formula:'revenue / COUNT(DISTINCT customer)',requires:['REVENUE','CUSTOMER'],format:'CURRENCY'},
 {key:'SALES_UNITS_PER_ORDER',label:'Units per order',description:'Confirmed net units divided by distinct orders.',formula:'net units / COUNT(DISTINCT order)',requires:['QUANTITY','ORDER'],format:'COUNT'},
];

/** All data is derived from the already-confirmed revenue definition; no raw revenue arithmetic. */

const isoDate=(day:number)=>new Date(day*86400000).toISOString().slice(0,10);
const dayNumber=(date:string)=>Math.trunc(Date.parse(date+'T00:00:00.000Z')/86400000);
const unavailable=(reason:string):SalesWindowResult=>({status:'UNAVAILABLE',value:null,reason});
export function calculateSalesExtendedMetrics(ctx:SalesMetricContext,semantics:MetricSemantics,allHistory:DashboardRow[],historyConfirmed:boolean,options:{salesTopN?:number;salesConcentrationConcept?:'CUSTOMER'|'PRODUCT'|'CHANNEL'|'GEOGRAPHY'|'CATEGORY';salesDiscountBasisConfirmed?:boolean;salesRefundBasisConfirmed?:boolean;salesReturnBasisConfirmed?:boolean;salesTargetAmount?:number;salesBudgetAmount?:number;salesEligibleSellingDays?:number;salesPlanningPeriodStart?:string;salesPlanningPeriodEnd?:string;salesPlanningBasisConfirmed?:boolean;salesRepresentativeAttributionConfirmed?:boolean;salesOpportunityCohortConfirmed?:boolean;salesPipelineSnapshotConfirmed?:boolean;salesCycleBasisConfirmed?:boolean;salesPriceVolumeBasisConfirmed?:boolean;salesVolatilityPeriodConfirmed?:boolean;salesGrowthContributionBasisConfirmed?:boolean;salesForecastBasisConfirmed?:boolean;salesForecastSeasonDays?:number;salesForecastHorizonDays?:number;salesCohortMonth?:string}={}):MetricOutcome[]{
 const field=(concept:string)=>{const m=eligibleMetricMappings(ctx.mappings,concept);return m.length===1?m[0].sourceField:null;};
 const selectedRevenue=calculateDashboardMetrics(ctx,semantics);
 const get=(key:string)=>selectedRevenue.find(m=>m.key===key);
 const time=field('TIME'),period=ctx.appliedFilters?.find(f=>f.type==='DATE_RANGE'&&f.field===time);
 const last=period?.end??(time&&ctx.timezone?ctx.rows.map(r=>dashboardBusinessDay(r[time],ctx.timezone!)).filter((v):v is string=>!!v).sort().at(-1):undefined);
 const lineage=(definition:MetricDefinition)=>({datasetVersionId:ctx.versionId,fields:definition.requires.flatMap(k=>field(k)?[field(k)!]:[]),rowCount:ctx.rows.length,period:period?.end?{start:period.value,end:period.end}:null,currency:ctx.currency,filters:ctx.appliedFilters??[],definitionVersion:'sales-v1-'+createHash('sha256').update(JSON.stringify({definition,semantics,historyConfirmed})).digest('hex').slice(0,20)});
 const ready=(key:string)=>get(key)?.status==='READY'?get(key)!.value:null;
 const metric=(definition:MetricDefinition,value:SalesWindowResult):MetricOutcome=>({key:definition.key,definition,lineage:{...lineage(definition),...(value.status==='READY'&&value.exactValue?{exactValue:value.exactValue,aggregation:definition.key==='SALES_MOVING_30D_AVERAGE'?'RATIO':'ADDITIVE'}:{})},status:value.status,value:value.value,reason:value.status==='UNAVAILABLE'?value.reason:null});
 // Preserve non-time selected filters across the full loaded history.
 const nonTime=(ctx.appliedFilters??[]).filter(f=>f.type!=='DATE_RANGE');
 const filteredHistory=allHistory.filter(row=>nonTime.every(f=>f.type==='MISSING'?row[f.field]===null||row[f.field]===undefined:row[f.field]!==null&&row[f.field]!==undefined&&String(row[f.field])===f.value));
 let series:SalesDay[]|null=null,invalidReason:string|null=null,observedStart:string|null=null;
 if(ctx.qualityStatus==='FAIL')invalidReason='Uploaded data failed quality validation.';
 else if(!time||!ctx.timezone||!last)invalidReason='Confirm a single transaction date field and business timezone.';
 else if(!historyConfirmed)invalidReason='Confirm that the loaded sales history covers all calendar days, including days with no transactions.';
 else if(!filteredHistory.length)invalidReason='No eligible sales history for the selected filters.';
 else{
  const grouped=new Map<string,DashboardRow[]>();
  for(const row of filteredHistory){const day=dashboardBusinessDay(row[time],ctx.timezone);if(!day){invalidReason='Sales history contains invalid business dates.';break;}const group=grouped.get(day)??[];group.push(row);grouped.set(day,group);}
  if(!invalidReason){
   observedStart=[...grouped.keys()].sort()[0]??null;
   const start=observedStart?dayNumber(observedStart):0,end=dayNumber(last);
   if(!observedStart||end<start||end-start>3659)invalidReason='Confirmed history must contain the reporting end date and no more than ten years of daily periods.';
   else{
    series=[];
    for(let n=start;n<=end;n++){
     const day=isoDate(n),dailyRows=grouped.get(day)??[];
     if(!dailyRows.length){series.push({date:day,revenue:0,exactRevenue:'0'});continue;}
     const revenue=calculateDashboardMetrics({...ctx,rows:dailyRows,appliedFilters:[]},semantics).find(m=>m.key==='REVENUE');
     if(revenue?.status!=='READY'||revenue.value===null){invalidReason='Historical sales revenue could not be validated for every transaction date.';break;}
     series.push({date:day,revenue:revenue.value,exactRevenue:revenue.lineage.exactValue});
    }
   }
  }
 }
 return SALES_EXTENDED_DEFINITIONS.map(def=>{
  if(ctx.qualityStatus==='FAIL')return metric(def,unavailable('Uploaded data failed quality validation.'));
  if(def.key==='SALES_CONTRIBUTION_SHARE'||def.key==='SALES_REVENUE_RANK'){
   const groupFilters=(ctx.appliedFilters??[]).filter(f=>f.type==='CATEGORY');
   if(groupFilters.length!==1)return metric(def,unavailable('Apply exactly one confirmed category filter to select a segment for contribution or ranking.'));
   const group=groupFilters[0],selected=ready('REVENUE');
   if(selected===null||!ctx.mappings.some(m=>m.sourceField===group.field&&m.role!=='IGNORE'&&['CONFIRMED','AUTO_CONFIRMED'].includes(m.status)))return metric(def,unavailable('Confirm segment dimension and governed revenue.'));
   const otherFilters=(ctx.appliedFilters??[]).filter(f=>f!==group);
   const population=allHistory.filter(row=>otherFilters.every(f=>f.type==='DATE_RANGE'?Boolean(f.end&&ctx.timezone&&dashboardBusinessDay(row[f.field],ctx.timezone)!>=f.value&&dashboardBusinessDay(row[f.field],ctx.timezone)!<=f.end):f.type==='MISSING'?row[f.field]===null||row[f.field]===undefined:String(row[f.field])===f.value));
   const grouped=new Map<string,DashboardRow[]>();
   for(const row of population){const value=row[group.field];if(value===null||value===undefined||!String(value).trim())return metric(def,unavailable('All segment identities must be present in the reporting population.'));const k=String(value);const arr=grouped.get(k)??[];arr.push(row);grouped.set(k,arr);}
   const values=[] as {id:string;revenue:number}[];
   for(const [id,rows] of grouped){const m=calculateDashboardMetrics({...ctx,rows,appliedFilters:otherFilters},semantics).find(v=>v.key==='REVENUE');if(m?.status!=='READY'||m.value===null)return metric(def,unavailable('All segment revenues must be valid under the same accounting rules.'));values.push({id,revenue:m.value});}
   const ordered=salesRankedSegments(values),total=values.reduce((a,b)=>a+b.revenue,0),chosen=values.find(v=>v.id===group.value);
   if(!ordered||!chosen||!Number.isFinite(total)||total<=0)return metric(def,unavailable('Valid comparable segment totals with positive overall sales are required.'));
   if(def.key==='SALES_CONTRIBUTION_SHARE')return metric(def,{status:'READY',value:selected/total});
   return metric(def,{status:'READY',value:values.filter(v=>v.revenue>chosen.revenue).length+1});
  }
  if(def.key==='SALES_DISCOUNT_RATE'||def.key==='SALES_REFUND_RATE'||def.key==='SALES_RETURN_RATE'){
   const needed=def.key==='SALES_DISCOUNT_RATE'?['DISCOUNT','PRE_DISCOUNT_SALES']:def.key==='SALES_REFUND_RATE'?['REFUND','REFUND_ELIGIBLE_SALES']:['RETURN_QUANTITY','GROSS_SOLD_QUANTITY'];
   const confirmed=def.key==='SALES_DISCOUNT_RATE'?options.salesDiscountBasisConfirmed:def.key==='SALES_REFUND_RATE'?options.salesRefundBasisConfirmed:options.salesReturnBasisConfirmed;
   if(confirmed!==true)return metric(def,unavailable('Confirm the numerator and denominator describe the same sales population and period, with no duplicated amounts.'));
   if(needed.some(key=>!field(key)))return metric(def,unavailable('Confirm distinct source columns for the required numerator and denominator.'));
   if(def.key!=='SALES_RETURN_RATE'&&(ctx.currencyMode!=='SINGLE'||!ctx.currency))return metric(def,unavailable('Confirm one sales currency and its monetary amounts.'));
   if(def.key!=='SALES_RETURN_RATE'&&['ORDER_ITEM','INVOICE_ITEM'].includes(ctx.grain)&&semantics.rowAmountsConfirmed!==true)return metric(def,unavailable('Confirm monetary amounts are per line rather than repeated order or invoice totals.'));
   if(semantics.cancellationTreatment==='UNKNOWN')return metric(def,unavailable('Confirm cancelled-order treatment before computing rates.'));
   if(get('REVENUE')?.status!=='READY')return metric(def,unavailable('The associated net sales revenue definition must be validated.'));
   if(def.key==='SALES_RETURN_RATE'&&semantics.returnTreatment==='UNKNOWN')return metric(def,unavailable('Confirm whether sales quantities already exclude returns.'));
   let rows=ctx.rows;
   if(semantics.cancellationTreatment==='EXCLUDE_ROWS'){
    const status=field('STATUS');
    if(ctx.grain!=='ORDER'||!status)return metric(def,unavailable('Cancelled-row exclusion requires order-grain data and one confirmed status.'));
    const known=new Set(['CANCELLED','CANCELED','VOID','VOIDED','COMPLETE','COMPLETED','PAID','FULFILLED','SHIPPED','PROCESSING','PENDING','OPEN']);
    if(rows.some(row=>!known.has(String(row[status]).trim().toUpperCase())))return metric(def,unavailable('Unrecognized order statuses must be resolved.'));
    rows=rows.filter(row=>!['CANCELLED','CANCELED','VOID','VOIDED'].includes(String(row[status]).trim().toUpperCase()));
   }
   const projected=projectDashboardBusinessRows(rows,ctx.mappings);
   let numerator=0,denominator=0;
   for(const row of projected){
    const a=row[needed[0]],b=row[needed[1]];
    if(typeof a!=='number'||typeof b!=='number'||!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<0)
     return metric(def,unavailable('Numerator and denominator values must be complete, finite, and nonnegative.'));
    numerator+=a;denominator+=b;
   }
   if(!Number.isFinite(numerator)||!Number.isFinite(denominator))return metric(def,unavailable('Sales totals exceed supported numeric precision.'));
   if(def.key==='SALES_RETURN_RATE'&&(projected.some(row=>!Number.isSafeInteger(row[needed[0]] as number)||!Number.isSafeInteger(row[needed[1]] as number))))
    return metric(def,unavailable('Gross sold and returned quantities must be confirmed whole units.'));
   const answer=def.key==='SALES_DISCOUNT_RATE'?salesDiscountRate(numerator,denominator):def.key==='SALES_REFUND_RATE'?salesRefundRate(numerator,denominator):salesReturnRate(numerator,denominator);
   return metric(def,answer);
  }
  if(def.key==='SALES_TOP_N_CONCENTRATION'){
   const concept=options.salesConcentrationConcept,n=options.salesTopN;
   if(!concept||!Number.isSafeInteger(n)||!n||n<1||n>100)return metric(def,unavailable('Confirm a business grouping dimension and a top-N count between 1 and 100.'));
   const dimension=field(concept),net=ready('REVENUE');
   if(!dimension||net===null)return metric(def,unavailable('Confirm the selected grouping dimension and governed net revenue.'));
   if(!ctx.rows.length)return metric(def,unavailable('No sales records match the selected filters.'));
   const groups=new Map<string,DashboardRow[]>();
   for(const row of ctx.rows){const v=row[dimension];if(v===null||v===undefined||!String(v).trim())return metric(def,unavailable('Group identifiers cannot be missing.'));const id=String(v),list=groups.get(id)??[];list.push(row);groups.set(id,list);}
   const entries=[] as {id:string;revenue:number}[];
   for(const [id,rows] of groups){const outcome=calculateDashboardMetrics({...ctx,rows},semantics).find(x=>x.key==='REVENUE');if(outcome?.status!=='READY'||outcome.value===null)return metric(def,unavailable('A grouped revenue amount cannot be validated.'));entries.push({id,revenue:outcome.value});}
   const result=salesTopNConcentration(entries,n);
   return metric(def,result);
  }

  if(['SALES_FORECAST_MAE','SALES_FORECAST_RMSE','SALES_FORECAST_WAPE','SALES_FORECAST_GROWTH'].includes(def.key)){
   const season=options.salesForecastSeasonDays,horizon=options.salesForecastHorizonDays;
   if(!historyConfirmed||options.salesForecastBasisConfirmed!==true||!series||invalidReason||ready('REVENUE')===null)
    return metric(def,unavailable('Confirm complete consecutive daily sales history, consistent net revenue and forecast cadence.'));
   if(!season||!Number.isSafeInteger(season)||!horizon||!Number.isSafeInteger(horizon)||horizon>season)
    return metric(def,unavailable('Confirm valid seasonal cadence and a horizon no longer than the season.'));
   // Historical holdout is strictly earlier than the forecast origin, so no future observations leak into the forecast.
   const result=salesSeasonalNaiveForecast(series.map(v=>v.revenue),season,horizon);
   if(result.status!=='READY')return metric(def,unavailable(result.reason));
   if(def.key==='SALES_FORECAST_MAE')return metric(def,result.backtest.status==='READY'?{status:'READY',value:result.backtest.mae}:unavailable('Holdout validation failed.'));
   if(def.key==='SALES_FORECAST_RMSE')return metric(def,result.backtest.status==='READY'?{status:'READY',value:result.backtest.rmse}:unavailable('Holdout validation failed.'));
   if(def.key==='SALES_FORECAST_WAPE')
    return metric(def,result.backtest.status==='READY'&&result.backtest.wape!==null?{status:'READY',value:result.backtest.wape}:unavailable('Forecast holdout actual revenue has a zero denominator.'));
   const previous=series.slice(-horizon).reduce((a,v)=>a+v.revenue,0),next=result.forecast.reduce((a,v)=>a+v,0);
   if(previous<=0)return metric(def,unavailable('Recent horizon revenue must be positive for forecast growth.'));
   return metric(def,{status:'READY',value:next/previous-1});
  }
  if(def.key==='SALES_COHORT_REVENUE_PER_ACTIVE_CUSTOMER'){
   const customer=field('CUSTOMER'),order=field('ORDER'),timeField=field('TIME'),cohort=options.salesCohortMonth;
   if(!historyConfirmed||!cohort||!/^\d{4}-(0[1-9]|1[0-2])$/.test(cohort)||!customer||!order||!timeField||!ctx.timezone)
    return metric(def,unavailable('Confirm complete purchase history and select a first-purchase cohort month.'));
   if(ready('REVENUE')===null||ctx.currencyMode!=='SINGLE')return metric(def,unavailable('Confirm one net revenue currency for the selected period.'));
   const first=new Map<string,string>(),orderOwners=new Map<string,string>();
   const history=allHistory.filter(row=>(ctx.appliedFilters??[]).filter(f=>f.type!=='DATE_RANGE'&&f.field!==customer).every(f=>f.type==='MISSING'?row[f.field]===null||row[f.field]===undefined:String(row[f.field])===f.value));
   for(const row of history){
    const c=row[customer],o=row[order],day=dashboardBusinessDay(row[timeField],ctx.timezone);
    if(c===null||c===undefined||!String(c).trim()||o===null||o===undefined||!String(o).trim()||!day)return metric(def,unavailable('Customer, order and purchase-date history must be complete.'));
    const id=String(c),orderId=String(o),owner=orderOwners.get(orderId);
    if(owner&&owner!==id)return metric(def,unavailable('Order IDs must not refer to conflicting customers.'));
    orderOwners.set(orderId,id);
    if(!first.has(id)||day<first.get(id)!)first.set(id,day);
   }
   const members=new Set([...first].filter(([,day])=>day.slice(0,7)===cohort).map(([id])=>id));
   const active=ctx.rows.filter(row=>members.has(String(row[customer])));
   const customers=new Set(active.map(row=>String(row[customer])));
   if(!active.length||!customers.size)return metric(def,unavailable('No active customers from this cohort in the selected reporting period.'));
   const revenue=calculateDashboardMetrics({...ctx,rows:active},semantics).find(m=>m.key==='REVENUE');
   if(revenue?.status!=='READY'||revenue.value===null)return metric(def,unavailable('The selected cohort revenue cannot be validated.'));
   return metric(def,salesCohortRevenuePerActiveCustomer(revenue.value,customers.size));
  }
  if(def.key==='SALES_VOLATILITY'){
   if(options.salesVolatilityPeriodConfirmed!==true)return metric(def,unavailable('Confirm complete daily sales history and consistent calendar-day observation periods.'));
   const dates=(ctx.appliedFilters??[]).filter(f=>f.type==='DATE_RANGE');
   if(!time||dates.length!==1||!dates[0].end||dates[0].field!==time||!series||invalidReason)return metric(def,unavailable(invalidReason??'Confirm a selected date range and complete business-day history.'));
   const begin=dayNumber(dates[0].value),end=dayNumber(dates[0].end);
   if(!Number.isSafeInteger(begin)||!Number.isSafeInteger(end)||end<=begin)return metric(def,unavailable('At least two consecutive calendar days are required.'));
   const byDay=new Map(series.map(entry=>[entry.date,entry.revenue]));
   const values:number[]=[];
   for(let n=begin;n<=end;n++){
    const value=byDay.get(isoDate(n));if(value===undefined)return metric(def,unavailable('The reporting period has incomplete daily observations.'));
    values.push(value);
   }
   if(ready('REVENUE')===null)return metric(def,unavailable('Confirm governed net revenue.'));
   return metric(def,salesVolatility(values));
  }
  if(def.key==='SALES_GROWTH_CONTRIBUTION'){
   if(options.salesGrowthContributionBasisConfirmed!==true)return metric(def,unavailable('Confirm the selected segment, complete comparison periods and comparable revenue bases.'));
   const dateFilters=(ctx.appliedFilters??[]).filter(f=>f.type==='DATE_RANGE'),categoryFilters=(ctx.appliedFilters??[]).filter(f=>f.type==='CATEGORY');
   if(dateFilters.length!==1||categoryFilters.length!==1||!time||!ctx.timezone||dateFilters[0].field!==time||!dateFilters[0].end||!field('REVENUE'))
    return metric(def,unavailable('Select exactly one date range and one confirmed segment filter.'));
   const start=dayNumber(dateFilters[0].value),end=dayNumber(dateFilters[0].end),span=end-start+1;
   if(!Number.isSafeInteger(span)||span<1||span>3660)return metric(def,unavailable('Invalid comparison period.'));
   const priorStart=isoDate(start-span),priorEnd=isoDate(start-1);
   const segment=categoryFilters[0];
   if(!ctx.mappings.some(m=>m.sourceField===segment.field&&m.status==='CONFIRMED'&&m.role!=='IGNORE'))return metric(def,unavailable('Confirm the segment dimension.'));
   const other=(ctx.appliedFilters??[]).filter(f=>f!==segment&&f.type!=='DATE_RANGE');
   const selected=allHistory.filter(row=>other.every(f=>f.type==='MISSING'?row[f.field]===null||row[f.field]===undefined:String(row[f.field])===f.value));
   const sum=(from:string,to:string,segmentOnly:boolean):number|null=>{
    const rows=selected.filter(row=>{const day=dashboardBusinessDay(row[time],ctx.timezone!);return day!==null&&day>=from&&day<=to&&(!segmentOnly||String(row[segment.field])===segment.value);});
    if(!rows.length)return 0;
    const outcome=calculateDashboardMetrics({...ctx,rows,appliedFilters:[]},semantics).find(m=>m.key==='REVENUE');
    return outcome?.status==='READY'?outcome.value:null;
   };
   const totalOld=sum(priorStart,priorEnd,false),totalNow=sum(dateFilters[0].value,dateFilters[0].end,false),segmentOld=sum(priorStart,priorEnd,true),segmentNow=sum(dateFilters[0].value,dateFilters[0].end,true);
   if([totalOld,totalNow,segmentOld,segmentNow].some(v=>v===null))return metric(def,unavailable('Comparable governed revenue could not be calculated for all four populations.'));
   return metric(def,salesGrowthContribution(segmentNow!-segmentOld!,totalNow!-totalOld!));
  }
  if(def.key==='SALES_AVG_CYCLE_DAYS'){
   if(options.salesCycleBasisConfirmed!==true||options.salesOpportunityCohortConfirmed!==true)return metric(def,unavailable('Confirm a complete opportunity cohort and open-to-close calendar-date basis.'));
   const id=field('SALES_OPPORTUNITY_ID'),stage=field('SALES_OPPORTUNITY_STAGE'),qualified=field('SALES_OPPORTUNITY_QUALIFIED'),opened=field('SALES_OPPORTUNITY_OPENED'),closed=field('SALES_OPPORTUNITY_CLOSED');
   if(!id||!stage||!qualified||!opened||!closed||!ctx.timezone)return metric(def,unavailable('Confirm CRM opportunity identities, stage, qualification, opening and closing dates, and business timezone.'));
   const seen=new Set<string>(),elapsed:number[]=[];
   for(const row of ctx.rows){
    const key=row[id];if(key===null||key===undefined||!String(key).trim()||seen.has(String(key)))return metric(def,unavailable('Opportunity IDs must be complete and unique.'));seen.add(String(key));
    const st=String(row[stage]??'').trim().toUpperCase(),q=row[qualified];
    if(!['WON','LOST','OPEN'].includes(st)||(q!==true&&q!==false&&q!==1&&q!==0))return metric(def,unavailable('Opportunity stages and qualification flags are invalid.'));
    if(!(q===true||q===1)||st==='OPEN')continue;
    const first=dashboardBusinessDay(row[opened],ctx.timezone),lastDay=dashboardBusinessDay(row[closed],ctx.timezone);
    if(!first||!lastDay||lastDay<first)return metric(def,unavailable('Qualified closed opportunities need valid opening and closing dates in chronological order.'));
    elapsed.push(dayNumber(lastDay)-dayNumber(first));
   }
   return metric(def,salesAverageCycleDays(elapsed));
  }
  if(def.key==='SALES_PRICE_EFFECT'||def.key==='SALES_VOLUME_EFFECT'||def.key==='SALES_PRODUCT_MIX_EFFECT'){
   if(options.salesPriceVolumeBasisConfirmed!==true)return metric(def,unavailable('Confirm comparable product units, net sales and identical products for both periods.'));
   const product=field('PRODUCT'),timeField=field('TIME'),quantity=field('QUANTITY'),dateFilters=(ctx.appliedFilters??[]).filter(f=>f.type==='DATE_RANGE');
   if(!product||!timeField||!quantity||ctx.currencyMode!=='SINGLE'||!ctx.currency||!ctx.timezone||dateFilters.length!==1||!dateFilters[0].end||dateFilters[0].field!==timeField)
    return metric(def,unavailable('Confirm single currency, product, quantity, date and an explicit reporting period.'));
   if(!['ORDER_ITEM','INVOICE_ITEM'].includes(ctx.grain)||semantics.rowAmountsConfirmed!==true)return metric(def,unavailable('Comparable product sales require confirmed line-item revenue and quantities.'));
   const start=dayNumber(dateFilters[0].value),end=dayNumber(dateFilters[0].end),duration=end-start+1;
   if(!Number.isFinite(duration)||duration<1||duration>3660)return metric(def,unavailable('Reporting date range must be valid.'));
   const previousStart=isoDate(start-duration),previousEnd=isoDate(start-1);
   const otherFilters=(ctx.appliedFilters??[]).filter(f=>f.type!=='DATE_RANGE');
   const selected=allHistory.filter(row=>{
    if(!otherFilters.every(f=>f.type==='MISSING'?row[f.field]===null||row[f.field]===undefined:String(row[f.field])===f.value))return false;
    const day=dashboardBusinessDay(row[timeField],ctx.timezone!);
    return !!day&&day>=previousStart&&day<=dateFilters[0].end!;
   });
   const groups=(rangeStart:string,rangeEnd:string):SalesProductPeriod[]|null=>{
    const buckets=new Map<string,DashboardRow[]>();
    for(const row of selected){
     const day=dashboardBusinessDay(row[timeField],ctx.timezone!);if(!day||day<rangeStart||day>rangeEnd)continue;
     const p=row[product];if(p===null||p===undefined||!String(p).trim())return null;
     const key=String(p),arr=buckets.get(key)??[];arr.push(row);buckets.set(key,arr);
    }
    const totals:SalesProductPeriod[]=[];
    for(const [key,rows] of buckets){
     const outcomes=calculateDashboardMetrics({...ctx,rows,appliedFilters:[]},semantics);
     const amount=outcomes.find(m=>m.key==='REVENUE'),units=outcomes.find(m=>m.key==='UNITS');
     if(amount?.status!=='READY'||units?.status!=='READY'||amount.value===null||units.value===null)return null;
     totals.push({product:key,revenue:amount.value,quantity:units.value});
    }
    return totals;
   };
   const prior=groups(previousStart,previousEnd),current=groups(dateFilters[0].value,dateFilters[0].end);
   if(!prior||!current)return metric(def,unavailable('Product totals are incomplete or unconfirmed.'));
   const result=salesPriceVolumeDecomposition(prior,current);
   if(result.status!=='READY')return metric(def,unavailable(result.reason));
   if(def.key==='SALES_PRICE_EFFECT')return metric(def,{status:'READY',value:result.priceEffect});
   if(def.key==='SALES_PRODUCT_MIX_EFFECT'){
    const previousTotal=prior.reduce((sum,item)=>sum+item.quantity,0),currentTotal=current.reduce((sum,item)=>sum+item.quantity,0);
    if(previousTotal<=0||currentTotal<=0)return metric(def,unavailable('Both periods require positive comparable total units.'));
    const previousMap=new Map(prior.map(item=>[item.product,item]));
    const mix=current.reduce((sum,item)=>{
     const baseline=previousMap.get(item.product)!;
     return sum+(item.quantity-currentTotal*baseline.quantity/previousTotal)*(baseline.revenue/baseline.quantity);
    },0);
    return metric(def,Number.isFinite(mix)?{status:'READY',value:mix}:unavailable('Product mix calculation is invalid.'));
   }
   return metric(def,{status:'READY',value:result.volumeEffect});
  }
  if(def.key==='SALES_CONVERSION_RATE'||def.key==='SALES_PIPELINE_COVERAGE'||def.key==='SALES_WIN_RATE'){
   if(options.salesOpportunityCohortConfirmed!==true)return metric(def,unavailable('Confirm one complete, deduplicated opportunity cohort with explicitly defined qualification and outcomes.'));
   const id=field('SALES_OPPORTUNITY_ID'),stage=field('SALES_OPPORTUNITY_STAGE'),qualified=field('SALES_OPPORTUNITY_QUALIFIED');
   if(!id||!stage||!qualified)return metric(def,unavailable('Confirm opportunity ID, opportunity stage, and qualified flag mappings.'));
   if(!ctx.rows.length)return metric(def,unavailable('No opportunities in the selected population.'));
   const opportunities=new Set<string>();let won=0,lost=0,eligible=0,openValue=0;
   const pipelineField=field('SALES_OPEN_PIPELINE_VALUE');
   if(def.key==='SALES_PIPELINE_COVERAGE'){
    if(options.salesPipelineSnapshotConfirmed!==true||!pipelineField||ctx.currencyMode!=='SINGLE'||!ctx.currency)
     return metric(def,unavailable('Confirm one consistent pipeline snapshot, its opportunity-value field, and currency.'));
    const dateFilters=(ctx.appliedFilters??[]).filter(f=>f.type==='DATE_RANGE');
    if(options.salesPlanningBasisConfirmed!==true||!Number.isFinite(options.salesTargetAmount)||!(options.salesTargetAmount!>0)||dateFilters.length!==1||
      dateFilters[0].field!==field('TIME')||dateFilters[0].value!==options.salesPlanningPeriodStart||dateFilters[0].end!==options.salesPlanningPeriodEnd||
      (ctx.appliedFilters??[]).some(f=>f.type!=='DATE_RANGE'))
     return metric(def,unavailable('Confirm a positive sales target for the selected pipeline horizon and matching unsegmented period.'));
   }
   for(const row of ctx.rows){
    const identity=row[id],rawStage=row[stage],rawQualified=row[qualified];
    if(identity===null||identity===undefined||!String(identity).trim()||typeof identity==='number'&&!Number.isSafeInteger(identity))
     return metric(def,unavailable('Opportunity identifiers must be complete and precise.'));
    const key=String(identity);if(opportunities.has(key))return metric(def,unavailable('Each opportunity must occur once; duplicated snapshot rows would overcount opportunities.'));
    opportunities.add(key);
    const st=typeof rawStage==='string'?rawStage.trim().toUpperCase():null;
    if(!st||!['WON','LOST','OPEN'].includes(st))return metric(def,unavailable('Opportunity stages must be explicitly WON, LOST, or OPEN.'));
    if(rawQualified!==true&&rawQualified!==false&&rawQualified!==1&&rawQualified!==0)
     return metric(def,unavailable('Qualification flag must be true/false or 1/0.'));
    const q=rawQualified===true||rawQualified===1;if(q)eligible++;
    if(q&&st==='WON')won++;
    if(q&&st==='LOST')lost++;
    if(def.key==='SALES_PIPELINE_COVERAGE'){
     const amount=row[pipelineField!];
     if(typeof amount!=='number'||!Number.isFinite(amount)||amount<0)return metric(def,unavailable('Pipeline values must be complete, nonnegative and finite.'));
     if(q&&st==='OPEN')openValue+=amount;
    }
   }
   const answer=def.key==='SALES_CONVERSION_RATE'?salesConversionRate(won,eligible):
     def.key==='SALES_WIN_RATE'?salesWinRate(won,lost):salesPipelineCoverage(openValue,options.salesTargetAmount!);
   return metric(def,answer);
  }
  if(def.key==='SALES_PER_REPRESENTATIVE'||def.key==='SALES_REVENUE_PER_TRANSACTION'){
   const identifierField=field(def.key==='SALES_PER_REPRESENTATIVE'?'SALES_REPRESENTATIVE':'IDENTIFIER'),revenue=ready('REVENUE');
   if(!identifierField||revenue===null)return metric(def,unavailable('Confirm net revenue and a unique source field containing the appropriate representative or transaction identifiers.'));
   if(def.key==='SALES_PER_REPRESENTATIVE'&&options.salesRepresentativeAttributionConfirmed!==true)return metric(def,unavailable('Confirm that each revenue amount is attributed once to the accountable representative, without duplicated attribution.'));
   const ids=new Set<string>();
   for(const row of ctx.rows){const id=row[identifierField];if(id===null||id===undefined||!String(id).trim()||typeof id==='number'&&!Number.isSafeInteger(id))return metric(def,unavailable('Every selected record must have a complete, precise representative or transaction identity.'));ids.add(String(id));}
   return metric(def,def.key==='SALES_PER_REPRESENTATIVE'?salesPerRepresentative(revenue,ids.size):salesRevenuePerTransaction(revenue,ids.size));
  }
  if(def.key==='SALES_TARGET_ATTAINMENT'||def.key==='SALES_BUDGET_VARIANCE'||def.key==='SALES_PER_SELLING_DAY'){
   const revenue=ready('REVENUE'),dates=(ctx.appliedFilters??[]).filter(f=>f.type==='DATE_RANGE'),start=options.salesPlanningPeriodStart,end=options.salesPlanningPeriodEnd;
   if(revenue===null)return metric(def,unavailable('The uploaded sales revenue is not confirmed.'));
   if(options.salesPlanningBasisConfirmed!==true||dates.length!==1||!dates[0].end||dates[0].value!==start||dates[0].end!==end||!ctx.timezone||!field('TIME')||dates[0].field!==field('TIME'))
    return metric(def,unavailable('Confirm the exact reporting period and that the target, budget or selling-day count refers to that same period and population.'));
   if((ctx.appliedFilters??[]).some(f=>f.type!=='DATE_RANGE'))return metric(def,unavailable('Targets, budgets and selling-day counts cannot be applied to category-filtered sales without segment-specific planning values.'));
   if(def.key==='SALES_TARGET_ATTAINMENT')return metric(def,options.salesTargetAmount===undefined?unavailable('Confirm the matching positive sales target.'):salesTargetAttainment(revenue,options.salesTargetAmount));
   if(def.key==='SALES_BUDGET_VARIANCE')return metric(def,options.salesBudgetAmount===undefined?unavailable('Confirm the matching nonnegative revenue budget.'):salesBudgetVariance(revenue,options.salesBudgetAmount));
   const length=Math.round((Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000)+1;
   const eligible=options.salesEligibleSellingDays;
   if(typeof eligible!=='number'||!Number.isSafeInteger(eligible)||eligible<1||eligible>length)return metric(def,unavailable('Eligible selling days must be between one and the number of calendar days in the confirmed period.'));
   return metric(def,salesPerSellingDay(revenue,eligible));
  }
  if(def.key==='SALES_REVENUE_PER_CUSTOMER'){
   const a=ready('REVENUE'),b=ready('CUSTOMERS');
   return metric(def,a!==null&&b!==null?salesRevenuePerCustomer(a,b):unavailable('Confirm governed revenue and distinct customer identities.'));
  }
  if(def.key==='SALES_UNITS_PER_ORDER'){
   const a=ready('UNITS'),b=ready('ORDERS');
   return metric(def,a!==null&&b!==null?salesUnitsPerOrder(a,b):unavailable('Confirm governed units and distinct order identities.'));
  }
  if(invalidReason||!series||!last||!observedStart)return metric(def,unavailable(invalidReason??'Sales history unavailable.'));
  if(ready('REVENUE')===null)return metric(def,unavailable('The selected sales revenue definition has not been confirmed.'));
  let result:SalesWindowResult;
  switch(def.key){
   case 'SALES_MTD':result=salesToDate(series,last,'MONTH',ctx.arithmetic);break;
   case 'SALES_QTD':result=salesToDate(series,last,'QUARTER',ctx.arithmetic);break;
   case 'SALES_YTD':result=salesToDate(series,last,'YEAR',ctx.arithmetic);break;
   case 'SALES_ROLLING_30D':result=salesRollingRevenue(series,last,30,ctx.arithmetic);break;
   case 'SALES_ROLLING_12M':{
    const year=Number(last.slice(0,4)),month=Number(last.slice(5,7)),day=Number(last.slice(8,10));
    // Match calendar anniversaries, aligning month ends across leap years.
    const currentMonthEnd=new Date(Date.UTC(year,month,0)).getUTCDate();
    const priorMonthEnd=new Date(Date.UTC(year-1,month,0)).getUTCDate();
    const priorDay=day===currentMonthEnd?priorMonthEnd:Math.min(day,priorMonthEnd);
    const date=new Date(Date.UTC(year-1,month-1,priorDay+1));
    const begin=isoDate(Math.max(dayNumber(observedStart),Math.trunc(date.getTime()/86400000)));
    if(begin!==date.toISOString().slice(0,10))result=unavailable('Twelve calendar months of confirmed history are required.');
    else result=salesRollingRevenue(series,last,dayNumber(last)-dayNumber(begin)+1,ctx.arithmetic);
    break;
   }
   case 'SALES_MOVING_30D_AVERAGE':result=salesMovingDailyAverage(series,last,30,ctx.arithmetic);break;
   case 'SALES_CUMULATIVE':result=salesRollingRevenue(series,last,dayNumber(last)-dayNumber(observedStart)+1,ctx.arithmetic);break;
   case 'SALES_CAGR':{
    const firstYear=Number(observedStart.slice(0,4)),lastYear=Number(last.slice(0,4));
    const fullYears=[] as {year:number;revenue:number}[];
    for(let year=firstYear;year<=lastYear;year++){
     const start=year+'-01-01',end=year+'-12-31';
     if(observedStart>start||last<end)continue;
     const amount=salesPeriodRevenue(series,{start,end},ctx.arithmetic);
     if(amount.status==='READY')fullYears.push({year,revenue:amount.value});
    }
    result=fullYears.length>=2&&fullYears.at(-1)!.year>fullYears[0].year?salesCagr(fullYears[0].revenue,fullYears.at(-1)!.revenue,fullYears.at(-1)!.year-fullYears[0].year):unavailable('At least two complete calendar years of confirmed sales history are required.');
    break;
   }
   default:result=unavailable('Unsupported sales calculation.');
  }
  return metric(def,result);
 });
}

/** Sales-only confirmation rules are interpreted here, not in the shared analysis pipeline. */
type SalesCurrencyRules={currency:string|null;currencyMode:'SINGLE'|'MULTI'|'UNSPECIFIED'};
type SalesCurrencyFilter={type:'CATEGORY'|'DATE_RANGE'|'MISSING';field:string;value:string;end?:string};
export function resolveSalesCurrencyPopulation<Rules extends SalesCurrencyRules,Row extends Record<string,unknown>,Mapping extends {sourceField:string;canonicalConcept:string},Filter extends SalesCurrencyFilter>(
 enabled:boolean,mappings:readonly Mapping[],rows:readonly Row[],allHistory:Row[],rules:Rules,filters:Filter[],queryFilters:Filter[]
):{rules:Rules;historical:Row[];filters:Filter[];queryFilters:Filter[]}{
 let nextRules=rules,nextHistory=allHistory,nextFilters=filters,nextQueryFilters=queryFilters;
 if(enabled){
  const currencyFields=mappings.filter(mapping=>mapping.canonicalConcept==='CURRENCY');
  if(currencyFields.length===1&&rows.length){
   const field=currencyFields[0].sourceField,values=[...new Set(rows.map(row=>String(row[field]??'').trim().toUpperCase()))];
   if(values.length===1&&/^[A-Z]{3}$/.test(values[0])&&Intl.supportedValuesOf('currency').includes(values[0])){
    nextRules={...rules,currency:values[0],currencyMode:'SINGLE'} as Rules;
    nextHistory=allHistory.filter(row=>String(row[field]??'').trim().toUpperCase()===values[0]);
    if(rules.currencyMode==='MULTI'&&!filters.some(filter=>filter.field===field)){
     const currencyFilter={type:'CATEGORY',field,value:values[0]} as Filter;
     nextFilters=[...filters,currencyFilter];nextQueryFilters=[...queryFilters,currencyFilter];
    }
   }else nextRules={...rules,currency:null,currencyMode:'MULTI'} as Rules;
  }
 }
 return {rules:nextRules,historical:nextHistory,filters:nextFilters,queryFilters:nextQueryFilters};
}

/** Keep Sales metric-rule projection in the Sales metric module. */
export function salesExtendedMetricOptions(rules:{salesTopN?:number;salesConcentrationConcept?:'CUSTOMER'|'PRODUCT'|'CHANNEL'|'GEOGRAPHY'|'CATEGORY';salesDiscountBasisConfirmed?:boolean;salesRefundBasisConfirmed?:boolean;salesReturnBasisConfirmed?:boolean;salesTargetAmount?:number;salesBudgetAmount?:number;salesEligibleSellingDays?:number;salesPlanningPeriodStart?:string;salesPlanningPeriodEnd?:string;salesPlanningBasisConfirmed?:boolean;salesRepresentativeAttributionConfirmed?:boolean;salesOpportunityCohortConfirmed?:boolean;salesPipelineSnapshotConfirmed?:boolean;salesCycleBasisConfirmed?:boolean;salesPriceVolumeBasisConfirmed?:boolean;salesVolatilityPeriodConfirmed?:boolean;salesGrowthContributionBasisConfirmed?:boolean;salesForecastBasisConfirmed?:boolean;salesForecastSeasonDays?:number;salesForecastHorizonDays?:number;salesCohortMonth?:string}){
 return {salesTopN:rules.salesTopN,salesConcentrationConcept:rules.salesConcentrationConcept,salesDiscountBasisConfirmed:rules.salesDiscountBasisConfirmed,salesRefundBasisConfirmed:rules.salesRefundBasisConfirmed,salesReturnBasisConfirmed:rules.salesReturnBasisConfirmed,salesTargetAmount:rules.salesTargetAmount,salesBudgetAmount:rules.salesBudgetAmount,salesEligibleSellingDays:rules.salesEligibleSellingDays,salesPlanningPeriodStart:rules.salesPlanningPeriodStart,salesPlanningPeriodEnd:rules.salesPlanningPeriodEnd,salesPlanningBasisConfirmed:rules.salesPlanningBasisConfirmed,salesRepresentativeAttributionConfirmed:rules.salesRepresentativeAttributionConfirmed,salesOpportunityCohortConfirmed:rules.salesOpportunityCohortConfirmed,salesPipelineSnapshotConfirmed:rules.salesPipelineSnapshotConfirmed,salesCycleBasisConfirmed:rules.salesCycleBasisConfirmed,salesPriceVolumeBasisConfirmed:rules.salesPriceVolumeBasisConfirmed,salesVolatilityPeriodConfirmed:rules.salesVolatilityPeriodConfirmed,salesGrowthContributionBasisConfirmed:rules.salesGrowthContributionBasisConfirmed,salesForecastBasisConfirmed:rules.salesForecastBasisConfirmed,salesForecastSeasonDays:rules.salesForecastSeasonDays,salesForecastHorizonDays:rules.salesForecastHorizonDays,salesCohortMonth:rules.salesCohortMonth};
}

/** Sales-chart-only output shaping and period comparison, kept outside shared analysis orchestration. */
export function salesChartResult(
 outcomes:MetricOutcome[],rowCount:number,quantityUnit:string|undefined,
 periods:ComparisonPeriods|null,filters:AnalysisQuery['filters'],
 priorOutcomes:(filters:AnalysisQuery['filters'])=>MetricOutcome[]
):{outcomes:MetricOutcome[];comparison:Record<string,{current:number|null;previous:number|null;absolute:number|null;percentage:number|null}>|null}{
 const shaped=outcomes.map(metric=>rowCount?metric:{...metric,status:'UNAVAILABLE' as const,value:null,reason:'No rows match the selected filters.'})
  .map(metric=>metric.definition.requires.includes('QUANTITY')&&quantityUnit?{...metric,lineage:{...metric.lineage,unit:quantityUnit}}:metric);
 let comparison:Record<string,{current:number|null;previous:number|null;absolute:number|null;percentage:number|null}>|null=null;
 if(periods){
  const date=filters.find(filter=>filter.type==='DATE_RANGE')!;
  const previous=priorOutcomes(filters.map(filter=>filter===date?{...filter,value:periods.previous.start,end:periods.previous.end}:filter));
  comparison=Object.fromEntries(shaped.map(metric=>{const prior=previous.find(item=>item.key===metric.key),current=metric.status==='READY'?metric.value:null,previousValue=prior?.status==='READY'?prior.value:null;return [metric.key,{current,previous:previousValue,...(current!==null&&previousValue!==null?metricComparison(current,previousValue):{absolute:null,percentage:null})}];}));
 }
 return {outcomes:shaped,comparison};
}
/** Sales-owned entry point for extended metric execution and its rule-derived options. */
export function calculateSalesAnalysisExtendedMetrics(
 ctx:SalesMetricContext,semantics:MetricSemantics,allHistory:DashboardRow[],
 rules:Parameters<typeof salesExtendedMetricOptions>[0]&{salesHistoryConfirmed?:boolean}
):MetricOutcome[]{
 return calculateSalesExtendedMetrics(ctx,semantics,allHistory,rules.salesHistoryConfirmed===true,salesExtendedMetricOptions(rules));
}

/** Keep Sales currency-population policy invocation within the Sales analysis module. */
export function resolveSalesAnalysisPopulation<
 Rules extends SalesCurrencyRules,Row extends Record<string,unknown>,
 Mapping extends {sourceField:string;canonicalConcept:string},Filter extends SalesCurrencyFilter
>(
 enabled:boolean,mappings:readonly Mapping[],rows:readonly Row[],allHistory:Row[],
 rules:Rules,filters:Filter[],queryFilters:Filter[]
){
 return resolveSalesCurrencyPopulation(enabled,mappings,rows,allHistory,rules,filters,queryFilters);
}

/** Sales-owned analysis population preparation. Shared row selection remains generic;
 * this entry point composes it with Sales currency-population policy. */
export function prepareSalesAnalysisPopulation<Rules extends SalesCurrencyRules,Mapping extends {sourceField:string;canonicalConcept:string},Filter extends SalesCurrencyFilter>(input:{
 enabled:boolean;mappings:Mapping[];normalizedRows:DashboardRow[];
 dimensions:readonly {field:string;role:'DATE'|'DIMENSION'}[];timezone:string|null|undefined;
 historical:DashboardRow[];rules:Rules;filters:Filter[];queryFilters:Filter[];
}){
 const rows=selectAnalysisRows(input.normalizedRows,input.dimensions,input.timezone,input.filters as AnalysisQuery['filters']);
 const population=resolveSalesAnalysisPopulation(input.enabled,input.mappings,rows,input.historical,input.rules,input.filters,input.queryFilters);
 return {rows,...population};
}

/** Sales-owned chart shaping and comparison entry point; shared analysis supplies prior outcomes. */
export function salesChartAnalysisResult<Rules extends SalesCurrencyRules,Mapping extends {sourceField:string;canonicalConcept:string},Filter extends SalesCurrencyFilter>(input:{
 outcomes:MetricOutcome[];rowCount:number;quantityUnit:string|undefined;
 periods:ComparisonPeriods|null;filters:AnalysisQuery['filters'];
 normalizedRows:DashboardRow[];dimensions:{field:string;concept:string;role:'DATE'|'DIMENSION'}[];timezone:string|null|undefined;
 currencyEnabled:boolean;mappings:Mapping[];historical:DashboardRow[];rules:Rules;
 calculate:(subset:DashboardRow[],appliedFilters?:Filter[],calculationRules?:Rules)=>MetricOutcome[];
 engineVersion:number;quality:{status:'FAIL'|'PASS';issues:{code:string;message:string}[];warnings:{code:string;message:string}[];sourceRows:number;selectedRows:number;duplicateRows:number};
}){
 const priorOutcomes=(requestedFilters:AnalysisQuery['filters'])=>{
  const priorRows=selectAnalysisRows(input.normalizedRows,input.dimensions,input.timezone,requestedFilters);
  const priorPopulation=resolveSalesAnalysisPopulation(input.currencyEnabled,input.mappings,priorRows,input.historical,input.rules,requestedFilters as Filter[],requestedFilters as Filter[]);
  return input.calculate(priorRows,priorPopulation.filters,priorPopulation.rules);
 };
 const chart=salesChartResult(input.outcomes,input.rowCount,input.quantityUnit,input.periods,input.filters,priorOutcomes);
 return {engineVersion:input.engineVersion,quality:input.quality,outcomes:chart.outcomes,dimensions:input.dimensions,comparison:chart.comparison,...(input.periods?{comparisonPeriods:input.periods}:{})};
}

/** Sales-owned customer purchase and complete-history metric definitions. */
export const SALES_CUSTOMER_METRIC_DEFINITIONS:MetricDefinition[]=[
 {key:'NEW_CUSTOMERS',label:'New customers',description:'Customers whose first purchase in confirmed complete loaded history falls in the selected period.',formula:'COUNT(customers with first purchase in period)',requires:['CUSTOMER','ORDER','TIME'],format:'COUNT'},
 {key:'REPEAT_CUSTOMERS',label:'Repeat customers',description:'Customers with at least two distinct orders in the selected records.',formula:'COUNT(customers with distinct orders >= 2)',requires:['CUSTOMER','ORDER'],format:'COUNT'},
 {key:'REPEAT_PURCHASE_RATE',label:'Repeat purchase rate',description:'Repeat customers divided by active customers in the selected records.',formula:'repeat customers / active customers',requires:['CUSTOMER','ORDER'],format:'PERCENT'},
 {key:'RETAINED_CUSTOMERS',label:'Retained customers',description:'Customers active in both this period and the immediately preceding equal-length period.',formula:'COUNT(current customers INTERSECT previous-period customers)',requires:['CUSTOMER','ORDER','TIME'],format:'COUNT'},
 {key:'CUSTOMER_RETENTION_RATE',label:'Customer retention rate',description:'Previous-period active customers who also purchased in the selected period; not a churn prediction.',formula:'retained customers / previous-period active customers',requires:['CUSTOMER','ORDER','TIME'],format:'PERCENT'},
 {key:'OBSERVED_CUSTOMER_VALUE',label:'Observed customer value',description:'Net revenue over confirmed complete loaded purchase history for selected active customers divided by those customers. Historical value, not predicted future lifetime value.',formula:'loaded-history net revenue of selected customers / selected active customers',requires:['CUSTOMER','ORDER','REVENUE'],format:'CURRENCY'},
];

/** Sales-owned customer purchase and complete-history calculations. */
export function calculateSalesCustomerMetrics(ctx:SalesMetricContext,semantics:MetricSemantics,history:DashboardRow[],historyConfirmed=false,cohortRows:DashboardRow[]=history):MetricOutcome[]{
 const field=(key:string)=>{const matches=ctx.mappings.filter(m=>m.canonicalConcept===key&&m.role!=='IGNORE'&&['CONFIRMED','AUTO_CONFIRMED'].includes(m.status));return matches.length===1?matches[0].sourceField:null;};
 const date=field('TIME'),customer=field('CUSTOMER'),order=field('ORDER'),status=field('STATUS');
 const clean=(rows:DashboardRow[])=>semantics.cancellationTreatment==='EXCLUDE_ROWS'&&status?rows.filter(r=>!['CANCELLED','CANCELED','VOID','VOIDED'].includes(String(r[status]).trim().toUpperCase())):rows;
 const selected=clean(ctx.rows),all=clean(history),ranges=ctx.appliedFilters?.filter(f=>f.type==='DATE_RANGE')??[],period=ranges.length===1&&ranges[0].field===date?ranges[0]:undefined,core=calculateDashboardMetrics(ctx,semantics),byKey=(rows:DashboardRow[],key:string)=>calculateDashboardMetrics({...ctx,rows},semantics).find(m=>m.key===key);
 return SALES_CUSTOMER_METRIC_DEFINITIONS.map(definition=>{
  const lineage={datasetVersionId:ctx.versionId,fields:definition.requires.flatMap(k=>field(k)?[field(k)!]:[]),rowCount:selected.length,period:period?.end?{start:period.value,end:period.end}:null,currency:ctx.currency,filters:ctx.appliedFilters??[],definitionVersion:'behavior-v1-'+createHash('sha256').update(JSON.stringify({definition,semantics,historyConfirmed})).digest('hex').slice(0,20)};
  const reject=(reason:string):MetricOutcome=>({key:definition.key,definition,lineage,status:'UNAVAILABLE',value:null,reason});
  if(ctx.qualityStatus==='FAIL'||!selected.length||definition.requires.some(k=>!field(k)))return reject('Confirm unique required fields and resolve data quality.');
  if(definition.requires.includes('REVENUE'))lineage.fields=[...new Set([...lineage.fields,...(core.find(m=>m.key==='REVENUE')?.lineage.fields??[]),...(definition.requires.includes('COST')?core.find(m=>m.key==='PROFIT')?.lineage.fields??[]:[])])];
  if(!customer||!order||!core.some(m=>m.key==='ORDERS'&&m.status==='READY')||!core.some(m=>m.key==='CUSTOMERS'&&m.status==='READY'))return reject('Confirm order/customer identities, row grain and cancellation treatment.');
  const ids=new Map<string,{customer:string;day:string|null}>(),orders=new Map<string,Set<string>>();
  for(const r of all){const c=r[customer],o=r[order];if(typeof c==='number'&&!Number.isSafeInteger(c)||typeof o==='number'&&!Number.isSafeInteger(o)||c===null||c===undefined||!String(c).trim()||o===null||o===undefined||!String(o).trim())return reject('History needs complete customer and order identities.');const day=date&&ctx.timezone?dashboardBusinessDay(r[date],ctx.timezone):null,previous=ids.get(String(o));if(previous&&(previous.customer!==String(c)||previous.day!==day))return reject('One order cannot belong to conflicting customers or purchase dates.');ids.set(String(o),{customer:String(c),day});}
  for(const r of selected){const c=String(r[customer]),o=String(r[order]);if(!orders.has(c))orders.set(c,new Set());orders.get(c)!.add(o);}
  const repeat=[...orders.values()].filter(v=>v.size>=2).length;let value:number|null=null;
  if(definition.key==='REPEAT_CUSTOMERS')value=repeat;
  if(definition.key==='REPEAT_PURCHASE_RATE')value=orders.size?repeat/orders.size:null;
  if(['NEW_CUSTOMERS','RETAINED_CUSTOMERS','CUSTOMER_RETENTION_RATE','OBSERVED_CUSTOMER_VALUE'].includes(definition.key)){
   if(!historyConfirmed)return reject('Confirm that loaded history contains complete purchases for the customer population and required observation periods.');
   if(definition.key==='OBSERVED_CUSTOMER_VALUE'){const revenue=byKey(all.filter(r=>orders.has(String(r[customer!]))),'REVENUE');if(revenue?.status!=='READY')return reject('Confirm historical net revenue and currency.');value=orders.size?revenue.value!/orders.size:null;}
   else{
    if(!date||!ctx.timezone||[...ids.values()].some(v=>!v.day))return reject('Confirm one business-date field and timezone with valid history dates.');
    if(!period?.end)return {...reject('Apply one business-date range to calculate acquisition and period retention.'),requiresPeriod:true};
    const previous=comparablePeriods(period.value,period.end).previous,first=new Map<string,string>(),prior=new Set<string>();
    for(const item of ids.values()){if(!first.has(item.customer)||item.day!<first.get(item.customer)!)first.set(item.customer,item.day!);}
    for(const r of clean(cohortRows)){const day=dashboardBusinessDay(r[date],ctx.timezone);if(day&&day>=previous.start&&day<=previous.end)prior.add(String(r[customer!]));}
    const retained=[...orders.keys()].filter(c=>prior.has(c)).length;
    value=definition.key==='NEW_CUSTOMERS'?[...orders.keys()].filter(c=>first.get(c)!>=period.value&&first.get(c)!<=period.end!).length:definition.key==='RETAINED_CUSTOMERS'?retained:prior.size?retained/prior.size:null;
   }
  }
  if(value===null||!Number.isFinite(value))return reject('No eligible population or a zero denominator.');
  return {key:definition.key,definition,lineage,status:'READY',value,reason:null};
 });
}


/** Result of an explicitly configured Sales field aggregation. */
export type SalesCustomResult={id:string;name:string;field:string;aggregation:SalesCustomMeasure['aggregation'];format:SalesCustomMeasure['format'];value:number|null;status:'READY'|'UNAVAILABLE';reason:string|null;rows:number};

/** Explicit aggregations only: never guess that an unfamiliar numeric column is additive. */
export function calculateSalesCustomMeasures(data:Pick<DashboardPreparedData,'columns'|'rows'>,measures:SalesCustomMeasure[]=[],currency:string|null=null):SalesCustomResult[]{
 return measures.map(m=>{
  const values=data.rows.map(row=>row[m.field]);
  const fail=(reason:string):SalesCustomResult=>({...m,status:'UNAVAILABLE',value:null,reason,rows:values.length});
  if(!data.columns.some(c=>c.name===m.field))return fail('The selected column is missing from this source version. Choose another column.');
  if(m.aggregation==='COUNT')return {...m,status:'READY',value:values.length,reason:null,rows:values.length};
  if(!values.length)return fail('No records match the current selection. Clear or change the filters.');
  if(values.some(v=>v===null||v===undefined||typeof v==='string'&&!v.trim()))return fail('This column contains missing values. Correct the source before aggregating it.');
  if(m.format==='CURRENCY'&&!currency)return fail('A single currency is required to format this result as money.');
  let value:number;
  if(m.aggregation==='DISTINCT_COUNT')value=new Set(values.map(v=>JSON.stringify(v))).size;
  else{
   if(values.some(v=>typeof v!=='number'||!Number.isFinite(v)))return fail('This aggregation needs a complete numeric column in one consistent number format.');
   const numbers=values as number[];
   if(['SUM','AVERAGE'].includes(m.aggregation)&&numbers.reduce<number|null>((a,b)=>a===null?null:salesDecimalOperation(a,b,'ADD'),0)===null)return fail('The total exceeds the exact supported numeric range. Use smaller reporting groups.');
   value=m.aggregation==='MIN'?numbers.reduce((a,b)=>Math.min(a,b),Infinity):m.aggregation==='MAX'?numbers.reduce((a,b)=>Math.max(a,b),-Infinity):numbers.reduce<number|null>((a,b)=>a===null?null:salesDecimalOperation(a,b,'ADD'),0)!/(m.aggregation==='AVERAGE'?numbers.length:1);
  }
  return Number.isFinite(value)?{...m,value,status:'READY',reason:null,rows:values.length}:fail('The result is outside the supported numeric range.');
 });
}

/** Apply the current view's filters before custom measures are evaluated. */
export function salesCustomQueryData(data:DashboardPreparedData,query:AnalysisQuery,timezone:string|null|undefined){
 const filters=effectiveAnalysisFilters(query,analysisComparisonPeriods(query));
 return {...data,rows:data.rows.filter(row=>filters.every(f=>{const value=row[f.field];if(f.type==='MISSING')return value===null||value===undefined;if(f.type==='CATEGORY')return value!==null&&value!==undefined&&String(value)===f.value;const day=timezone?dashboardBusinessDay(value,timezone):null;return !!day&&!!f.end&&day>=f.value&&day<=f.end;}))};
}

/** Add the distinct document identifier measure when the confirmed row grain requires it. */
export function salesDocumentMeasures(confirmation:import('../analysis/query-contracts').AnalysisConfirmation):SalesCustomMeasure[]{
 const concept=confirmation.metricRules.grain.startsWith('INVOICE')?'INVOICE':confirmation.metricRules.grain==='TRANSACTION'?'IDENTIFIER':null;
 const field=confirmation.confirmedMappings.find(m=>m.canonicalConcept===concept)?.sourceField;
 return field?[{id:'sales_document_count',name:concept==='INVOICE'?'Invoices':'Transactions',field,aggregation:'DISTINCT_COUNT',format:'NUMBER'}]:[];
}
