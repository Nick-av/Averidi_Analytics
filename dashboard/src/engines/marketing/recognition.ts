import type {DashboardPreparedData} from '../ingestion/ingest';
import type {MarketingConcept,MarketingField} from './contracts';

export const marketingName=(name:string)=>name.replace(/([a-z])([A-Z])/g,'$1 $2').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const aliases:Partial<Record<MarketingConcept,string[]>> = {
 MARKETING_SPEND:['marketing spend','ad spend','advertising spend','media spend','paid media spend','campaign spend','ad cost','advertising cost','paid search spend','spend amount','campaign cost'],
 MARKETING_LEADS:['marketing leads','lead count','number of leads','leads generated','qualified leads','mql','marketing qualified leads','sales qualified leads','sql'],
 MARKETING_CONVERSIONS:['marketing conversions','attributed conversions','conversion count','conversions','converted leads','conversion events','purchase conversions'],
 MARKETING_ACQUISITIONS:['marketing acquisitions','attributed new customers','marketing acquired customers','acquired customer count','new customers acquired','customer acquisitions','new customer count'],
 ATTRIBUTED_REVENUE:['attributed revenue','ad attributed revenue','campaign attributed revenue','revenue attributed'],
 REVENUE:['revenue','net sales','gross sales','turnover','sales amount','sales value'],
 COST:['cost','cost of goods sold','cogs','marketing cost','expense'],
 QUANTITY:['quantity','qty','units','unit count'],
 ORDER:['order id','order number','order reference'],
 INVOICE:['invoice id','invoice number','invoice reference'],
 LINE_ITEM:['line item id','line item number','order line id','order line number'],
 PRODUCT:['product id','product name','sku','product','item id','item name'],
 CATEGORY:['category','subcategory','segment','department','brand'],
 CUSTOMER_SEGMENT:['customer segment','customer tier','buyer segment','customer cohort'],
 GEOGRAPHY:['region','country','state','province','city','territory','market'],
 STATUS:['status','campaign status','lead status','conversion status'],
 CURRENCY:['currency','currency code'],
 CAMPAIGN:['campaign','campaign name','campaign id','campaign code','campaign key'],
 CHANNEL:['marketing channel','traffic source','acquisition channel','utm source','utm medium','channel','source medium'],
 TIME:['date','report date','campaign date','event date','conversion date','click date','impression date','transaction date'],
 CUSTOMER:['customer id','client id','buyer id','new customer id','user id','subscriber id'],
 IDENTIFIER:['record id','event id','conversion id','click id','lead id','reference id'],
 IMPRESSIONS:['impressions','ad impressions','impression count'],
 CLICKS:['clicks','ad clicks','click count','link clicks'],
 CLICKS_RATE:['click through rate','ctr','click rate'],
 RATE:['conversion rate','click through rate','ctr','cvr','roas','roi','cac','cost per lead','cpl','cpc','cpm']
};
const nonAdditive=/\b(rate|ratio|percent|percentage|average|avg|mean|median|margin|roas|roi|cac|cpa|cpc|cpm|cpl|per click|per lead|per acquisition)\b/;
const hasPhrase=(key:string,phrase:string)=>(' '+key+' ').includes(' '+phrase+' ');
export function marketingRoleCandidates(data:DashboardPreparedData,field:string):{concept:MarketingConcept;score:number;evidence:string}[]{
 const key=marketingName(field),values=data.rows.map(r=>r[field]),numeric=values.length>0&&values.every(v=>typeof v==='number'&&Number.isFinite(v));
 const date=values.length>0&&values.every(v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(v)&&!Number.isNaN(Date.parse(v)));
 const candidates:{concept:MarketingConcept;score:number;evidence:string}[]=[];
 for(const [concept,phrases] of Object.entries(aliases) as [MarketingConcept,string[]][]){
  for(const phrase of phrases){
   if(!hasPhrase(key,phrase))continue;
   if(['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','IMPRESSIONS','CLICKS'].includes(concept)&&!numeric)continue;
   if(['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','REVENUE','COST','QUANTITY'].includes(concept)&&nonAdditive.test(key))continue;
   if(concept==='TIME'&&!date)continue;
   const exact=key===phrase;
   candidates.push({concept,score:exact?98:phrase.split(' ').length>1?92:86,evidence:exact?'Exact Marketing field name and observed data type agree.':'Marketing terminology matches the field name and observed data type.'});
   break;
  }
 }
 // Contextual candidates are intentionally weaker than explicit semantic names.
 if(numeric&&!candidates.some(c=>['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','IMPRESSIONS','CLICKS'].includes(c.concept))){
  if(/spend|advert|media|budget|cost/.test(key))candidates.push({concept:'MARKETING_SPEND',score:72,evidence:'Spend-like wording and numeric values; confirm semantic meaning before use.'});
  if(/lead/.test(key))candidates.push({concept:'MARKETING_LEADS',score:74,evidence:'Lead-like wording and numeric values; confirm semantic meaning before use.'});
  if(/conversion|convert/.test(key))candidates.push({concept:'MARKETING_CONVERSIONS',score:74,evidence:'Conversion-like wording and numeric values; confirm semantic meaning before use.'});
  if(/revenue|sales|value/.test(key)&&/campaign|marketing|attribut|conversion/.test(key))candidates.push({concept:'ATTRIBUTED_REVENUE',score:76,evidence:'Marketing-related revenue wording and numeric values; attribution still requires source evidence.'});
 }
 return candidates.sort((a,b)=>b.score-a.score).filter((c,i,a)=>a.findIndex(x=>x.concept===c.concept)===i);
}
export function identifyMarketingFields(data:DashboardPreparedData,overrides:Record<string,MarketingConcept>={}):MarketingField[]{
 const counts=new Map<MarketingConcept,number>();
 const raw=data.columns.map(column=>{
  const candidates=marketingRoleCandidates(data,column.name),top=candidates[0],second=candidates[1];
  const profileValues=data.rows.map(r=>r[column.name]),present=profileValues.filter(v=>v!==null&&v!==undefined&&String(v).trim()!=='');
  const distinct=new Set(present.map(v=>JSON.stringify(v))).size;
  const dataType=column.dataType;
  let concept:MarketingConcept='UNKNOWN',confidence=0,evidence='No Marketing-specific field meaning could be established from the header and observed values.';
  if(top&&top.score>=86&&(!second||top.score>second.score)){
   concept=top.concept;confidence=top.score/100;evidence=top.evidence;
  }else if(top){concept=top.concept;confidence=Math.min(top.score/100,.7);evidence='Candidate meaning is ambiguous; competing interpretations require review. Automatic mapping is withheld.';}
  if(overrides[column.name]){concept=overrides[column.name];confidence=1;evidence='Explicit Marketing interpretation correction.';}
  const field:MarketingField={name:column.name,concept,dataType,confidence,evidence,complete:profileValues.length>0&&present.length===profileValues.length,distinct,unique:profileValues.length>0&&present.length===profileValues.length&&distinct===profileValues.length,examples:[...new Set(present.map(v=>String(v)))].slice(0,3).map(v=>v.slice(0,80)),candidates:candidates.slice(0,4)};
  return field;
 });
 for(const f of raw)if(f.concept!=='UNKNOWN')counts.set(f.concept,(counts.get(f.concept)??0)+1);
 return raw.map(field=>{
  const duplicateRole=field.concept!=='UNKNOWN'&&(counts.get(field.concept)??0)>1;
  if(duplicateRole&&!overrides[field.name])return {...field,confidence:Math.min(field.confidence,.7),evidence:field.evidence+' Multiple columns compete for this Marketing concept; no automatic mapping is selected.'};
  return field;
 });
}
