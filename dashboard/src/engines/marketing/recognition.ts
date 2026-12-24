import type {DashboardPreparedData} from '../ingestion/ingest';
import type {MarketingConcept,MarketingField} from './contracts';

export const marketingName=(name:string)=>name.replace(/([a-z])([A-Z])/g,'$1 $2').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const aliases:Partial<Record<MarketingConcept,string[]>> = {
 MARKETING_SPEND:['marketing spend','spend','ad spend','advertising spend','media spend','paid media spend','campaign spend','ad cost','advertising cost','paid search spend','spend amount','campaign cost','media investment','budget spend'],
 MARKETING_LEADS:['marketing leads','leads','lead count','number of leads','leads generated','qualified leads','mql','marketing qualified leads','sales qualified leads','sql'],
 MARKETING_CONVERSIONS:['marketing conversions','conversions','conversion count','attributed conversions','converted leads','conversion events','purchase conversions'],
 MARKETING_ACQUISITIONS:['marketing acquisitions','acquisitions','acquired customers','attributed new customers','marketing acquired customers','acquired customer count','new customers acquired','customer acquisitions','new customer count'],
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
 CLICKS_RATE:['click through rate','click rate'],
 RATE:['conversion rate','cvr','roas','roi','cac','cost per lead','cpl','cpc','cpm','rate','ctr']
};
const coreConcepts=['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','IMPRESSIONS','CLICKS'] as const;
type CoreConcept=typeof coreConcepts[number];
const nonAdditive=/\b(rate|ratio|percent|percentage|average|avg|mean|median|margin|roas|roi|cac|cpa|cpc|cpm|cpl|per click|per lead|per acquisition|running|cumulative|rolling|ytd|mtd|qtd)\b/;
const measureConcepts=new Set<MarketingConcept>([...coreConcepts,'REVENUE','COST','QUANTITY']);
const additiveConcepts=new Set<MarketingConcept>(['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','REVENUE','COST','QUANTITY','IMPRESSIONS','CLICKS']);
const hasPhrase=(key:string,phrase:string)=>(' '+key+' ').includes(' '+phrase+' ');
const present=(value:unknown)=>value!==null&&value!==undefined&&String(value).trim()!=='';
const numericValue=(values:unknown[])=>values.length>0&&values.every(v=>typeof v==='number'&&Number.isFinite(v));
const dateValue=(values:unknown[])=>values.length>0&&values.every(v=>(typeof v==='string'||v instanceof Date)&&!Number.isNaN(Date.parse(String(v)))&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(String(v)));
const containsAny=(key:string,words:string[])=>key.split(' ').some(token=>words.includes(token));

export function marketingRoleCandidates(data:DashboardPreparedData,field:string):{concept:MarketingConcept;score:number;evidence:string}[]{
 const key=marketingName(field),tokens=key.split(' '),values=data.rows.map(r=>r[field]),presentValues=values.filter(present);
 const numeric=numericValue(presentValues),date=dateValue(presentValues),complete=values.length>0&&presentValues.length===values.length;
 const nonNegative=numeric&&presentValues.every(v=>Number(v)>=0),integer=numeric&&presentValues.every(v=>Number.isInteger(Number(v)));
 const candidates:{concept:MarketingConcept;score:number;evidence:string}[]=[];
 const add=(concept:MarketingConcept,score:number,evidence:string)=>{const prior=candidates.find(c=>c.concept===concept);if(!prior||score>prior.score){if(prior)candidates.splice(candidates.indexOf(prior),1);candidates.push({concept,score,evidence});}};
 for(const [concept,phrases] of Object.entries(aliases) as [MarketingConcept,string[]][]){
  for(const phrase of phrases){
   const phraseTokens=phrase.split(' '),exact=key===phrase,contained=hasPhrase(key,phrase),compositional=phraseTokens.length>1&&phraseTokens.every(token=>tokens.includes(token));
   if(!exact&&!contained&&!compositional)continue;
   if(measureConcepts.has(concept)&&!numeric)continue;
   if(additiveConcepts.has(concept)&&nonAdditive.test(key))continue;
   if(concept==='TIME'&&!date)continue;
   if(['CAMPAIGN','CHANNEL','CUSTOMER','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','CURRENCY','CATEGORY','PRODUCT','ORDER','INVOICE','LINE_ITEM','IDENTIFIER'].includes(concept)&&!presentValues.length)continue;
   if(concept==='MARKETING_SPEND'&&containsAny(key,['lead','conversion','acquisition','revenue','impression','click','rate','ratio']))continue;
   if(concept==='MARKETING_LEADS'&&containsAny(key,['spend','cost','conversion','acquisition','revenue','impression','click']))continue;
   if(concept==='MARKETING_CONVERSIONS'&&containsAny(key,['spend','cost','lead','acquisition','revenue','impression','click','rate']))continue;
   if(concept==='MARKETING_ACQUISITIONS'&&containsAny(key,['spend','cost','lead','conversion','revenue','impression','click']))continue;
   if(concept==='ATTRIBUTED_REVENUE'&&containsAny(key,['cost','spend','budget','target','forecast']))continue;
   let score=exact?100:contained?94:phraseTokens.length>1?90:86;
   let evidence=exact?'Exact field-name match checked against observed values.':contained?'Marketing terminology matches the field name and observed values.':'Marketing terminology is present across the field-name tokens and agrees with observed values.';
   if(!complete){score-=8;evidence+=' Some values are missing; completeness reduces confidence.';}
   if(measureConcepts.has(concept)){
    if(nonNegative){score+=2;evidence+=' Values are non-negative, consistent with this measure.';}
    else evidence+=' Negative values are present; confirm whether they represent adjustments or reversals.';
    if(['MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','IMPRESSIONS','CLICKS'].includes(concept)&&integer){score+=2;evidence+=' Values are whole-number counts.';}
    if(['MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','IMPRESSIONS','CLICKS'].includes(concept)&&!integer){score-=10;evidence+=' Fractional values are unusual for counts and reduce confidence.';}
   }
   if(concept==='TIME'&&complete){score+=2;evidence+=' Date values are parseable and complete.';}
   add(concept,Math.max(0,Math.min(score,100)),evidence);
  }
 }
 // Keep contextual guesses below explicit semantic matches, as in Sales recognition.
 if(numeric&&!candidates.some(c=>measureConcepts.has(c.concept))){
  if(/spend|advert|media|budget|cost/.test(key)&&!nonAdditive.test(key))add('MARKETING_SPEND',72,'Spend-like wording and numeric values; semantic confirmation is required.');
  if(/lead/.test(key))add('MARKETING_LEADS',74,'Lead-like wording and numeric values; semantic confirmation is required.');
  if(/conversion|convert/.test(key))add('MARKETING_CONVERSIONS',74,'Conversion-like wording and numeric values; semantic confirmation is required.');
  if(/acquisition|acquired/.test(key))add('MARKETING_ACQUISITIONS',74,'Acquisition-like wording and numeric values; semantic confirmation is required.');
  if(/revenue|sales|value/.test(key)&&/campaign|marketing|attribut|conversion/.test(key)&&!nonAdditive.test(key))add('ATTRIBUTED_REVENUE',76,'Marketing-related revenue wording and numeric values; attribution still requires source evidence.');
 }
 return candidates.sort((a,b)=>b.score-a.score);
}

type Assignment={field:string;concept:CoreConcept;score:number;evidence:string};
function solveAssignments(candidates:Assignment[],forbid?:Assignment){
 const fields=[...new Set(candidates.map(c=>c.field))];
 let states=new Map<number,{score:number;edges:Assignment[]}>([[0,{score:0,edges:[]}]]);
 for(const field of fields){
  const next=new Map(states);
  for(const [mask,state] of states)for(const candidate of candidates.filter(c=>c.field===field&&!(c.field===forbid?.field&&c.concept===forbid.concept))){
   const bit=1<<coreConcepts.indexOf(candidate.concept);if(mask&bit)continue;
   const key=mask|bit,score=state.score+candidate.score;
   if(score>(next.get(key)?.score??-Infinity))next.set(key,{score,edges:[...state.edges,candidate]});
  }
  states=next;
 }
 return [...states.values()].sort((a,b)=>b.score-a.score)[0]??{score:0,edges:[]};
}

export function identifyMarketingFields(data:DashboardPreparedData,overrides:Record<string,MarketingConcept>={}):MarketingField[]{
 const raw=data.columns.map(column=>{
  const candidates=marketingRoleCandidates(data,column.name),top=candidates[0],second=candidates[1],values=data.rows.map(r=>r[column.name]),presentValues=values.filter(present);
  const distinct=new Set(presentValues.map(v=>JSON.stringify(v))).size;
  let concept:MarketingConcept='UNKNOWN',confidence=0,evidence='No Marketing-specific field meaning could be established from the header and observed values.';
  if(top&&top.score>=90&&(!second||top.score>second.score)){concept=top.concept;confidence=top.score/100;evidence=top.evidence;}
  else if(top){concept=top.concept;confidence=Math.min(top.score/100,.7);evidence='Candidate meaning is ambiguous or weaker than the automatic-selection threshold; review is required. '+top.evidence;}
  if(Object.hasOwn(overrides,column.name)){concept=overrides[column.name];confidence=1;evidence='Explicit Marketing interpretation correction.';}
  const field:MarketingField={name:column.name,concept,dataType:column.dataType,confidence,evidence,complete:values.length>0&&presentValues.length===values.length,distinct,unique:values.length>0&&presentValues.length===values.length&&distinct===values.length,examples:[...new Set(presentValues.map(v=>String(v)))].slice(0,3).map(v=>v.slice(0,80)),candidates:candidates.slice(0,6)};
  return field;
 });
 // Constrained global assignment mirrors Sales schema inference: one source column per core
 // Marketing role, with an eight-point margin over the best competing assignment.
 const assignmentCandidates:Assignment[]=[];
 for(const field of raw){
  if(Object.hasOwn(overrides,field.name))continue;
  for(const candidate of field.candidates){
   if(coreConcepts.includes(candidate.concept as CoreConcept)&&candidate.score>=90)assignmentCandidates.push({field:field.name,concept:candidate.concept as CoreConcept,score:candidate.score,evidence:candidate.evidence});
  }
 }
 const locked=raw.filter(field=>Object.hasOwn(overrides,field.name)&&coreConcepts.includes(field.concept as CoreConcept)).map(field=>({field:field.name,concept:field.concept as CoreConcept,score:100,evidence:field.evidence}));
 const allowed=assignmentCandidates.filter(candidate=>!locked.some(item=>item.field!==candidate.field&&item.concept===candidate.concept));
 const best=solveAssignments(allowed),selected:Assignment[]=[];
 for(const candidate of best.edges){
  const margin=best.score-solveAssignments(allowed,candidate).score;
  if(candidate.score>=90&&margin>=8)selected.push(candidate);
 }
 const selectedByField=new Map(selected.map(item=>[item.field,item]));
 for(const field of raw){
  if(Object.hasOwn(overrides,field.name))continue;
  const selectedCandidate=selectedByField.get(field.name);
  if(selectedCandidate){field.concept=selectedCandidate.concept;field.confidence=selectedCandidate.score/100;field.evidence=selectedCandidate.evidence+' Selected by the globally constrained assignment; competing assignments were at least eight score points weaker.';continue;}
  const core=field.candidates.find(candidate=>coreConcepts.includes(candidate.concept as CoreConcept)&&candidate.score>=90);
  if(core){
   const roleAlreadyAssigned=selected.some(item=>item.concept===core.concept);
   field.concept=roleAlreadyAssigned?'UNKNOWN':core.concept;
   field.confidence=Math.min(core.score/100,.7);
   field.evidence='Candidate meaning withheld from automatic assignment because another global assignment is too close or a stronger column supplies the role. '+core.evidence;
  }
 }
 const counts=new Map<MarketingConcept,number>();
 for(const field of raw)if(field.concept!=='UNKNOWN')counts.set(field.concept,(counts.get(field.concept)??0)+1);
 return raw.map(field=>{
  const duplicateRole=field.concept!=='UNKNOWN'&&!Object.hasOwn(overrides,field.name)&&(counts.get(field.concept)??0)>1;
  if(duplicateRole)return {...field,confidence:Math.min(field.confidence,.7),evidence:field.evidence+' Multiple columns compete for this Marketing concept; automatic mapping is withheld.'};
  return field;
 });
}
