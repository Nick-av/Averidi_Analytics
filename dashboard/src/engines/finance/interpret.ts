import type {DashboardPreparedData,DashboardRow} from '../ingestion/ingest';
import {aggregateFinanceDocumentMeasure,aggregateFinanceRepeatedDocumentTotal,aggregateFinanceDiscountsToOriginalDocument,aggregateFinanceRefundsToOriginalDocument,aggregateFinanceReturnsToOriginalDocument,financeDocumentMapsMatch,financeDiscountIdentityFields,financeRefundIdentityFields,financeReturnIdentityFields,identifyFinanceDiscountParentReference,identifyFinanceRefundParentReference,identifyFinanceReturnParentReference,isFinanceRefundSpecificIdentityField} from './document-reconciliation';

export type FinanceFieldRole='RECORDED_REVENUE'|'REVENUE'|'GROSS'|'NET_REVENUE'|'GROSS_REVENUE'|'TOTAL_COST'|'COST'|'UNIT_COST'|'COGS'|'OPERATING_EXPENSE'|'OTHER_COST'|'QUANTITY'|'ORDER'|'INVOICE'|'LINE_ITEM'|'TRANSACTION'|'CUSTOMER'|'PRODUCT'|'TIME'|'CATEGORY'|'GEOGRAPHY'|'STATUS'|'REFUND'|'DISCOUNT'|'RETURN_AMOUNT'|'RETURN_QUANTITY'|'TAX'|'SHIPPING'|'CURRENCY'|'IDENTIFIER'|'IGNORE';
export type FinanceFieldInterpretation={sourceField:string;role:FinanceFieldRole|null;confidence:number;evidence:string[];alternatives:FinanceFieldRole[];ambiguous:boolean;confirmed:boolean;confirmationSource?:'AUTO'|'USER';dataType?:string;complete?:boolean;distinctCount?:number;unique?:boolean;numeric?:boolean};
export const FINANCE_AUTO_CONFIRM_THRESHOLD=0.9;
export const FINANCE_FIELD_ROLES:readonly FinanceFieldRole[]=['RECORDED_REVENUE','REVENUE','GROSS','NET_REVENUE','GROSS_REVENUE','TOTAL_COST','COST','UNIT_COST','COGS','OPERATING_EXPENSE','OTHER_COST','QUANTITY','ORDER','INVOICE','LINE_ITEM','TRANSACTION','CUSTOMER','PRODUCT','TIME','CATEGORY','GEOGRAPHY','STATUS','REFUND','DISCOUNT','RETURN_AMOUNT','RETURN_QUANTITY','TAX','SHIPPING','CURRENCY','IDENTIFIER','IGNORE'];
const aliases:Record<FinanceFieldRole,string[]>={
 RECORDED_REVENUE:['recorded revenue','sales amount','sales value','turnover','amount received','transaction amount'],
 REVENUE:['revenue','total revenue','revenue amount','sales','total sales','sales total'],
 GROSS:['gross','sales before discounts','pre discount sales','pre-discount sales'],
 GROSS_REVENUE:['gross revenue','gross sales','gross merchandise value','gmv'],
 NET_REVENUE:['net revenue','net sales','net amount','revenue after discounts'],
 TOTAL_COST:['total cost','total costs','total expense','total expenses','grand total cost','total amount due'],
 COST:['cost','cost amount','expense','expenses','expense amount'],
 UNIT_COST:['unit cost','cost per unit','unit purchase cost','purchase cost per unit'],
 COGS:['cogs','cost of goods sold','cost of sales','direct product cost'],
 OPERATING_EXPENSE:['operating expense','operating expenses','opex','operational expenses','overhead'],
 OTHER_COST:['other cost','other costs','other expense','other expenses','miscellaneous cost','miscellaneous expense'],
 QUANTITY:['quantity','qty','units','units sold','sold quantity'],
 ORDER:['order id','order number','order no','sales order id'],
 INVOICE:['invoice id','invoice number','invoice no'],
 LINE_ITEM:['line item id','line id','order item id','invoice line id','line number'],
 TRANSACTION:['transaction id','transaction number','payment id','payment reference'],
 CUSTOMER:['customer id','client id','buyer id','customer number','customer name','client name','buyer name'],
 PRODUCT:['product id','sku','item id','product code','product name','item name'],
 TIME:['date','time','timestamp','order date','invoice date','transaction date','created at','posting date'],
 CATEGORY:['category','product category','department','expense category'],
 GEOGRAPHY:['geography','location','country','region','state','province','city','territory','market'],
 STATUS:['status','order status','invoice status','payment status','transaction status','order state','invoice state','payment state','transaction state','fulfillment status'],
 REFUND:['refund','refund amount','refunded amount','refund total','refund value'],
 DISCOUNT:['discount','discount amount','discount total','discount value','coupon amount','coupon value','promotion discount','promotion amount','promo discount','promo amount'],
 RETURN_AMOUNT:['return amount','returned amount','returns value','return value'],
 RETURN_QUANTITY:['return quantity','returned quantity','returned units','return qty'],
 TAX:['tax','tax amount','vat amount','sales tax','gst amount'],
 SHIPPING:['shipping amount','shipping charge','delivery charge','freight amount'],
 CURRENCY:['currency','currency code','currency iso code','iso currency code','currency name','currency type','currency symbol','reporting currency','transaction currency','invoice currency'],
 IDENTIFIER:['identifier','id','uuid','guid','unique id','record identifier','record id','record key','row id','row key','reference','reference number','document id'],
 IGNORE:[]
};
const normalize=(value:string)=>value.normalize('NFKC').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ').replace(/\s+/g,' ').trim();
const financeCurrencyCodes=new Set(['AED','AFN','ALL','AMD','ANG','AOA','ARS','AUD','AWG','AZN','BAM','BBD','BDT','BGN','BHD','BIF','BMD','BND','BOB','BRL','BSD','BTN','BWP','BYN','BZD','CAD','CDF','CHF','CLP','CNY','COP','CRC','CUP','CVE','CZK','DJF','DKK','DOP','DZD','EGP','ERN','ETB','EUR','FJD','FKP','GBP','GEL','GHS','GIP','GMD','GNF','GTQ','GYD','HKD','HNL','HTG','HUF','IDR','ILS','INR','IQD','IRR','ISK','JMD','JOD','JPY','KES','KGS','KHR','KMF','KRW','KWD','KYD','KZT','LAK','LBP','LKR','LRD','LSL','LYD','MAD','MDL','MGA','MKD','MMK','MNT','MOP','MRU','MUR','MVR','MWK','MXN','MYR','MZN','NAD','NGN','NIO','NOK','NPR','NZD','OMR','PAB','PEN','PGK','PHP','PKR','PLN','PYG','QAR','RON','RSD','RUB','RWF','SAR','SBD','SCR','SDG','SEK','SGD','SHP','SLE','SOS','SRD','SSP','STN','SYP','SZL','THB','TJS','TMT','TND','TOP','TRY','TTD','TWD','TZS','UAH','UGX','USD','UYU','UZS','VES','VND','VUV','WST','XAF','XCD','XOF','XPF','YER','ZAR','ZMW','ZWL']);
const financeCurrencyNameCodes:Record<string,string>={
 'us dollar':'USD','united states dollar':'USD','american dollar':'USD','usd dollar':'USD',
 'euro':'EUR','euros':'EUR','eurozone euro':'EUR',
 'japanese yen':'JPY','japan yen':'JPY','yen':'JPY',
 'pound sterling':'GBP','british pound':'GBP','uk pound':'GBP','sterling':'GBP',
 'canadian dollar':'CAD','australian dollar':'AUD','new zealand dollar':'NZD',
 'swiss franc':'CHF','chinese yuan':'CNY','renminbi':'CNY','indian rupee':'INR',
 'singapore dollar':'SGD','hong kong dollar':'HKD','south korean won':'KRW','korean won':'KRW',
 'mexican peso':'MXN','brazilian real':'BRL','south african rand':'ZAR',
 'swedish krona':'SEK','norwegian krone':'NOK','danish krone':'DKK',
 'uae dirham':'AED','united arab emirates dirham':'AED','saudi riyal':'SAR',
 'thai baht':'THB','indonesian rupiah':'IDR','malaysian ringgit':'MYR',
 'philippine peso':'PHP','polish zloty':'PLN','turkish lira':'TRY'
};
export function normalizeFinanceCurrencyCode(value:unknown):string|null{
 if(!present(value))return null;
 const raw=String(value).normalize('NFKC').trim().toUpperCase();
 const code=raw.match(/^(?:([A-Z]{3})|.*\(([A-Z]{3})\))$/);
 const candidate=code?.[1]??code?.[2];
 if(candidate&&financeCurrencyCodes.has(candidate))return candidate;
 const key=normalize(raw);
 if(financeCurrencyNameCodes[key])return financeCurrencyNameCodes[key];
 const prefixed=key.match(/^(?:us|u s|united states) dollar(?:s)?$/);
 if(prefixed)return 'USD';
 const regional=raw.match(/^(US|CA|AU|NZ|HK|SG)\s*\$/);
 if(regional)return ({US:'USD',CA:'CAD',AU:'AUD',NZ:'NZD',HK:'HKD',SG:'SGD'} as Record<string,string>)[regional[1]];
 return null;
}
const present=(value:unknown)=>value!==null&&value!==undefined&&String(value).trim()!=='';
const numeric=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value);
const isDocumentTotalField=(field:string)=>/(^|\b)(total|subtotal|grand total|amount due|balance due|invoice total|order total|document total)(\b|$)/i.test(normalize(field));
function namesOf(source:DashboardPreparedData|readonly string[]){return Array.isArray(source)?source:(source as DashboardPreparedData).columns.map(column=>column.name);}
export function identifyFinanceFields(source:DashboardPreparedData|readonly string[],previous:readonly {sourceField:string;canonicalConcept:string}[]=[]):FinanceFieldInterpretation[]{
 const names=namesOf(source),data=Array.isArray(source)?null:source as DashboardPreparedData;
 const prior=new Map(previous.filter(mapping=>FINANCE_FIELD_ROLES.includes(mapping.canonicalConcept as FinanceFieldRole)).map(mapping=>[mapping.sourceField,mapping.canonicalConcept as FinanceFieldRole]));
 return names.map(sourceField=>{
  const key=normalize(sourceField),exact=Object.entries(aliases).flatMap(([role,list])=>list.includes(key)?[{role:role as FinanceFieldRole,score:0.98,evidence:'Exact Finance field-name match: '+sourceField}]:[]);
  const ranked=exact.length?exact:Object.entries(aliases).flatMap(([role,list])=>list.flatMap(alias=>{
   const tokens=normalize(alias).split(' '),parts=key.split(' '),overlap=tokens.filter(token=>parts.includes(token)).length;
   return overlap>0?[{role:role as FinanceFieldRole,score:Math.min(0.88,0.62+0.25*overlap/tokens.length),evidence:'Possible Finance interpretation from partial field-name match: "'+alias+'".'}]:[];
  }));
  ranked.sort((a,b)=>b.score-a.score);
  const column=data?.columns.find(item=>item.name===sourceField),values=data?.rows.map(row=>row[sourceField])??[];
  const complete=values.length>0&&values.every(present),distinctCount=new Set(values.filter(present).map(value=>JSON.stringify(value))).size,unique=complete&&distinctCount===values.length;
  const isNumeric=Boolean(column?.dataType==='NUMBER'&&values.some(numeric)&&values.filter(present).every(numeric));
  const enriched=ranked.map(item=>{
   let score=item.score,evidence=item.evidence;
   if(['RECORDED_REVENUE','REVENUE','GROSS','GROSS_REVENUE','NET_REVENUE','TOTAL_COST','COST','COGS','OPERATING_EXPENSE','OTHER_COST','REFUND','DISCOUNT','RETURN_AMOUNT','TAX','SHIPPING','QUANTITY','RETURN_QUANTITY'].includes(item.role)){
    if(column?.dataType!=='NUMBER'){score=Math.min(score,0.72);evidence+=' Prepared values are not typed as a numeric measure.';}
    else if(!isNumeric){score=Math.min(score,0.5);evidence+=' Present values are not consistently finite numbers.';}
    else if(!complete){evidence+=' Some prepared values are missing; the field meaning is retained and only calculations requiring those missing values are withheld.';}
    if(isNumeric&&['QUANTITY','RETURN_QUANTITY'].includes(item.role)&&values.some(value=>(value as number)<0)){score=Math.min(score,0.82);evidence+=' Negative quantity values require review.';}
   }
   if(['ORDER','INVOICE','LINE_ITEM','TRANSACTION'].includes(item.role)&&!complete){score=Math.min(score,0.82);evidence+=' Some identifier values are missing.';}
   if(item.role==='IDENTIFIER'&&!unique){score=Math.min(score,0.82);evidence+=' Values do not form a complete unique key in this prepared version.';}
   if(item.role==='TIME'&&column?.dataType!=='DATE'){score=Math.min(score,0.78);evidence+=' Prepared values do not establish a typed date field.';}
   if(item.role==='CURRENCY'&&complete){const labels=new Set(values.map(value=>String(value).trim().toUpperCase()));evidence+=' Currency values will be kept in separate groups: '+[...labels].slice(0,8).join(', ')+'.';}
   return {...item,score,evidence};
  }).sort((a,b)=>b.score-a.score);
  const saved=prior.get(sourceField),top=enriched[0],ties=enriched.filter(item=>top&&item.score===top.score);
  if(saved)return {sourceField,role:saved,confidence:1,evidence:['Preserved previously confirmed Finance interpretation.'],alternatives:[...new Set(enriched.map(item=>item.role).filter(role=>role!==saved))].slice(0,4),ambiguous:false,confirmed:true,dataType:column?.dataType,complete,distinctCount,unique,numeric:isNumeric};
  const ambiguous=ties.length>1,accepted=Boolean(top&&!ambiguous&&top.score>=FINANCE_AUTO_CONFIRM_THRESHOLD);
  return {sourceField,role:accepted?top!.role:null,confidence:top?.score??0,evidence:enriched.slice(0,3).map(item=>item.evidence),alternatives:[...new Set(enriched.map(item=>item.role))].slice(0,5),ambiguous,confirmed:accepted,dataType:column?.dataType,complete,distinctCount,unique,numeric:isNumeric};
 });
}
export type FinanceInterpretation={
 version:1;fields:FinanceFieldInterpretation[];autoConfirmedMappings:{sourceField:string;canonicalConcept:FinanceFieldRole;confidence:number;evidence:string[];confirmationSource?:'AUTO'|'USER'}[];
 confirmedMappings:{sourceField:string;canonicalConcept:FinanceFieldRole;confidence:number;evidence:string[];confirmationSource?:'AUTO'|'USER'}[];
 rowGrain:{level:'LINE_ITEM'|'DOCUMENT'|'TRANSACTION'|'RECORD'|'UNKNOWN';keyFields:string[];evidence:string};
 transactionRelationships:{parentField:string;childField:string;relationship:'ONE_TO_ONE'|'ONE_TO_MANY'|'MANY_TO_ONE'|'MANY_TO_MANY'|'UNKNOWN';parentCount:number;childCount:number;evidence:string}[];
 reportingPeriod:{dateFields:string[];primaryDateField:string|null;start:string|null;end:string|null;coverageDays:number|null;evidence:string};
 currency:{field:string|null;values:string[];mode:'SINGLE'|'MULTI'|'UNSPECIFIED';conflict:boolean;evidence:string};
 repeatedDocumentTotals:{fields:string[];documentField:string|null;repeatedFields:string[];evidence:string[]};
 cancellation:{statusField:string|null;statusFields:string[];ambiguous:boolean;excludedStatuses:string[];excludedRows:number;evidence:string};
 revenueBasis:{recordedField:string|null;recordedMatches:'GROSS'|'NET'|'UNKNOWN';discountIncluded:boolean|null;refundIncluded:boolean|null;returnAmountIncluded:boolean|null;returnAmountAdjustmentAligned:boolean|null;discountsAligned:boolean|null;refundsAligned:boolean|null;refundRelationshipEvidence:string;returnsAligned:boolean|null;returnAmountAligned:boolean|null;returnQuantityAligned:boolean|null;taxAligned:boolean|null;shippingAligned:boolean|null;taxIncluded:boolean|null;shippingIncluded:boolean|null;taxShippingIncluded:boolean|null;evidence:string};
 warnings:string[];notes:string[];
};
export function interpretFinance(data:DashboardPreparedData,overrides:Record<string,FinanceFieldRole>={},overrideSources:Record<string,'AUTO'|'USER'>={}):FinanceInterpretation{
 let fields:FinanceFieldInterpretation[]=identifyFinanceFields(data).map(field=>{
  const role=overrides[field.sourceField];
  return role?{...field,role,confidence:1,confirmed:true,confirmationSource:overrideSources[field.sourceField]??('USER' as const),ambiguous:false,evidence:['Explicit Finance field interpretation override.']}:{...field,confirmationSource:field.confirmed?('AUTO' as const):undefined};
 });
 const roleGroups=new Map<FinanceFieldRole,FinanceFieldInterpretation[]>();
 for(const field of fields)if(field.role&&field.role!=='IGNORE')roleGroups.set(field.role,[...(roleGroups.get(field.role)??[]),field]);
 for(const [role,group] of roleGroups){
  if(group.length<2)continue;
  const userSelected=group.filter(field=>overrides[field.sourceField]===role&&overrideSources[field.sourceField]==='USER');
  const ranked=[...group].sort((left,right)=>right.confidence-left.confidence),best=ranked[0],next=ranked[1];
  const selected=userSelected.length===1?userSelected[0]:userSelected.length===0&&best&&best.confidence>=FINANCE_AUTO_CONFIRM_THRESHOLD&&(!next||best.confidence>next.confidence)?best:null;
  if(selected){
   fields=fields.map(field=>group.includes(field)&&field!==selected?{...field,role:null,confirmed:false,ambiguous:false,evidence:[...field.evidence,'A stronger, uniquely supported source field was selected for this Finance concept.']}:field);
  }else{
   fields=fields.map(field=>group.includes(field)?{...field,role:null,confirmed:false,ambiguous:true,evidence:[...field.evidence,'Multiple equally supported source columns match this Finance concept; the correct field is not established automatically.']}:field);
  }
 }
 const autoConfirmedMappings=fields.filter(field=>field.role&&field.confirmed&&field.confirmationSource==='AUTO').map(field=>({sourceField:field.sourceField,canonicalConcept:field.role!,confidence:field.confidence,evidence:field.evidence,confirmationSource:field.confirmationSource}));
 const confirmedMappings=fields.filter(field=>field.role&&field.confirmed).map(field=>({sourceField:field.sourceField,canonicalConcept:field.role!,confidence:field.confidence,evidence:field.evidence,confirmationSource:field.confirmationSource}));
 const find=(role:FinanceFieldRole)=>fields.filter(field=>field.role===role);
 const documents=[...find('ORDER'),...find('INVOICE'),...find('TRANSACTION')].filter(field=>field.complete);
 const lineFields=find('LINE_ITEM').filter(field=>field.complete);
 let rowGrain:FinanceInterpretation['rowGrain']={level:'UNKNOWN',keyFields:[],evidence:'Prepared values do not establish a unique transaction, document or line-item grain.'};
 const compositeLine=documents.flatMap(document=>lineFields.map(line=>({document,line,unique:data.rows.length>0&&data.rows.every(row=>present(row[document.sourceField])&&present(row[line.sourceField]))&&new Set(data.rows.map(row=>JSON.stringify([row[document.sourceField],row[line.sourceField]]))).size===data.rows.length}))).find(item=>item.unique);
 const uniqueLine=lineFields.find(field=>field.unique);
 const uniqueDocument=documents.find(field=>field.unique);
 const uniqueRecord=fields.find(field=>field.role==='IDENTIFIER'&&field.unique);
 if(compositeLine)rowGrain={level:'LINE_ITEM',keyFields:[compositeLine.document.sourceField,compositeLine.line.sourceField],evidence:'A complete unique document and line-item pair establishes line-item grain.'};
 else if(uniqueLine)rowGrain={level:'LINE_ITEM',keyFields:[uniqueLine.sourceField],evidence:'A complete globally unique line-item identifier establishes one row per line item.'};
 else if(uniqueDocument)rowGrain={level:uniqueDocument.role==='TRANSACTION'?'TRANSACTION':'DOCUMENT',keyFields:[uniqueDocument.sourceField],evidence:'A complete unique document/transaction identifier establishes one row per document or transaction.'};
 else if(uniqueRecord)rowGrain={level:'RECORD',keyFields:[uniqueRecord.sourceField],evidence:'A complete unique source record identifier establishes record-level grain.'};
 else {const rowKeyRoles=new Set<FinanceFieldRole>(['ORDER','INVOICE','TRANSACTION','LINE_ITEM','IDENTIFIER','CUSTOMER','PRODUCT','TIME']);const measureRoles=new Set<FinanceFieldRole>(['RECORDED_REVENUE','REVENUE','GROSS','GROSS_REVENUE','NET_REVENUE','TOTAL_COST','COST','UNIT_COST','COGS','OPERATING_EXPENSE','OTHER_COST','QUANTITY','REFUND','DISCOUNT','RETURN_AMOUNT','RETURN_QUANTITY','TAX','SHIPPING']);const nonKeyDimensionRoles=new Set<FinanceFieldRole>(['CURRENCY','STATUS','CATEGORY','GEOGRAPHY']);const signatureColumns=data.columns.filter(column=>{if(!data.rows.length||!data.rows.every(row=>present(row[column.name])))return false;const candidate=fields.find(field=>field.sourceField===column.name);const role=candidate?.role??'IGNORE';const isMeasure=measureRoles.has(role)||Boolean(candidate?.alternatives.some(alternative=>measureRoles.has(alternative)));const isNonKeyDimension=nonKeyDimensionRoles.has(role)||Boolean(candidate?.alternatives.some(alternative=>nonKeyDimensionRoles.has(alternative)));const superseded=Boolean(candidate&&(candidate.role==='IGNORE'||candidate.evidence.some(evidence=>evidence.includes('Another source column was explicitly selected'))));return !isMeasure&&!isNonKeyDimension&&!superseded&&(column.dataType!=='NUMBER'||rowKeyRoles.has(role));});const signatures=data.rows.map(row=>JSON.stringify(signatureColumns.map(column=>row[column.name])));if(signatureColumns.length>0&&new Set(signatures).size===data.rows.length)rowGrain={level:'RECORD',keyFields:signatureColumns.map(column=>column.name),evidence:'The complete non-measure source columns '+signatureColumns.map(column=>column.name).join(', ')+' form a distinct row signature; incomplete unrelated columns do not prevent row-grain inference.'};}
 const relationshipParents=[...find('ORDER'),...find('INVOICE'),...find('TRANSACTION')];
 const relationshipChildren=[...find('TRANSACTION'),...find('LINE_ITEM')];
 const transactionRelationships:FinanceInterpretation['transactionRelationships']=[];
 for(const parent of relationshipParents)for(const child of relationshipChildren){
  if(parent.sourceField===child.sourceField)continue;
  const pairs=data.rows.map(row=>({parent:row[parent.sourceField],child:row[child.sourceField]}));
  const completePairs=pairs.length>0&&pairs.every(pair=>present(pair.parent)&&present(pair.child));
  if(!completePairs){transactionRelationships.push({parentField:parent.sourceField,childField:child.sourceField,relationship:'UNKNOWN',parentCount:new Set(pairs.filter(pair=>present(pair.parent)).map(pair=>String(pair.parent))).size,childCount:new Set(pairs.filter(pair=>present(pair.child)).map(pair=>String(pair.child))).size,evidence:'The prepared rows do not contain complete values for both identifiers; their relationship is not assumed.'});continue;}
  const parentChildren=new Map<string,Set<string>>(),childParents=new Map<string,Set<string>>();
  for(const pair of pairs){const p=String(pair.parent),ch=String(pair.child);parentChildren.set(p,new Set([...(parentChildren.get(p)??[]),ch]));childParents.set(ch,new Set([...(childParents.get(ch)??[]),p]));}
  const parentMany=[...parentChildren.values()].some(values=>values.size>1),childMany=[...childParents.values()].some(values=>values.size>1);
  const relationship=parentMany?(childMany?'MANY_TO_MANY':'ONE_TO_MANY'):(childMany?'MANY_TO_ONE':'ONE_TO_ONE');
  transactionRelationships.push({parentField:parent.sourceField,childField:child.sourceField,relationship,parentCount:parentChildren.size,childCount:childParents.size,evidence:parent.sourceField+' to '+child.sourceField+' relationship inferred from '+pairs.length+' complete prepared-row pairs.'});
 }
 const dateFields=find('TIME');
 const dateField=dateFields.length===1?dateFields[0].sourceField:null;
 const dateCandidates=fields.filter(field=>(!field.role||field.role==='IGNORE')&&field.alternatives.includes('TIME')&&field.confidence>=0.68).map(field=>field.sourceField);
 const dateValues=dateField?data.rows.map(row=>{
  const value:unknown=row[dateField];
  if(value instanceof Date&&!Number.isNaN(value.getTime()))return value.toISOString().slice(0,10);
  if(typeof value!=='string')return null;
  const raw=value.trim();
  if(!/^\d{4}[-/]\d{2}[-/]\d{2}(?:[T ][0-9:.+\-Z]+)?$/i.test(raw))return null;
  const normalized=raw.replace(/\//g,'-').slice(0,10);
  const parsed=Date.parse(normalized+'T00:00:00Z');
  return Number.isFinite(parsed)&&new Date(parsed).toISOString().slice(0,10)===normalized?normalized:null;
 }).filter((value):value is string=>Boolean(value)):[];
 const sortedDates=[...dateValues].sort();
 const periodStart=sortedDates[0]??null,periodEnd=sortedDates[sortedDates.length-1]??null;
 const coverageDays=periodStart&&periodEnd?Math.floor((Date.parse(periodEnd+'T00:00:00Z')-Date.parse(periodStart+'T00:00:00Z'))/86400000)+1:null;
 const reportingPeriod:FinanceInterpretation['reportingPeriod']={
  dateFields:[...new Set([...dateFields.map(field=>field.sourceField),...dateCandidates])],
  primaryDateField:dateField,start:periodStart,end:periodEnd,coverageDays,
  evidence:dateField&&periodStart&&periodEnd?'Reporting period inferred from '+dateField+': '+periodStart+' through '+periodEnd+'.':dateCandidates.length?'Date-like fields were detected but their reporting-date role is ambiguous.':'No unambiguous reporting date field or valid ISO date values were established.'
 };
 const currencyFields=find('CURRENCY'),currencyField=currencyFields.length===1?currencyFields[0].sourceField:null;
 const currencyConcepts=['RECORDED_REVENUE','REVENUE','GROSS','GROSS_REVENUE','NET_REVENUE','TOTAL_COST','COST','COGS','OPERATING_EXPENSE','OTHER_COST','REFUND','DISCOUNT','RETURN_AMOUNT','TAX','SHIPPING'];
 const explicitCurrencyCodes=[...new Set(fields.filter(field=>field.numeric&&!(field.role==='IGNORE'&&field.confirmationSource==='USER')&&!field.evidence.some(evidence=>evidence.includes('Another source column was explicitly selected'))&&(currencyConcepts.includes(String(field.role))||field.alternatives.some(role=>currencyConcepts.includes(role)))).flatMap(field=>[...normalize(field.sourceField).toUpperCase().matchAll(/(?:^|[\s_(])(USD|EUR|GBP|JPY|CAD|AUD|NZD|CHF|CNY|INR|SGD|HKD)(?=$|[\s).])/g)].map(match=>match[1])))];
 const rowCurrencyValues=currencyField?[...new Set(data.rows.map(row=>present(row[currencyField])?(normalizeFinanceCurrencyCode(row[currencyField])??String(row[currencyField]).trim().toUpperCase()):'').filter(Boolean))]:[];
 // Prepared numeric conversion removes currency symbols. Recover explicit symbols from
 // the aligned source rows so formatted monetary values still provide currency evidence.
 const provenance=data.profile.provenance as {preparedSourceRowIndexes?:number[]}|undefined;
 const sourceIndexes=provenance?.preparedSourceRowIndexes?.length===data.rows.length
  ?provenance.preparedSourceRowIndexes
  :data.rawRows.length===data.rows.length?data.rows.map((_,index)=>index):[];
 const monetarySourceFields=fields.filter(field=>field.numeric&&!(field.role==='IGNORE'&&field.confirmationSource==='USER')&&!field.evidence.some(evidence=>evidence.includes('Another source column was explicitly selected'))&&(currencyConcepts.includes(String(field.role))||field.alternatives.some(role=>currencyConcepts.includes(role))));
 const rawCurrencySymbols=currencyField?[]:[...new Set(monetarySourceFields.flatMap(field=>data.rows.flatMap((_,index)=>{
  const raw=sourceIndexes.length?data.rawRows[sourceIndexes[index]]?.[field.sourceField]:null;
  if(typeof raw!=='string')return [];
  return [...raw.matchAll(/[€£₹₩₽₺₫¥￥$]/g)].map(match=>match[0]);
 })))];
 const currencyConflict=Boolean(currencyField&&explicitCurrencyCodes.length&&(new Set(explicitCurrencyCodes).size!==1||rowCurrencyValues.some(value=>/^[A-Z]{3}$/.test(value)&&value!==explicitCurrencyCodes[0])));
 const currencyValues=currencyField?[...new Set([...rowCurrencyValues,...explicitCurrencyCodes])]:[...new Set([...explicitCurrencyCodes,...rawCurrencySymbols])];
 const currency:FinanceInterpretation['currency']={field:currencyField,values:currencyValues,mode:currencyValues.length>1?'MULTI':currencyValues.length===1?'SINGLE':'UNSPECIFIED',conflict:currencyConflict,evidence:currencyConflict?'Row-level currency values conflict with explicit currency codes embedded in monetary source-field names; monetary amounts cannot be safely partitioned.':currencyField&&rowCurrencyValues.length?'Currency values were read from the prepared currency field and will be kept in separate groups.':currencyField&&explicitCurrencyCodes.length?'The currency field contains no usable values; a single explicit currency code was inferred from monetary source-field names: '+explicitCurrencyCodes.join(', ')+'.':currencyField?'A currency field was identified but contains no usable values and no explicit source currency code was found.':rawCurrencySymbols.length?'Currency symbols were recovered from the original monetary values: '+rawCurrencySymbols.join(', ')+'.':currencyValues.length?'An explicit currency code was inferred from monetary source-field names: '+currencyValues.join(', ')+'.':'No unambiguous source currency code or symbol was established; monetary values remain unlabelled rather than receiving a customer-entered or invented currency.'};
 const monetary=fields.filter(field=>['RECORDED_REVENUE','REVENUE','GROSS','GROSS_REVENUE','NET_REVENUE','TOTAL_COST','COST','COGS','OPERATING_EXPENSE','OTHER_COST','REFUND','DISCOUNT','RETURN_AMOUNT','RETURN_QUANTITY','QUANTITY','TAX','SHIPPING'].includes(String(field.role))&&field.numeric);
 const refundField=find('REFUND')[0]?.sourceField??null;
 const discountField=find('DISCOUNT')[0]?.sourceField??null;
 const discountParentReference=identifyFinanceDiscountParentReference(data.columns.map(column=>column.name));
 const discountParentDocumentCandidates=discountParentReference?fields.filter(field=>field.sourceField!==discountParentReference.field&&(field.role===discountParentReference.documentRole||field.alternatives.includes(discountParentReference.documentRole))):[];
 const refundParentReference=identifyFinanceRefundParentReference(data.columns.map(column=>column.name));
 const refundParentDocumentField=refundParentReference?find(refundParentReference.documentRole)[0]?.sourceField??null:null;
 const refundCancelled=(value:unknown)=>{const status=String(value??'').trim().toLowerCase();return /(?:^|[\s:_-])(cancel|cancelled|canceled|void|voided|deleted)(?:$|[\s:_-])/.test(status)&&!/(?:^|[\s:_-])(?:not|non)[\s:_-]+(?:cancel|cancelled|canceled|void|voided|deleted)(?:$|[\s:_-])/.test(status);};
 const refundStatusFields=fields.filter(field=>(field.role==='STATUS'||(!field.role&&field.alternatives.includes('STATUS')&&field.confidence>=0.68&&!field.evidence.some(evidence=>evidence.includes('Another source column was explicitly selected'))))&&!/(shipping|shipment|fulfillment|delivery|dispatch|customer|product|subscription|employee|refund|return)/i.test(field.sourceField)).map(field=>field.sourceField);
 const refundRowsForLink=data.rows.filter(row=>!refundStatusFields.some(source=>refundCancelled(row[source])));
 const refundBaseCandidates=[find('RECORDED_REVENUE')[0]?.sourceField,find('REVENUE')[0]?.sourceField,find('GROSS_REVENUE')[0]?.sourceField,find('GROSS')[0]?.sourceField,find('NET_REVENUE')[0]?.sourceField].filter((source):source is string=>Boolean(source));
 const refundBaseField=refundParentDocumentField?refundBaseCandidates.find(source=>refundRowsForLink.some(row=>present(row[refundParentDocumentField])&&numeric(row[source])))??null:null;
 const refundIdentityFields=refundField?financeRefundIdentityFields(refundRowsForLink,refundField,data.columns.map(column=>column.name),rowGrain.level==='UNKNOWN'?[]:rowGrain.keyFields):null;
  const verifiedRefundIdentity=Boolean(refundIdentityFields?.some(isFinanceRefundSpecificIdentityField));
 const linkedOriginalRefunds=refundField&&refundParentReference&&refundParentDocumentField&&refundBaseField&&refundIdentityFields
  ?aggregateFinanceRefundsToOriginalDocument(refundRowsForLink,refundParentDocumentField,refundBaseField,refundField,refundParentReference.field,refundIdentityFields):null;
 const returnAmountField=find('RETURN_AMOUNT')[0]?.sourceField??null;
 const returnQuantityField=find('RETURN_QUANTITY')[0]?.sourceField??null;
 const returnParentReference=identifyFinanceReturnParentReference(data.columns.map(column=>column.name));
 const returnParentDocumentCandidates=returnParentReference?fields.filter(field=>field.sourceField!==returnParentReference.field&&field.role===returnParentReference.documentRole).map(field=>field.sourceField):[];
 const returnParentDocumentField=returnParentReference?(returnParentDocumentCandidates.length===1?returnParentDocumentCandidates[0]:returnParentDocumentCandidates.length===0?returnParentReference.field:null):null;
 const returnBaseCandidates=[find('RECORDED_REVENUE')[0]?.sourceField,find('REVENUE')[0]?.sourceField,find('GROSS_REVENUE')[0]?.sourceField,find('GROSS')[0]?.sourceField,find('NET_REVENUE')[0]?.sourceField].filter((source):source is string=>Boolean(source));
 const returnBaseField=returnParentDocumentField?returnBaseCandidates.find(source=>refundRowsForLink.some(row=>present(row[returnParentDocumentField])&&numeric(row[source])))??null:null;
 const returnQuantityBaseField=find('QUANTITY')[0]?.sourceField??null;
 const returnAmountIdentityFields=returnAmountField?financeReturnIdentityFields(refundRowsForLink,returnAmountField,data.columns.map(column=>column.name),rowGrain.level==='UNKNOWN'?[]:rowGrain.keyFields):null;
 const returnQuantityIdentityFields=returnQuantityField?financeReturnIdentityFields(refundRowsForLink,returnQuantityField,data.columns.map(column=>column.name),rowGrain.level==='UNKNOWN'?[]:rowGrain.keyFields):null;
 const linkedOriginalReturnAmounts=returnAmountField&&returnParentReference&&returnParentDocumentField&&returnAmountIdentityFields
  ?aggregateFinanceReturnsToOriginalDocument(refundRowsForLink,returnParentDocumentField,returnBaseField,returnAmountField,returnParentReference.field,returnAmountIdentityFields):null;
 const linkedOriginalReturnQuantities=returnQuantityField&&returnParentReference&&returnParentDocumentField&&returnQuantityIdentityFields
  ?aggregateFinanceReturnsToOriginalDocument(refundRowsForLink,returnParentDocumentField,returnQuantityBaseField,returnQuantityField,returnParentReference.field,returnQuantityIdentityFields):null;
 const discountBaseCandidates=[find('RECORDED_REVENUE')[0]?.sourceField,find('REVENUE')[0]?.sourceField,find('GROSS_REVENUE')[0]?.sourceField,find('GROSS')[0]?.sourceField,find('NET_REVENUE')[0]?.sourceField].filter((source):source is string=>Boolean(source));
 const discountDocumentCandidates=[...find('ORDER'),...find('INVOICE'),...find('TRANSACTION')].filter(field=>field.complete);
 const discountParentDocumentField=discountParentReference?(discountParentDocumentCandidates.length===1?discountParentDocumentCandidates[0].sourceField:null):(discountDocumentCandidates.length===1?discountDocumentCandidates[0].sourceField:null);
 const discountReferenceField=discountParentReference?.field??discountParentDocumentField;
 const discountBaseField=discountParentDocumentField?discountBaseCandidates.find(source=>data.rows.some(row=>present(row[discountParentDocumentField])&&numeric(row[source])))??null:null;
 const discountIdentityFields=discountField?financeDiscountIdentityFields(data.rows,discountField,data.columns.map(column=>column.name),rowGrain.level==='UNKNOWN'?[]:rowGrain.keyFields):null;
 const verifiedDiscountIdentity=Boolean(discountIdentityFields);
 const discountRowsForLink=data.rows.filter(row=>!refundStatusFields.some(source=>refundCancelled(row[source])));
 const linkedOriginalDiscounts=discountField&&discountReferenceField&&discountParentDocumentField&&discountBaseField&&discountIdentityFields
  ?aggregateFinanceDiscountsToOriginalDocument(discountRowsForLink,discountParentDocumentField,discountBaseField,discountField,discountReferenceField,discountIdentityFields):null;
 const repeated:string[]=[],repeatedEvidence:string[]=[];
 const documentFields=[...new Set([...find('ORDER'),...find('INVOICE'),...find('TRANSACTION')].map(field=>field.sourceField))];
 const documentField=documentFields[0]??null;
 if(documentFields.length){
  for(const field of monetary){
   if(field.sourceField===refundField&&linkedOriginalRefunds&&verifiedRefundIdentity)continue;
   if(field.sourceField===discountField&&linkedOriginalDiscounts&&verifiedDiscountIdentity)continue;
   if(field.sourceField===returnAmountField&&linkedOriginalReturnAmounts)continue;
   if(field.sourceField===returnQuantityField&&linkedOriginalReturnQuantities)continue;
   for(const keyField of documentFields){
    if(!data.rows.length||!data.rows.every(row=>present(row[keyField])))continue;
    const groups=new Map<string,number[]>();
    for(const row of data.rows){const id=row[keyField],value=row[field.sourceField];if(!present(id)||!numeric(value))continue;const key=String(id);groups.set(key,[...(groups.get(key)??[]),value]);}
    const multiRowGroups=[...groups.values()].filter(values=>values.length>1);
    if(multiRowGroups.length){
     if(isDocumentTotalField(field.sourceField)){
      const deduplicated=aggregateFinanceRepeatedDocumentTotal(data.rows,keyField,field.sourceField);
      repeated.push(field.sourceField);
      repeatedEvidence.push(deduplicated?field.sourceField+' repeats an identical document-level total within '+multiRowGroups.length+' document group(s) keyed by '+keyField+'; one value per document is retained to prevent double-counting.':field.sourceField+' has multiple conflicting or incomplete values within document groups keyed by '+keyField+'; its additive total is withheld rather than summing document totals.');
      break;
     }
     const repeatedGroups=multiRowGroups.filter(values=>values.every(value=>value===values[0]));
     if(repeatedGroups.length){repeated.push(field.sourceField);repeatedEvidence.push(field.sourceField+' repeats an identical value within '+repeatedGroups.length+' multi-row document group(s) keyed by '+keyField+'. The source does not establish whether this is a repeated document total or equal row-level values; only this additive measure is withheld rather than guessed.');break;}
    }
   }
  }
 }
 const statusFields=fields.filter(field=>(field.role==='STATUS'||(!field.role&&field.alternatives.includes('STATUS')&&field.confidence>=0.68&&!field.evidence.some(evidence=>evidence.includes('Another source column was explicitly selected'))))&&!/(shipping|shipment|fulfillment|delivery|dispatch|customer|product|subscription|employee|refund|return)/i.test(field.sourceField));
 const isCancellationStatus=(value:string)=>/(?:^|[\s:_-])(cancel|cancelled|canceled|void|voided|deleted)(?:$|[\s:_-])/.test(value)&&!/(?:^|[\s:_-])(?:not|non)[\s:_-]+(?:cancel|cancelled|canceled|void|voided|deleted)(?:$|[\s:_-])/.test(value);
 const cancellationCandidates=statusFields.map(field=>({field,values:[...new Set(data.rows.map(row=>present(row[field.sourceField])?String(row[field.sourceField]).trim().toLowerCase():'').filter(Boolean))]})).filter(item=>item.values.some(isCancellationStatus));
 const cancellationStatusFields=cancellationCandidates.map(item=>item.field.sourceField);
 const cancellationField=cancellationStatusFields.length===1?cancellationStatusFields[0]:null;
 const excludedStatuses=[...new Set(cancellationCandidates.flatMap(item=>item.values.filter(isCancellationStatus)))];
 const excludedRows=data.rows.filter(row=>cancellationStatusFields.some(source=>isCancellationStatus(String(row[source]??'').trim().toLowerCase()))).length;
 const cancellation:FinanceInterpretation['cancellation']={statusField:cancellationField,statusFields:cancellationStatusFields,ambiguous:cancellationStatusFields.length>1,excludedStatuses,excludedRows,evidence:cancellationStatusFields.length?'Rows marked '+excludedStatuses.join(', ')+' in transaction-relevant status fields are excluded from financial aggregations; refunded and returned statuses are not treated as cancellations.'+(cancellationStatusFields.length>1?' Multiple relevant status fields are combined conservatively.':''):find('STATUS').length?'Status fields do not establish a transaction cancellation status.':'No status field was established for cancellation handling.'};
 const recordedField=find('RECORDED_REVENUE')[0]?.sourceField??find('REVENUE')[0]?.sourceField??null;
 const grossField=find('GROSS_REVENUE')[0]?.sourceField??find('GROSS')[0]?.sourceField??null;
 const netField=find('NET_REVENUE')[0]?.sourceField??null;
 const taxField=find('TAX')[0]?.sourceField??null,shippingField=find('SHIPPING')[0]?.sourceField??null;
 const activeRows=data.rows.filter(row=>!cancellationStatusFields.some(source=>isCancellationStatus(String(row[source]??'').trim().toLowerCase())));
 const close=(left:number,right:number)=>Math.abs(left-right)<=Math.max(0.01,Math.max(Math.abs(left),Math.abs(right))*0.000001);
 const rowAmount=(row:DashboardRow,source:string|null)=>source&&numeric(row[source])?row[source] as number:null;
 const alignedOnRowGrain=(source:string|null)=>Boolean(source&&!repeated.includes(source)&&activeRows.length&&activeRows.every(row=>rowAmount(row,source)!==null));
 const linkedDocumentCandidates=[...find('ORDER'),...find('INVOICE'),...find('TRANSACTION')].filter(field=>field.complete).map(field=>field.sourceField);
 const linkedDocumentField=linkedDocumentCandidates.length===1?linkedDocumentCandidates[0]:null;
 const linkedRowIdentityFields=(rowGrain.level==='LINE_ITEM'||rowGrain.level==='RECORD')?rowGrain.keyFields:[];
 const linkedDocumentMeasure=(source:string|null,mode:'SINGLE_PER_DOCUMENT'|'SUM_DISTINCT_ROWS')=>{
  if(!source||!linkedDocumentField||repeated.includes(source)&&!isDocumentTotalField(source))return null;
  if(mode==='SINGLE_PER_DOCUMENT'&&isDocumentTotalField(source)){
   const totals=aggregateFinanceRepeatedDocumentTotal(activeRows,linkedDocumentField,source);
   if(totals)return totals;
  }
  return aggregateFinanceDocumentMeasure(activeRows,linkedDocumentField,source,linkedRowIdentityFields,mode,mode==='SINGLE_PER_DOCUMENT',source===shippingField||source===returnAmountField||source===returnQuantityField);
 };
 const linkedAdjustmentMeasure=(source:string|null)=>source===refundField&&linkedOriginalRefunds&&(!repeated.includes(source)||verifiedRefundIdentity)?linkedOriginalRefunds:source===discountField&&linkedOriginalDiscounts&&(!repeated.includes(source)||verifiedDiscountIdentity)?linkedOriginalDiscounts:source===returnAmountField&&linkedOriginalReturnAmounts?linkedOriginalReturnAmounts:linkedDocumentMeasure(source,'SUM_DISTINCT_ROWS');
 const linkedSingleMeasure=(source:string|null)=>linkedDocumentMeasure(source,'SINGLE_PER_DOCUMENT');
 const discountsLinked=Boolean(discountField&&linkedAdjustmentMeasure(discountField));
 const refundsLinked=Boolean(refundField&&linkedAdjustmentMeasure(refundField));
 const taxLinked=Boolean(taxField&&linkedAdjustmentMeasure(taxField));
 const shippingLinked=Boolean(shippingField&&linkedAdjustmentMeasure(shippingField));
 const discountsAligned=discountField?Boolean(alignedOnRowGrain(discountField)||discountsLinked):null;
 const documentTransactionLinks=transactionRelationships.filter(link=>{
  const parentRole=fields.find(field=>field.sourceField===link.parentField)?.role;
  const childRole=fields.find(field=>field.sourceField===link.childField)?.role;
  return (parentRole==='ORDER'||parentRole==='INVOICE')&&childRole==='TRANSACTION';
 });
 const ambiguousRefundLink=documentTransactionLinks.some(link=>link.relationship==='UNKNOWN'||link.relationship==='MANY_TO_ONE'||link.relationship==='MANY_TO_MANY');
 const refundsAligned=refundField?Boolean((alignedOnRowGrain(refundField)&&!ambiguousRefundLink)||refundsLinked):null;
 const refundRelationshipEvidence=!refundField?'No separate refund field was identified.':linkedOriginalRefunds&&refundsLinked?'Refund records were linked to original '+refundParentReference!.documentRole.toLowerCase()+' identifiers; every refund reference resolved to the original document population and each partial-refund record had a unique identity.':ambiguousRefundLink&&!refundsLinked?'Refund and document transaction identifiers have incomplete or ambiguous relationships; refunds remain separate and are not applied to revenue.':refundsLinked?'Sparse refund entries were linked to complete document identifiers and summed only across verified unique source rows.':documentTransactionLinks.length&&refundsAligned?'Refund values align to the inferred row grain and the document-to-transaction relationship is '+[...new Set(documentTransactionLinks.map(link=>link.relationship))].join(', ')+'.':documentTransactionLinks.length?'A document-to-transaction relationship was found, but refund values are not complete at the inferred row grain.':refundsAligned?'Refund values are complete on every active prepared record; no separate document-to-transaction key was present.':'Refund values are incomplete or repeated at the prepared-row population and are not applied to revenue.';
 const returnAmountAligned=returnAmountField?Boolean(alignedOnRowGrain(returnAmountField)||linkedAdjustmentMeasure(returnAmountField)):null;
 const returnAmountMatchesRefund=Boolean(returnAmountField&&refundField&&activeRows.length&&(activeRows.every(row=>{const returned=rowAmount(row,returnAmountField),refunded=rowAmount(row,refundField);return returned!==null&&refunded!==null&&close(returned,refunded);})||financeDocumentMapsMatch(linkedAdjustmentMeasure(returnAmountField),linkedAdjustmentMeasure(refundField),close)));
 const returnAmountAdjustmentAligned=returnAmountField?returnAmountAligned===true:null;
 const returnQuantityAligned=returnQuantityField?Boolean(alignedOnRowGrain(returnQuantityField)||(linkedOriginalReturnQuantities&&!repeated.includes(returnQuantityField))||linkedDocumentMeasure(returnQuantityField,'SUM_DISTINCT_ROWS')):null;
 const returnsAligned=returnAmountAligned===true||returnQuantityAligned===true?true:returnAmountAligned===false||returnQuantityAligned===false?false:null;
 const taxAligned=taxField?Boolean(alignedOnRowGrain(taxField)||taxLinked):null;
 const shippingAligned=shippingField?Boolean(alignedOnRowGrain(shippingField)||shippingLinked):null;
 const unresolvedAdjustmentAlignment=Boolean((discountField&&discountsAligned!==true)||(refundField&&refundsAligned!==true)||(returnAmountField&&returnAmountAdjustmentAligned!==true));
 const adjustmentFields=[...(discountsAligned===true&&discountField?[discountField]:[]),...(refundsAligned===true&&refundField?[refundField]:[]),...(returnAmountAdjustmentAligned===true&&returnAmountField&&!refundField?[returnAmountField]:[])];
 const adjustmentFactors=new Map<string,number>();
 const adjustmentsComplete=adjustmentFields.length>0&&activeRows.length>0&&adjustmentFields.every(source=>{
  const values=activeRows.map(row=>rowAmount(row,source));
  const complete=values.every((value):value is number=>value!==null);
  if(complete&&(values.every(value=>value>=0)||values.every(value=>value<=0)))adjustmentFactors.set(source,values.every(value=>value<=0)?1:-1);
  return complete&&(values.every(value=>value>=0)||values.every(value=>value<=0));
 });
 const adjustmentEffect=(row:DashboardRow):number|null=>adjustmentsComplete?adjustmentFields.reduce((total,source)=>total+(rowAmount(row,source)??0)*(adjustmentFactors.get(source)??0),0):null;
 const netAmount=(row:DashboardRow):number|null=>{
  const direct=rowAmount(row,netField);if(direct!==null)return direct;
  const gross=rowAmount(row,grossField),effect=adjustmentEffect(row);
  return gross!==null&&effect!==null&&!unresolvedAdjustmentAlignment?gross+effect:null;
 };
 const grossAmount=(row:DashboardRow):number|null=>{
  const direct=rowAmount(row,grossField);if(direct!==null)return direct;
  const net=rowAmount(row,netField),effect=adjustmentEffect(row);
  return net!==null&&effect!==null&&!unresolvedAdjustmentAlignment?net-effect:null;
 };
 const matches=(left:(row:DashboardRow)=>number|null,right:(row:DashboardRow)=>number|null)=>activeRows.length>0&&activeRows.every(row=>{const a=left(row),b=right(row);return a!==null&&b!==null&&close(a,b);});
 const matchesGross=Boolean(recordedField&&(grossField||netField&&adjustmentsComplete)&&matches(row=>rowAmount(row,recordedField),grossAmount));
 const matchesNet=Boolean(recordedField&&(netField||grossField&&adjustmentsComplete)&&matches(row=>rowAmount(row,recordedField),netAmount));
 const adjustmentInclusionMatches:Set<string>[]=[];
 if(recordedField&&adjustmentsComplete&&!unresolvedAdjustmentAlignment&&adjustmentFields.length){
  for(let mask=0;mask<(1<<adjustmentFields.length);mask++){
   const included=new Set(adjustmentFields.filter((_,index)=>(mask&(1<<index))!==0));
   const grossMatch=Boolean(grossField&&activeRows.length&&activeRows.every(row=>{
    const recorded=rowAmount(row,recordedField),gross=rowAmount(row,grossField);
    if(recorded===null||gross===null)return false;
    const effect=adjustmentFields.filter(source=>included.has(source)).reduce((total,source)=>total+(rowAmount(row,source)??0)*(adjustmentFactors.get(source)??0),0);
    return close(recorded,gross+effect);
   }));
   const netMatch=Boolean(netField&&activeRows.length&&activeRows.every(row=>{
    const recorded=rowAmount(row,recordedField),net=rowAmount(row,netField);
    if(recorded===null||net===null)return false;
    const effect=adjustmentFields.filter(source=>!included.has(source)).reduce((total,source)=>total+(rowAmount(row,source)??0)*(adjustmentFactors.get(source)??0),0);
    return close(recorded,net-effect);
   }));
   if(grossMatch||netMatch)adjustmentInclusionMatches.push(included);
  }
 }
 const inclusionFor=(source:string|null,aligned:boolean|null):boolean|null=>{
  if(!source||aligned!==true||unresolvedAdjustmentAlignment||!adjustmentInclusionMatches.length)return null;
  const states=new Set(adjustmentInclusionMatches.map(included=>included.has(source)));
  return states.size===1?[...states][0]:null;
 };
 const inclusionStates=adjustmentFields.map(source=>inclusionFor(source,source===discountField?discountsAligned:source===refundField?refundsAligned:source===returnAmountField?returnAmountAdjustmentAligned:null));
 const allAdjustmentsIncluded=inclusionStates.length>0&&inclusionStates.every(value=>value===true);
 const noAdjustmentsIncluded=inclusionStates.length>0&&inclusionStates.every(value=>value===false);
 const linkedRecorded=linkedSingleMeasure(recordedField);
 const linkedGross=linkedSingleMeasure(grossField);
 const linkedNet=linkedSingleMeasure(netField);
 const linkedAdjustmentFields=adjustmentFields.filter(source=>Boolean(linkedAdjustmentMeasure(source)));
 const linkedAdjustmentMaps=new Map(linkedAdjustmentFields.map(source=>[source,linkedAdjustmentMeasure(source)!] as const));
 const linkedAdjustmentFactors=new Map<string,number>();
 const linkedSignsSupported=!unresolvedAdjustmentAlignment&&linkedAdjustmentFields.length>0&&linkedAdjustmentFields.length===adjustmentFields.length&&linkedAdjustmentFields.every(source=>{
  const values=activeRows.map(row=>rowAmount(row,source)).filter((value):value is number=>value!==null);
  if(values.every(value=>value>=0)||values.every(value=>value<=0)){linkedAdjustmentFactors.set(source,values.every(value=>value<=0)?1:-1);return true;}
  return false;
 });
 const linkedAdjustmentComparison=(base:Map<string,number>,included:Set<string>,subtract:boolean)=>{
  const keys=[...base.keys()].filter(key=>linkedRecorded?.has(key));
  if(!keys.length||!linkedRecorded)return null;
  const actual=new Map<string,number>(),expected=new Map<string,number>();
  for(const key of keys){
   const effect=linkedAdjustmentFields.filter(source=>included.has(source)).reduce((total,source)=>total+(linkedAdjustmentMaps.get(source)?.get(key)??0)*(linkedAdjustmentFactors.get(source)??0),0);
   actual.set(key,linkedRecorded.get(key)!);
   expected.set(key,base.get(key)!+(subtract?-effect:effect));
  }
  return {actual,expected};
 };
 const linkedAdjustmentInclusionMatches:Set<string>[]=[];
 if(linkedSignsSupported&&linkedRecorded){
  for(let mask=0;mask<(1<<linkedAdjustmentFields.length);mask++){
   const included=new Set(linkedAdjustmentFields.filter((_,index)=>(mask&(1<<index))!==0));
   const excluded=new Set(linkedAdjustmentFields.filter(source=>!included.has(source)));
   const grossMaps=linkedGross?linkedAdjustmentComparison(linkedGross,included,false):null;
   const netMaps=linkedNet?linkedAdjustmentComparison(linkedNet,excluded,true):null;
   const grossMatch=Boolean(grossMaps&&financeDocumentMapsMatch(grossMaps.actual,grossMaps.expected,close));
   const netMatch=Boolean(netMaps&&financeDocumentMapsMatch(netMaps.actual,netMaps.expected,close));
   if(grossMatch||netMatch)linkedAdjustmentInclusionMatches.push(included);
  }
 }
 for(const included of linkedAdjustmentInclusionMatches)adjustmentInclusionMatches.push(included);
 const linkedMatchesGross=Boolean(linkedGross&&linkedAdjustmentInclusionMatches.some(included=>{
  if(included.size!==0)return false;
  const maps=linkedAdjustmentComparison(linkedGross,included,false);return Boolean(maps&&financeDocumentMapsMatch(maps.actual,maps.expected,close));
 }));
 const linkedMatchesNet=Boolean(linkedNet&&linkedAdjustmentInclusionMatches.some(included=>{
  if(included.size!==linkedAdjustmentFields.length)return false;
  const excluded=new Set(linkedAdjustmentFields.filter(source=>!included.has(source)));
  const maps=linkedAdjustmentComparison(linkedNet,excluded,true);return Boolean(maps&&financeDocumentMapsMatch(maps.actual,maps.expected,close));
 }));
 const recordedMatches:FinanceInterpretation['revenueBasis']['recordedMatches']=matchesGross&&matchesNet||linkedMatchesGross&&linkedMatchesNet?'UNKNOWN':allAdjustmentsIncluded?'NET':noAdjustmentsIncluded?'GROSS':matchesGross||linkedMatchesGross?'GROSS':matchesNet||linkedMatchesNet?'NET':'UNKNOWN';
 const inclusionFromEstablishedBasis=(aligned:boolean|null)=>aligned===true&&recordedMatches!=='UNKNOWN'?recordedMatches==='NET':null;
 const discountIncluded=discountsAligned===true?(inclusionFor(discountField,discountsAligned)??inclusionFromEstablishedBasis(discountsAligned)):null;
 const refundIncluded=refundsAligned===true?(inclusionFor(refundField,refundsAligned)??inclusionFromEstablishedBasis(refundsAligned)):null;
 const returnAmountIncluded=returnAmountField?(returnAmountMatchesRefund?refundIncluded:!refundField&&returnAmountAdjustmentAligned===true?(inclusionFor(returnAmountField,returnAmountAligned)??inclusionFromEstablishedBasis(returnAmountAligned)):null):null;
 const linkedTax=linkedAdjustmentMeasure(taxField),linkedShipping=linkedAdjustmentMeasure(shippingField);
 const linkedTaxNonzero=Boolean(linkedTax&&[...linkedTax.values()].some(value=>value!==0));
 const linkedShippingNonzero=Boolean(linkedShipping&&[...linkedShipping.values()].some(value=>value!==0));
 const linkedNetForTax=linkedNet;
 const revenueBaseComplete=Boolean(recordedField&&activeRows.length&&(
  activeRows.every(row=>rowAmount(row,recordedField)!==null&&netAmount(row)!==null)||
  linkedRecorded&&linkedNetForTax
 ));
 const taxComplete=Boolean(taxField&&taxAligned===true&&(activeRows.every(row=>rowAmount(row,taxField)!==null)||linkedTax));
 const shippingComplete=Boolean(shippingField&&shippingAligned===true&&(activeRows.every(row=>rowAmount(row,shippingField)!==null)||linkedShipping));
 const taxHasAmount=Boolean(taxField&&(activeRows.some(row=>rowAmount(row,taxField)!==null&&rowAmount(row,taxField)!==0)||linkedTaxNonzero));
 const shippingHasAmount=Boolean(shippingField&&(activeRows.some(row=>rowAmount(row,shippingField)!==null&&rowAmount(row,shippingField)!==0)||linkedShippingNonzero));
 const linkedTaxReconciliation=(includeTax:boolean,includeShipping:boolean)=>{
  if(!linkedRecorded||!linkedNetForTax||(includeTax&&!linkedTax)||(includeShipping&&!linkedShipping))return false;
  const keys=[...linkedNetForTax.keys()].filter(key=>linkedRecorded.has(key));
  if(!keys.length)return false;
  const actual=new Map<string,number>(),expected=new Map<string,number>();
  for(const key of keys){
   actual.set(key,linkedRecorded.get(key)!);
   expected.set(key,linkedNetForTax.get(key)!+(includeTax?(linkedTax?.get(key)??0):0)+(includeShipping?(linkedShipping?.get(key)??0):0));
  }
  return financeDocumentMapsMatch(actual,expected,close);
 };
 const reconcilesRecorded=(includeTax:boolean,includeShipping:boolean)=>
  revenueBaseComplete&&(!includeTax||taxComplete)&&(!includeShipping||shippingComplete)&&(
   activeRows.every(row=>{const net=netAmount(row),recorded=rowAmount(row,recordedField!),tax=includeTax&&taxField?rowAmount(row,taxField):0,shipping=includeShipping&&shippingField?rowAmount(row,shippingField):0;return net!==null&&recorded!==null&&tax!==null&&shipping!==null&&close(recorded,net+tax+shipping);})||
   linkedTaxReconciliation(includeTax,includeShipping)
  );
 const matchesNetOnly=Boolean(reconcilesRecorded(false,false));
 const matchesWithTax=Boolean(taxComplete&&reconcilesRecorded(true,false));
 const matchesWithShipping=Boolean(shippingComplete&&reconcilesRecorded(false,true));
 const matchesWithBoth=Boolean(taxComplete&&shippingComplete&&reconcilesRecorded(true,true));
 const taxShippingMatches=[...(matchesNetOnly?[{tax:false,shipping:false}]:[]),...(matchesWithTax?[{tax:true,shipping:false}]:[]),...(matchesWithShipping?[{tax:false,shipping:true}]:[]),...(matchesWithBoth?[{tax:true,shipping:true}]:[])];
 const taxStates=new Set(taxShippingMatches.map(item=>item.tax)),shippingStates=new Set(taxShippingMatches.map(item=>item.shipping));
 const taxIncluded:boolean|null=taxHasAmount&&taxComplete&&taxStates.size===1?[...taxStates][0]:null;
 const shippingIncluded:boolean|null=shippingHasAmount&&shippingComplete&&shippingStates.size===1?[...shippingStates][0]:null;
 const taxShippingIncluded:boolean|null=taxIncluded===true||shippingIncluded===true?true:taxIncluded===false&&shippingIncluded===false?false:null;
 const linkedReconciliationEvidence=linkedDocumentField&&linkedRowIdentityFields.length?'Separate adjustment entries were reconciled by '+linkedDocumentField+' using verified unique row identity fields '+linkedRowIdentityFields.join(', ')+'.':linkedDocumentField?'Document-level revenue values were checked, but separate adjustment entries were not summed because a unique row identity was not established.':'Separate-record reconciliation was not attempted because a single complete document key was not established.';
 const revenueBasisEvidence=[recordedMatches!=='UNKNOWN'?'Recorded revenue matches the directly identified '+recordedMatches.toLowerCase()+' revenue basis using '+(linkedMatchesGross||linkedMatchesNet?'verified document-level reconciliation on documents with linked adjustment evidence.':'complete row-level reconciliation.'):'Recorded revenue gross/net basis is not established by complete row-level or verified document-level reconciliation.',!discountField?'No separate discount field was supplied; no discount adjustment was applied.':discountIncluded===true?'Recorded revenue includes the separately recorded discount.':discountIncluded===false?'Recorded revenue excludes the separately recorded discount.':'Discount inclusion could not be established from the available records.',!refundField?'No separate refund field was supplied; no refund adjustment was applied.':refundIncluded===true?'Recorded revenue includes the separately recorded refund.':refundIncluded===false?'Recorded revenue excludes the separately recorded refund.':'Refund inclusion could not be established from the available records.',!returnAmountField&&!returnQuantityField?'No separate return amount or returned quantity was supplied.':returnAmountMatchesRefund?'Return amount matches the refund amount and is treated as the same adjustment, not subtracted twice.':returnAmountField&&linkedOriginalReturnAmounts?'Return amounts were linked to original '+returnParentReference!.documentRole.toLowerCase()+' identifiers using unique return-record identities.':returnAmountField&&returnAmountAdjustmentAligned!==true?'Return amount cannot be safely reconciled to its original document or prepared row grain; it remains a separate measure.':returnQuantityField&&linkedOriginalReturnQuantities?'Returned quantities were linked to original '+returnParentReference!.documentRole.toLowerCase()+' identifiers using unique return-record identities.':returnAmountField&&returnAmountIncluded===true?'Recorded revenue includes the separately recorded return amount.':returnAmountField&&returnAmountIncluded===false?'Recorded revenue excludes the separately recorded return amount.':returnAmountField?'Return amount inclusion could not be established from the available records.':'Returned quantities remain a separate count measure and are not converted into money.',!taxField?'No separate tax field was supplied; no tax adjustment was applied.':taxIncluded===true?'Recorded revenue includes separately recorded tax.':taxIncluded===false?'Recorded revenue excludes separately recorded tax.':'Tax inclusion could not be established from the available records.',!shippingField?'No separate shipping field was supplied; no shipping adjustment was applied.':shippingIncluded===true?'Recorded revenue includes separately recorded shipping.':shippingIncluded===false?'Recorded revenue excludes separately recorded shipping.':'Shipping inclusion could not be established from the available records.'].join(' ');
 const revenueBasis:FinanceInterpretation['revenueBasis']={recordedField,recordedMatches,discountIncluded,refundIncluded,returnAmountIncluded,returnAmountAdjustmentAligned,discountsAligned,refundsAligned,refundRelationshipEvidence,returnsAligned,returnAmountAligned,returnQuantityAligned,taxAligned,shippingAligned,taxIncluded,shippingIncluded,taxShippingIncluded,evidence:revenueBasisEvidence+' '+linkedReconciliationEvidence};
 const warnings:string[]=[];
 if(rowGrain.level==='UNKNOWN')warnings.push('Row grain could not be established from a complete unique key.');
 if(cancellation.excludedRows)warnings.push(cancellation.excludedRows+' cancelled/voided/deleted rows are excluded from Finance totals.');
 if(revenueBasis.recordedMatches==='UNKNOWN')warnings.push(revenueBasis.evidence);
 if(repeated.length)warnings.push('Repeated document-level monetary values were detected. Explicit document totals are deduplicated when every value agrees within a complete document key; ambiguous patterns remain withheld.');
 if(currency.mode==='MULTI')warnings.push('Multiple currencies are present. Financial totals must remain separated by currency.');
 if(!currency.field&&currency.mode==='UNSPECIFIED')warnings.push('No source currency field or explicit currency code was established; monetary totals remain unlabelled.');
 const notes:string[]=[];
 if(rowGrain.level!=='UNKNOWN')notes.push(rowGrain.evidence);
 if(currency.values.length)notes.push(currency.evidence);
 if(!find('REFUND').length)notes.push('No separate refund field was present; no refund adjustment was applied.');
 else if(refundsAligned!==true)notes.push(refundRelationshipEvidence);
 if(!find('DISCOUNT').length)notes.push('No separate discount field was present; no discount adjustment was applied.');
 else if(discountsAligned!==true)notes.push('Discount values are present but incomplete or repeated across the prepared-row population; they remain a separate discount measure and are not used to adjust revenue.');
 if(!find('TAX').length)notes.push('No separate tax field was present; no tax adjustment was applied.');
 if(returnAmountField&&returnAmountAdjustmentAligned!==true)notes.push('Return amounts were retained as a separate measure and were not used to derive revenue because their relationship to refunds or the prepared row grain is unresolved.');
 if(!find('SHIPPING').length)notes.push('No separate shipping field was present; no shipping adjustment was applied.');
 if((find('COST').length||find('TOTAL_COST').length||find('UNIT_COST').length)&&!find('COGS').length)notes.push('Recorded cost fields were recognized, but COGS was not separately established; they remain available as cost measures without being mislabeled as COGS.');
 return {version:1,fields,autoConfirmedMappings,confirmedMappings,rowGrain,transactionRelationships,reportingPeriod,currency,repeatedDocumentTotals:{fields:monetary.map(field=>field.sourceField),documentField,repeatedFields:repeated,evidence:repeatedEvidence},cancellation,revenueBasis,warnings,notes};
}
export function correctFinanceField(fields:FinanceFieldInterpretation[],sourceField:string,role:FinanceFieldRole|null):FinanceFieldInterpretation[]{
 if(!fields.some(field=>field.sourceField===sourceField))throw new Error('FINANCE_FIELD_NOT_FOUND');
 return fields.map(field=>field.sourceField===sourceField?{...field,role,confidence:role?1:0,confirmationSource:'USER' as const,evidence:[role?'Explicit Finance field correction.':'Explicitly left unmapped during Finance review.'],ambiguous:false,confirmed:role!==null}:field);
}
