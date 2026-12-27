import {Prisma} from '@prisma/client';
import type {DashboardPreparedData,DashboardRow} from '../ingestion/ingest';
import type {SalesAnswers,SalesField,SalesProjection,SalesQuestion,SalesRole} from './contracts';
import {salesDecimalOperation} from './decimal-values';

/** Resolve recorded amounts and their explicit accounting treatment together.
 * A known adjustment is applied once; absent amounts never become zero. */
export function resolveSalesRevenue(data:DashboardPreparedData,answers:SalesAnswers,amount:(role:SalesRole)=>SalesField|undefined,quantity:SalesField|undefined){
 const projection:SalesProjection={},questions:SalesQuestion[]=[],evidence:string[]=[],warnings:string[]=[];
 const unused=(base:string)=>{let field=base;while(data.columns.some(c=>c.name===field))field+=' derived';return field;};
 const derived=(field:string,detail:string):SalesField=>({name:field,role:'REVENUE',type:'NUMBER',evidence:detail,use:true});
 let revenue=amount('REVENUE');const gross=amount('GROSS'),discount=amount('DISCOUNT');
 let recorded=(row:DashboardRow):number|null=>revenue&&typeof row[revenue.name]==='number'?row[revenue.name] as number:null;
 if(!revenue&&!gross&&quantity&&data.columns.length<97){
  const price=amount('PRICE');if(price){
   const field=unused('Sales derived recorded amount');projection.revenueFromUnits={quantity:quantity.name,unitPrice:price.name,field};
   revenue=derived(field,`${quantity.name} × ${price.name}; accounting treatment is confirmed separately.`);
   recorded=row=>typeof row[quantity.name]==='number'&&typeof row[price.name]==='number'?salesDecimalOperation(row[quantity.name] as number,row[price.name] as number,'MULTIPLY'):null;
   evidence.push(`Recorded sales = ${quantity.name} × ${price.name}.`);
  }
 }
 const discountReconciles=!!revenue&&!!gross&&!!discount&&data.rows.length>0&&data.rows.every(row=>typeof row[gross.name]==='number'&&typeof row[discount.name]==='number'&&salesDecimalOperation(row[gross.name] as number,row[discount.name] as number,'SUBTRACT')===recorded(row));
 const accountingFacts={discountsAlreadyApplied:answers.discountsAlreadyApplied??(discountReconciles?true:undefined),refundsAlreadyApplied:answers.refundsAlreadyApplied,taxExcluded:answers.taxExcluded,deliveryExcluded:answers.deliveryExcluded};
 const detailKeys=Object.keys(accountingFacts) as (keyof typeof accountingFacts)[];
 const detailed=detailKeys.some(key=>answers[key]!==undefined);
 let netConfirmed=!detailed&&answers.recordedNet===true;
 if(discountReconciles)evidence.push(`${revenue!.name} equals ${gross!.name} minus ${discount!.name} throughout the file; discounts are already deducted.`);
 if(revenue&&!netConfirmed){
  const adjustments=[['discountsAlreadyApplied','DISCOUNT','discount'],['refundsAlreadyApplied','REFUND','refund'],['taxExcluded','TAX','tax'],['deliveryExcluded','SHIPPING','delivery charge']] as const;
  const deductions:SalesField[]=[];let complete=!(answers.recordedNet===false&&!detailed);
  for(const [key,role,label] of adjustments){
   if(accountingFacts[key]===undefined){complete=false;continue;}
   if(accountingFacts[key]===false){const field=amount(role);if(field&&data.rows.length&&data.rows.every(row=>typeof row[field.name]==='number'&&(row[field.name] as number)>=0))deductions.push(field);else{complete=false;warnings.push(`The recorded sales include ${label} amounts that need a separate complete, nonnegative ${label} amount field. Correct the field meaning or supply those amounts.`);}}
  }
  if(complete){
   netConfirmed=true;
   if(deductions.length&&data.columns.length<99){const base=revenue.name,field=unused('Sales derived net amount');projection.netFromGross={gross:base,deductions:deductions.map(f=>f.name),field};revenue=derived(field,'Net sales derived from your separate accounting answers.');evidence.push(`Net sales = ${base}${deductions.map(f=>' − '+f.name).join('')}. Each adjustment is deducted once.`);}
   else if(deductions.length){netConfirmed=false;warnings.push('The file needs space for a derived net-sales field. Remove unused columns before deriving the adjustments.');}
  }
  if(!netConfirmed&&(answers.recordedNet!==false||detailed))for(const [key,label,detail] of [
   ['discountsAlreadyApplied','Have discounts already been subtracted from these sales amounts?','For example, a 100 sale discounted by 10 is recorded as 90. If not, we use a separate discount amount when present.'],
   ['refundsAlreadyApplied','Have any refunds already been subtracted from these sales amounts?','Answer Yes if refunds are included, or you know there were no refunds. If not, we use the separate refund amounts.'],
   ['taxExcluded','Do these sales amounts exclude sales tax?','For example, 100 of sales plus 10 tax is recorded as 100 here. If not, we use the separate tax amounts.'],
   ['deliveryExcluded','Do these sales amounts exclude delivery charges?','Answer Yes when delivery is excluded or does not apply. If not, we use the separate delivery amounts.']
  ] as const)if(accountingFacts[key]===undefined)questions.push({key,kind:'boolean',label,detail});
 }
 // Retain the previously saved gross-to-net contract for sources with no
 // recorded sales column. Its explicit formula confirmation remains required.
 if(!revenue&&gross&&data.columns.length<97){
  const deductions=['DISCOUNT','REFUND','TAX','SHIPPING'].map(role=>amount(role as SalesRole)).filter((f):f is SalesField=>!!f);
  if(answers.deriveNet===undefined)questions.push({key:'deriveNet',kind:'boolean',label:`Can final sales be calculated as “${gross.name}”${deductions.map(f=>` minus “${f.name}”`).join('')}?`,detail:'Confirm these are amounts for the same rows and the result excludes tax/delivery and accounts for discounts/refunds. Percentage discounts need amount values first.'});
  if(answers.deriveNet===true&&deductions.every(f=>data.rows.every(row=>(row[f.name] as number)>=0))){const field=unused('Sales derived net amount');projection.netFromGross={gross:gross.name,deductions:deductions.map(f=>f.name),field};revenue=derived(field,'Derived from the adjustment formula you confirmed.');netConfirmed=true;evidence.push(`Net sales = ${gross.name}${deductions.map(f=>' − '+f.name).join('')}.`);}
 }
 if(revenue&&answers.recordedNet===false&&!detailed)warnings.push('The recorded sales need a net-sales definition. Review the separate discount, refund, tax and delivery answers, or choose a final net-sales column.');
 return {revenue,projection,questions,evidence,warnings,netConfirmed,accountingFacts};
}

// Sales-owned metric calculation plan and period calculations, consolidated here.
type Unit=Record<string,number>;
type Expression={op:'SUM';field:string;unit:Unit}|{op:'DISTINCT';field:string;unit:Unit}|{op:'REF';key:string}|{op:'SUBTRACT'|'DIVIDE';left:Expression;right:Expression};
type Definition={expression:Expression;aggregation:'ADDITIVE'|'DISTINCT'|'RATIO'};
const sum=(field:string,unit:Unit):Expression=>({op:'SUM',field,unit}),ref=(key:string):Expression=>({op:'REF',key});
const subtract=(left:Expression,right:Expression):Expression=>({op:'SUBTRACT',left,right}),divide=(left:Expression,right:Expression):Expression=>({op:'DIVIDE',left,right});
export function compileSalesPlan(currency:string,options:{refunds:boolean;discounts:boolean;returns:boolean}){
 const money={[currency]:1};let revenue=sum('REVENUE',money),units=sum('QUANTITY',{units:1});
 if(options.refunds)revenue=subtract(revenue,sum('REFUND',money));if(options.discounts)revenue=subtract(revenue,sum('DISCOUNT',money));if(options.returns)units=subtract(units,sum('RETURN_QUANTITY',{units:1}));
 const definitions:Record<string,Definition>={REVENUE:{expression:revenue,aggregation:'ADDITIVE'},COST:{expression:sum('COST',money),aggregation:'ADDITIVE'},PROFIT:{expression:subtract(ref('REVENUE'),ref('COST')),aggregation:'ADDITIVE'},GROSS_MARGIN:{expression:divide(ref('PROFIT'),ref('REVENUE')),aggregation:'RATIO'},ORDERS:{expression:{op:'DISTINCT',field:'ORDER',unit:{orders:1}},aggregation:'DISTINCT'},CUSTOMERS:{expression:{op:'DISTINCT',field:'CUSTOMER',unit:{customers:1}},aggregation:'DISTINCT'},UNITS:{expression:units,aggregation:'ADDITIVE'},AVERAGE_ORDER_VALUE:{expression:divide(ref('REVENUE'),ref('ORDERS')),aggregation:'RATIO'},AVERAGE_UNIT_PRICE:{expression:divide(ref('REVENUE'),ref('UNITS')),aggregation:'RATIO'}};
 const order:string[]=[],visiting=new Set<string>(),compiled=new Map<string,Unit>();
 const normalized=(u:Unit)=>JSON.stringify(Object.fromEntries(Object.entries(u).filter(([,v])=>v).sort(([a],[b])=>a.localeCompare(b))));
 function infer(node:Expression):Unit{if(node.op==='SUM'||node.op==='DISTINCT')return node.unit;if(node.op==='REF')return visit(node.key);const a=infer(node.left),b=infer(node.right);if(node.op==='SUBTRACT'){if(normalized(a)!==normalized(b))throw Error('SALES_PLAN_UNIT_MISMATCH');return a;}const result={...a};for(const [k,v] of Object.entries(b))result[k]=(result[k]??0)-v;return result;}
 function visit(key:string):Unit{if(compiled.has(key))return compiled.get(key)!;if(visiting.has(key))throw Error('SALES_PLAN_CYCLE');if(!definitions[key])throw Error('SALES_PLAN_DEPENDENCY');visiting.add(key);const unit=infer(definitions[key].expression);compiled.set(key,unit);visiting.delete(key);order.push(key);return unit;}
 for(const key of Object.keys(definitions))visit(key);
 return {version:2 as const,definitions,order,units:Object.fromEntries(compiled)};
}
/** Each derived measure is evaluated over the selected population; ratios and
 * distinct counts are recomputed, never summed/averaged from displayed groups. */
export function executeSalesPlan(rows:DashboardRow[],plan:ReturnType<typeof compileSalesPlan>,requested:string,sharedMemo?:Map<string,Prisma.Decimal>){
 const Decimal=Prisma.Decimal.clone({precision:40,rounding:Prisma.Decimal.ROUND_HALF_UP}),memo=sharedMemo??new Map<string,Prisma.Decimal>();
 function evaluate(node:Expression):Prisma.Decimal{
  if(node.op==='REF')return metric(node.key);
  if(node.op==='DISTINCT'){if(rows.some(r=>r[node.field]===null||r[node.field]===undefined||String(r[node.field]).trim()===''))throw Error('SALES_PLAN_INPUT');return new Decimal(new Set(rows.map(r=>String(r[node.field]))).size);}
  if(node.op==='SUM'){let total=new Decimal(0);for(const r of rows){const v=r[node.field];if(typeof v!=='number'||!Number.isFinite(v))throw Error('SALES_PLAN_INPUT');total=total.plus(String(v));}return total;}
  const left=evaluate(node.left),right=evaluate(node.right);if(node.op==='SUBTRACT')return left.minus(right);if(right.isZero())throw Error('SALES_PLAN_ZERO_DENOMINATOR');return left.div(right);
 }
 function metric(key:string):Prisma.Decimal{if(memo.has(key))return memo.get(key)!;const d=plan.definitions[key];if(!d)throw Error('SALES_PLAN_DEPENDENCY');const value=evaluate(d.expression);memo.set(key,value);return value;}
 const value=metric(requested),numeric=value.toNumber();if(!value.isFinite()||!Number.isFinite(numeric)||Math.abs(numeric)>Number.MAX_SAFE_INTEGER)throw Error('SALES_PLAN_RANGE');
 // Exact decimal values feed dependencies and lineage. The existing chart/API
 // contract also needs a JS number. Permit its representation error only below
 // half a currency minor unit; Excel numeric cells commonly contain tiny binary
 // residuals. Never use that presentation number to evaluate plan dependencies.
 if(plan.definitions[requested].aggregation!=='RATIO'){
  const currency=Object.entries(plan.units[requested]).find(([k,v])=>/^[A-Z]{3}$/.test(k)&&v===1)?.[0];
  const digits=currency?new Intl.NumberFormat('en',{style:'currency',currency}).resolvedOptions().maximumFractionDigits!:12;
  const tolerance=new Decimal(10).pow(-digits).div(2);
  if(new Decimal(String(numeric)).minus(value).abs().gte(tolerance))throw Error('SALES_PLAN_RANGE');
 }
 return {exact:value.toFixed(),value:numeric,unit:plan.units[requested],aggregation:plan.definitions[requested].aggregation};
}

/** Resolve Sales-only refund, discount, and returned-unit rules for shared metric outcomes. */
export function evaluateSalesAdjustments(input:{
 rows:DashboardRow[];
 key:string;
 requires:string[];
 mappings:{sourceField:string;canonicalConcept:string;status:string;role:string;unit?:string|null}[];
 semantics:{
  refundsIncluded:boolean|null;discountsIncluded:boolean|null;
  returnTreatment?:'UNKNOWN'|'ALREADY_NETTED'|'DEDUCT_RETURNED_UNITS';
  units?:unknown;
 };
 revenue:number|null;
 units:number|null;
}):{reason:string|null;revenue:number|null;units:number|null;fields:string[]}{
 const {rows,requires,semantics}=input,fields:string[]=[];
 let revenue=input.revenue,units=input.units;
 const eligible=(concept:string)=>input.mappings.filter(m=>m.canonicalConcept===concept&&m.role!=="IGNORE"&&["CONFIRMED","AUTO_CONFIRMED"].includes(m.status));
 if(requires.includes("REVENUE")){
  const refundMappings=eligible("REFUND"),discountMappings=eligible("DISCOUNT");
  if(semantics.refundsIncluded===false&&refundMappings.length!==1)
   return {reason:"Revenue excludes refunds. Confirm exactly one refund amount field before calculating net revenue.",revenue,units,fields};
  if(semantics.discountsIncluded===false&&discountMappings.length!==1)
   return {reason:"Revenue excludes discounts. Confirm exactly one discount amount field before calculating net revenue.",revenue,units,fields};
  const refundValues=semantics.refundsIncluded===false?rows.map(row=>typeof row.REFUND==="number"&&Number.isFinite(row.REFUND)?row.REFUND:null):null;
  if(refundValues&&refundValues.some(amount=>amount===null||amount<0))
   return {reason:"Refund amounts must be complete, nonnegative values. Confirm the refund field and sign convention.",revenue,units,fields};
  const discountValues=semantics.discountsIncluded===false?rows.map(row=>typeof row.DISCOUNT==="number"&&Number.isFinite(row.DISCOUNT)?row.DISCOUNT:null):null;
  if(discountValues&&discountValues.some(amount=>amount===null||amount<0))
   return {reason:"Discount amounts must be complete, nonnegative values. Confirm the discount field and sign convention.",revenue,units,fields};
  if(refundValues){revenue=revenue===null?null:revenue-refundValues.reduce<number>((total,value)=>total+(value??0),0);fields.push(refundMappings[0].sourceField);}
  if(discountValues){revenue=revenue===null?null:revenue-discountValues.reduce<number>((total,value)=>total+(value??0),0);fields.push(discountMappings[0].sourceField);}
 }
 if(requires.includes("QUANTITY")){
  const returnMappings=eligible("RETURN_QUANTITY"),policy=semantics.returnTreatment??"UNKNOWN";
  if(returnMappings.length>0&&policy==="UNKNOWN")
   return {reason:"Confirm whether the quantity field already excludes returned units.",revenue,units,fields};
  if(policy==="DEDUCT_RETURNED_UNITS"&&returnMappings.length!==1)
   return {reason:"Confirm exactly one returned-units field before calculating net quantity.",revenue,units,fields};
  if(policy==="DEDUCT_RETURNED_UNITS"){
   const returned=rows.map(row=>typeof row.RETURN_QUANTITY==="number"&&Number.isFinite(row.RETURN_QUANTITY)?row.RETURN_QUANTITY:null);
   if(returned.some(value=>value===null||value<0||(!semantics.units&&!Number.isInteger(value))))
    return {reason:"Returned units must be nonnegative whole numbers for every row.",revenue,units,fields};
   const returnedTotal=returned.reduce<number>((total,value)=>total+(value??0),0);
   if(units===null||units<returnedTotal||units-returnedTotal<0)
    return {reason:"Returned units exceed confirmed sold units.",revenue,units,fields};
   units-=returnedTotal;fields.push(returnMappings[0].sourceField);
  }
 }
 return {reason:null,revenue,units,fields};
}

/** Sales-owned decimal evaluator injected into the generic metric engine. */
export function evaluateSalesDecimalMetric(
 rows:DashboardRow[],
 key:string,
 currency:string|null,
 semantics:{refundsIncluded:boolean|null;discountsIncluded:boolean|null;returnTreatment?:'UNKNOWN'|'ALREADY_NETTED'|'DEDUCT_RETURNED_UNITS'},
 memo:Map<string,unknown>
){
 const plan=compileSalesPlan(currency??'currency',{
  refunds:semantics.refundsIncluded===false,
  discounts:semantics.discountsIncluded===false,
  returns:semantics.returnTreatment==='DEDUCT_RETURNED_UNITS'
 });
 return executeSalesPlan(rows,plan,key,memo as Map<string,Prisma.Decimal>);
}

/**
 * Sales period calculations. Pure functions only: callers must supply governed,
 * confirmed daily values in one currency and a complete observation calendar.
 * No source-column guessing and no dashboard layout changes.
 */
export type SalesDay={date:string;revenue:number;exactRevenue?:string};
type Arithmetic='DECIMAL'|undefined;
const Decimal=Prisma.Decimal.clone({precision:40,rounding:Prisma.Decimal.ROUND_HALF_UP});
export type SalesPeriod={start:string;end:string};
export type SalesWindowResult={status:'READY';value:number;exactValue?:string}|{status:'UNAVAILABLE';value:null;reason:string};
const unavailable=(reason:string):SalesWindowResult=>({status:'UNAVAILABLE',value:null,reason});
function dayIndex(date:string):number|null{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
 const n=Date.parse(date+'T00:00:00.000Z');
 return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===date?Math.round(n/86400000):null;
}
function iso(n:number){return new Date(n*86400000).toISOString().slice(0,10);}
function checkedDays(days:SalesDay[]):Map<number,SalesDay>|null{
 const m=new Map<number,SalesDay>();
 for(const day of days){const index=dayIndex(day.date);if(index===null||!Number.isFinite(day.revenue)||m.has(index))return null;m.set(index,day);}
 return m;
}
function rangeSum(days:Map<number,SalesDay>,start:number,end:number,arithmetic?:Arithmetic):SalesWindowResult{
 if(start>end)return unavailable('Invalid period.');
 let total=0,exact=new Decimal(0);
 for(let d=start;d<=end;d++){const value=days.get(d);if(value===undefined)return unavailable('Daily history is incomplete; zero-sales dates must be explicitly represented.');if(arithmetic==='DECIMAL')exact=exact.plus(value.exactRevenue??String(value.revenue));else total+=value.revenue;}
 if(arithmetic==='DECIMAL'){total=exact.toNumber();if(!Number.isFinite(total)||Math.abs(total)>Number.MAX_SAFE_INTEGER)return unavailable('Result exceeds supported numeric range.');return {status:'READY',value:total,exactValue:exact.toFixed()};}
 return Number.isFinite(total)?{status:'READY',value:total}:unavailable('Result exceeds supported numeric range.');
}
export function salesPeriodRevenue(days:SalesDay[],period:SalesPeriod,arithmetic?:Arithmetic):SalesWindowResult{
 const history=checkedDays(days),start=dayIndex(period.start),end=dayIndex(period.end);
 if(!history||start===null||end===null)return unavailable('Invalid or duplicate daily sales records, or invalid dates.');
 return rangeSum(history,start,end,arithmetic);
}
export function salesRollingRevenue(days:SalesDay[],through:string,windowDays:number,arithmetic?:Arithmetic):SalesWindowResult{
 const history=checkedDays(days),end=dayIndex(through);
 if(!history||end===null||!Number.isSafeInteger(windowDays)||windowDays<1||windowDays>3660)return unavailable('Invalid rolling window or daily records.');
 return rangeSum(history,end-windowDays+1,end,arithmetic);
}
export function salesMovingDailyAverage(days:SalesDay[],through:string,windowDays:number,arithmetic?:Arithmetic):SalesWindowResult{
 const sum=salesRollingRevenue(days,through,windowDays,arithmetic);
 if(sum.status!=='READY')return sum;if(arithmetic==='DECIMAL'){const exact=new Decimal(sum.exactValue??String(sum.value)).div(windowDays);return {status:'READY',value:exact.toNumber(),exactValue:exact.toFixed()};}return {status:'READY',value:sum.value/windowDays};
}
export function salesToDate(days:SalesDay[],through:string,period:'MONTH'|'QUARTER'|'YEAR',arithmetic?:Arithmetic):SalesWindowResult{
 const end=dayIndex(through);
 if(end===null)return unavailable('Invalid end date.');
 const year=Number(through.slice(0,4)),month=Number(through.slice(5,7));
 const start=period==='MONTH'?through.slice(0,7)+'-01':period==='QUARTER'?year+'-'+String(Math.floor((month-1)/3)*3+1).padStart(2,'0')+'-01':year+'-01-01';
 return salesPeriodRevenue(days,{start,end:through},arithmetic);
}
export function salesCumulativeRevenue(days:SalesDay[],period:SalesPeriod):{date:string;revenue:number}[]|null{
 const history=checkedDays(days),start=dayIndex(period.start),end=dayIndex(period.end);
 if(!history||start===null||end===null||end<start||end-start>3659)return null;
 const result:{date:string;revenue:number}[]=[];let total=0;
 for(let d=start;d<=end;d++){const v=history.get(d);if(v===undefined)return null;total+=v.revenue;if(!Number.isFinite(total))return null;result.push({date:iso(d),revenue:total});}
 return result;
}
export function salesCagr(beginning:number,ending:number,years:number):SalesWindowResult{
 if(!Number.isFinite(beginning)||!Number.isFinite(ending)||beginning<=0||ending<0||!Number.isFinite(years)||years<=0)
  return unavailable('CAGR requires positive beginning sales, nonnegative ending sales, and positive elapsed years.');
 const value=Math.pow(ending/beginning,1/years)-1;
 return Number.isFinite(value)?{status:'READY',value}:unavailable('CAGR result is invalid.');
}
export type SalesSegment={id:string;revenue:number};
function segmentsValid(items:SalesSegment[]):boolean{
 return items.length>0&&items.every(x=>!!x.id.trim()&&Number.isFinite(x.revenue))&&new Set(items.map(x=>x.id)).size===items.length;
}
export function salesRankedSegments(items:SalesSegment[]):SalesSegment[]|null{
 if(!segmentsValid(items))return null;
 return [...items].sort((a,b)=>b.revenue-a.revenue||a.id.localeCompare(b.id));
}
export function salesTopNConcentration(items:SalesSegment[],n:number):SalesWindowResult{
 const ranked=salesRankedSegments(items);
 if(!ranked||!Number.isSafeInteger(n)||n<1)return unavailable('Confirm unique segment identities and a positive top-N count.');
 const total=ranked.reduce((sum,item)=>sum+item.revenue,0);
 if(!Number.isFinite(total)||total<=0||ranked.some(x=>x.revenue<0))return unavailable('Concentration requires nonnegative segment sales and a positive total.');
 return {status:'READY',value:ranked.slice(0,n).reduce((sum,item)=>sum+item.revenue,0)/total};
}
export function salesSegmentShares(items:SalesSegment[]):{id:string;share:number}[]|null{
 if(!segmentsValid(items))return null;
 const total=items.reduce((sum,item)=>sum+item.revenue,0);
 if(!Number.isFinite(total)||total===0)return null;
 return items.map(x=>({id:x.id,share:x.revenue/total}));
}
export function salesRevenuePerCustomer(revenue:number,uniqueCustomers:number):SalesWindowResult{
 if(!Number.isFinite(revenue)||!Number.isSafeInteger(uniqueCustomers)||uniqueCustomers<=0)return unavailable('Confirmed revenue and a positive distinct customer count are required.');
 return {status:'READY',value:revenue/uniqueCustomers};
}
export function salesUnitsPerOrder(units:number,distinctOrders:number):SalesWindowResult{
 if(!Number.isFinite(units)||!Number.isSafeInteger(distinctOrders)||distinctOrders<=0)return unavailable('Confirmed units and a positive distinct order count are required.');
 return {status:'READY',value:units/distinctOrders};
}
