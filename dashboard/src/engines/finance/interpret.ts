import type {DashboardPreparedData} from '../ingestion/ingest';
export type FinanceFieldRole='REVENUE'|'GROSS'|'COST'|'QUANTITY'|'ORDER'|'INVOICE'|'LINE_ITEM'|'CUSTOMER'|'PRODUCT'|'TIME'|'CATEGORY'|'GEOGRAPHY'|'STATUS'|'REFUND'|'DISCOUNT'|'RETURN_QUANTITY'|'TAX'|'SHIPPING'|'CURRENCY'|'IDENTIFIER'|'IGNORE';
export type FinanceFieldInterpretation={sourceField:string;role:FinanceFieldRole|null;confidence:number;evidence:string[];alternatives:FinanceFieldRole[];ambiguous:boolean;confirmed:boolean};
export const FINANCE_AUTO_CONFIRM_THRESHOLD=0.9;
export const FINANCE_FIELD_ROLES:readonly FinanceFieldRole[]=['REVENUE','GROSS','COST','QUANTITY','ORDER','INVOICE','LINE_ITEM','CUSTOMER','PRODUCT','TIME','CATEGORY','GEOGRAPHY','STATUS','REFUND','DISCOUNT','RETURN_QUANTITY','TAX','SHIPPING','CURRENCY','IDENTIFIER','IGNORE'];
const aliases:Record<FinanceFieldRole,string[]>={
 REVENUE:['revenue','total revenue','revenue amount','net revenue','net sales','total sales','sales total','sales amount','sales value','turnover'],GROSS:['gross revenue','gross sales','sales before discounts','pre discount sales','pre-discount sales'],
 COST:['total cost','cogs','cost of goods sold','cost of sales'],QUANTITY:['quantity','qty','units','units sold','sold quantity'],
 ORDER:['order id','order number','order no'],INVOICE:['invoice id','invoice number','invoice no'],
 LINE_ITEM:['line item id','line id','order item id','invoice line id','line number'],CUSTOMER:['customer id','client id','buyer id','customer number','customer name','client name','buyer name'],
 PRODUCT:['product id','sku','item id','product code','product name','item name'],TIME:['date','time','timestamp','order date','invoice date','transaction date','created at'],
 CATEGORY:['category','product category','department'],GEOGRAPHY:['geography','location','country','region','state','province','city','territory','market'],
 STATUS:['status','order status','invoice status','payment status'],REFUND:['refund amount','refunded amount','refund total'],
 DISCOUNT:['discount amount','discount total'],RETURN_QUANTITY:['return quantity','returned quantity','returned units','return qty'],
 TAX:['tax amount','vat amount'],SHIPPING:['shipping amount','shipping charge','delivery charge','freight amount'],CURRENCY:['currency','currency code','transaction currency','invoice currency'],
 IDENTIFIER:['identifier','unique id','record identifier','record id','row id','reference','reference number','transaction id','transaction number'],IGNORE:[]
};
const normalize=(value:string)=>value.normalize('NFKC').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ').replace(/\s+/g,' ').trim();
export function identifyFinanceFields(source:DashboardPreparedData|readonly string[],previous:readonly {sourceField:string;canonicalConcept:string}[]=[]):FinanceFieldInterpretation[]{
 const names=Array.isArray(source)?source:(source as DashboardPreparedData).columns.map(c=>c.name);
 const prior=new Map(previous.filter(m=>FINANCE_FIELD_ROLES.includes(m.canonicalConcept as FinanceFieldRole)).map(m=>[m.sourceField,m.canonicalConcept as FinanceFieldRole]));
 return names.map(sourceField=>{
  const key=normalize(sourceField);
  const exact=Object.entries(aliases).flatMap(([role,list])=>list.includes(key)?[{role:role as FinanceFieldRole,score:0.98,evidence:'Exact Finance field-name match: '+sourceField}]:[]);
  const ranked=exact.length?exact:Object.entries(aliases).flatMap(([role,list])=>list.flatMap(alias=>{
   const tokens=normalize(alias).split(' '),parts=key.split(' '),overlap=tokens.filter(token=>parts.includes(token)).length;
   return overlap>0?[{role:role as FinanceFieldRole,score:Math.min(0.89,0.65+0.24*overlap/tokens.length),evidence:'Possible Finance interpretation from partial field-name match: "'+alias+'". Explicit confirmation is required.'}]:[];
  }));
  ranked.sort((a,b)=>b.score-a.score);
  const top=ranked[0],ties=ranked.filter(item=>top&&item.score===top.score),saved=prior.get(sourceField);
  if(saved)return {sourceField,role:saved,confidence:1,evidence:['Preserved previously confirmed Finance interpretation.'],alternatives:[...new Set(ranked.map(x=>x.role).filter(x=>x!==saved))].slice(0,3),ambiguous:false,confirmed:true};
  const ambiguous=ties.length>1;
  const accepted=Boolean(top&&!ambiguous&&top.score>=FINANCE_AUTO_CONFIRM_THRESHOLD);
  return {sourceField,role:accepted?top!.role:null,confidence:top?.score??0,evidence:ranked.slice(0,3).map(x=>x.evidence),alternatives:[...new Set(ranked.map(x=>x.role))].slice(0,4),ambiguous,confirmed:accepted};
 });
}
export function correctFinanceField(fields:FinanceFieldInterpretation[],sourceField:string,role:FinanceFieldRole|null):FinanceFieldInterpretation[]{
 if(!fields.some(field=>field.sourceField===sourceField))throw new Error('FINANCE_FIELD_NOT_FOUND');
 return fields.map(field=>field.sourceField===sourceField?{...field,role,confidence:role?1:0,evidence:[role?'Explicit Finance field correction.':'Explicitly left unmapped during Finance review.'],ambiguous:false,confirmed:role!==null}:field);
}
