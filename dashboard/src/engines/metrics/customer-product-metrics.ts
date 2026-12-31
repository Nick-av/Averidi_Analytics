import {PRODUCT_METRIC_DEFINITIONS} from "./metric-catalog";
import {SALES_CUSTOMER_METRIC_DEFINITIONS} from "../sales/custom-measures";
export {PRODUCT_METRIC_DEFINITIONS} from "./metric-catalog";
export const CUSTOMER_PRODUCT_METRICS=[...SALES_CUSTOMER_METRIC_DEFINITIONS,...PRODUCT_METRIC_DEFINITIONS];
import {createHash} from 'node:crypto';
import type {DashboardRow} from '../ingestion/ingest';
import {calculateDashboardMetrics,type MetricContext,type MetricOutcome,type MetricSemantics} from './metric-engine';

/** Shared product contribution calculations; customer purchase history belongs to Sales. */
export function calculateProductMetrics(ctx:MetricContext,semantics:MetricSemantics,totalRows:DashboardRow[],historyConfirmed=false):MetricOutcome[]{
 const field=(key:string)=>{const matches=ctx.mappings.filter(m=>m.canonicalConcept===key&&m.role!=='IGNORE'&&['CONFIRMED','AUTO_CONFIRMED'].includes(m.status));return matches.length===1?matches[0].sourceField:null;};
 const date=field('TIME'),product=field('PRODUCT'),status=field('STATUS');
 const clean=(rows:DashboardRow[])=>semantics.cancellationTreatment==='EXCLUDE_ROWS'&&status?rows.filter(r=>!['CANCELLED','CANCELED','VOID','VOIDED'].includes(String(r[status]).trim().toUpperCase())):rows;
 const selected=clean(ctx.rows),ranges=ctx.appliedFilters?.filter(f=>f.type==='DATE_RANGE')??[],period=ranges.length===1&&ranges[0].field===date?ranges[0]:undefined,core=calculateDashboardMetrics(ctx,semantics),byKey=(rows:DashboardRow[],key:string)=>calculateDashboardMetrics({...ctx,rows},semantics).find(m=>m.key===key);
 return PRODUCT_METRIC_DEFINITIONS.map(definition=>{
  const lineage={datasetVersionId:ctx.versionId,fields:definition.requires.flatMap(k=>field(k)?[field(k)!]:[]),rowCount:selected.length,period:period?.end?{start:period.value,end:period.end}:null,currency:ctx.currency,filters:ctx.appliedFilters??[],definitionVersion:'behavior-v1-'+createHash('sha256').update(JSON.stringify({definition,semantics,historyConfirmed})).digest('hex').slice(0,20)};
  const reject=(reason:string):MetricOutcome=>({key:definition.key,definition,lineage,status:'UNAVAILABLE',value:null,reason});
  if(ctx.qualityStatus==='FAIL'||!selected.length||definition.requires.some(k=>!field(k)))return reject('Confirm unique required fields and resolve data quality.');
  if(definition.requires.includes('REVENUE'))lineage.fields=[...new Set([...lineage.fields,...(core.find(m=>m.key==='REVENUE')?.lineage.fields??[]),...(definition.requires.includes('COST')?core.find(m=>m.key==='PROFIT')?.lineage.fields??[]:[])])];
  if(!product||selected.some(r=>r[product]===null||r[product]===undefined||!String(r[product]).trim()))return reject('Product identifiers must be complete.');
  const key=definition.key==='PRODUCT_REVENUE_SHARE'?'REVENUE':'PROFIT',numerator=core.find(m=>m.key===key),denominator=byKey(totalRows,key);
  if(numerator?.status!=='READY'||denominator?.status!=='READY'||!denominator.value)return reject('Confirm product monetary inputs; contribution requires a nonzero governed total.');
  return {key:definition.key,definition,lineage,status:'READY',value:numerator.value!/denominator.value,reason:null};
 });
}
