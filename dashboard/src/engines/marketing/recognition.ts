import type {DashboardPreparedData} from '../ingestion/ingest';
import {MARKETING_AUTO_MAPPING_CONFIDENCE} from './contracts';
import type {MarketingConcept,MarketingField} from './contracts';

export const marketingName=(name:string)=>name.replace(/([a-z])([A-Z])/g,'$1 $2').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const aliases:Partial<Record<MarketingConcept,string[]>> = {
 // Spend and media investment: distinguish actual spend from budgets, targets and unit rates.
 MARKETING_SPEND:[
  'marketing spend','marketing expenditure','marketing expense','marketing expenses','spend','ad spend','ads spend','advertising spend','advertisement spend','paid advertising spend','paid media spend','media spend','media cost','ad cost','ads cost','advertising cost','advertising costs','paid media cost','paid search spend','paid social spend','paid search cost','paid social cost','campaign spend','campaign cost','campaign expenditure','media investment','advertising investment','amount spent','total spend','total ad spend','total advertising spend','actual spend','platform spend','google ads spend','meta ads spend','facebook ads spend','instagram ads spend','linkedin ads spend','tiktok ads spend','search ads spend','display ad spend','social ad spend','ppc spend','cpc spend total','marketing spend amount','marketing spend total','ad spend amount','ads spend amount','advertising spend amount','media spend amount','paid media investment','media buying cost','media buying spend','gross media spend','net media spend','actual media spend','total media investment'
 ],
 MARKETING_LEADS:[
  'marketing leads','lead','leads','lead count','lead volume','number of leads','leads generated','generated leads','new leads','total leads','marketing lead count','qualified leads','sales qualified leads','marketing qualified leads','mql','mqls','sql','sqls','inbound leads','outbound leads','prospects generated','lead generation','lead submissions','form submissions','enquiries','inquiries','contact requests','demo requests','demo signups','trial signups','newsletter signups','registrations','sign ups','signups','lead form completions','form leads','inbound enquiries','inbound inquiries','marketing contacts','new contacts','contact submissions','qualified prospects','marketing qualified prospect count'
 ],
 MARKETING_CONVERSIONS:[
  'marketing conversion','marketing conversions','conversion','conversions','conversion count','conversion volume','number of conversions','total conversions','conversions generated','attributed conversion','attributed conversions','source attributed conversions','ad conversions','ads conversions','campaign conversions','paid conversions','website conversions','online conversions','conversion events','converted leads','lead conversions','purchase conversions','purchase conversion','completed purchases','completed transactions','goal completions','key events','conversion actions','conversion count total','conversion event count','conversions total','total conversion events','attributed conversion count','primary conversions','secondary conversions','assisted conversions','conversion completions','goal conversion count'
 ],
 MARKETING_ACQUISITIONS:[
  'marketing acquisition','marketing acquisitions','acquisition','acquisitions','acquired customers','customer acquisitions','customer acquisition count','new customer acquisitions','new customers acquired','new customers','new customer count','number of new customers','customers acquired','acquired users','new users acquired','new users','new user count','first time customers','first-time customers','first purchases','new buyers','new subscribers','new accounts','new installs','app installs','install count','downloads attributed','attributed acquisitions','paid acquisitions','campaign acquisitions','first-time buyers','first time buyers','newly acquired customers','newly acquired users','new paid subscribers','new paying customers','customer adds','customer additions','new customer adds'
 ],
 ATTRIBUTED_REVENUE:[
  'attributed revenue','attribution revenue','revenue attributed','attributed sales','sales attributed','ad attributed revenue','ads attributed revenue','advertising attributed revenue','campaign attributed revenue','campaign revenue attributed','marketing attributed revenue','marketing generated revenue','marketing driven revenue','marketing-driven revenue','source attributed revenue','source-attributed revenue','channel attributed revenue','channel-attributed revenue','paid media revenue','paid search revenue','paid social revenue','ad generated revenue','ad-driven revenue','conversion revenue','revenue from conversions','revenue from campaign','revenue from campaigns','revenue by campaign','revenue by channel','tracked revenue','attribution value','conversion value','purchase conversion value','attributed purchase revenue','attributed order value','ad-attributed sales','marketing-attributed sales','paid campaign revenue','paid channel revenue','conversion value total','total conversion value','attributed transaction value'
 ],
 REVENUE:['revenue','sales revenue','net sales','gross sales','turnover','sales amount','sales value','total sales','total revenue','gross revenue','net revenue','booked revenue','recognized revenue','transaction revenue'],
 COST:['cost','cost of goods sold','cogs','marketing cost','marketing costs','expense','expenses','total cost','total costs','unit cost','cost amount'],
 QUANTITY:['quantity','qty','units','unit count','units sold','volume'],
 ORDER:['order id','order number','order reference','order key','purchase order id','transaction order id'],
 INVOICE:['invoice id','invoice number','invoice reference','invoice no'],
 LINE_ITEM:['line item id','line item number','order line id','order line number','line item key'],
 PRODUCT:['product id','product name','sku','product','item id','item name','offer','offer name','offer id','plan name','plan id'],
 CATEGORY:['category','subcategory','segment','department','brand','product category','content category'],
 CUSTOMER_SEGMENT:['customer segment','customer tier','buyer segment','customer cohort','audience segment','audience group','target audience','customer type'],
 GEOGRAPHY:['region','country','state','province','city','territory','market','dma','metro area','geographic market','location','country code'],
 STATUS:['status','campaign status','lead status','conversion status','ad status','delivery status','approval status','lifecycle status','lead stage','funnel stage'],
 CURRENCY:['currency','currency code','billing currency','account currency','spend currency','revenue currency'],
 CAMPAIGN:[
  'campaign','campaign name','campaign id','campaign code','campaign key','campaign identifier','campaign title','campaign reference','campaign number','ad campaign','ad campaign name','ad campaign id','advertising campaign','marketing campaign','campaign group','campaign type','campaign objective','campaign label','utm campaign','utm campaign name','utm campaign id','campaign tag','campaign uuid','campaign external id','campaign platform id','campaign objective name','campaign budget name','google campaign','google ads campaign','meta campaign','facebook campaign','instagram campaign','linkedin campaign','tiktok campaign','pinterest campaign','snapchat campaign'
 ],
 CHANNEL:[
  'marketing channel','marketing channels','channel','channel name','channel group','channel grouping','traffic source','source of traffic','acquisition channel','customer acquisition channel','marketing source','lead source','conversion source','utm source','utm medium','source medium','traffic medium','medium','paid channel','paid media channel','advertising channel','ad channel','social channel','referral source','referrer','publisher','ad network','media platform','advertising platform','marketing platform','placement','ad placement','distribution channel','utm source name','utm medium name','paid search channel','paid social channel','organic search','organic social','email marketing','affiliate channel','influencer channel','display channel','video channel','mobile push channel','sms channel','direct traffic','organic traffic','referral traffic','cross-network','cross network'
 ],
 TIME:[
  'date','report date','reporting date','date reported','period date','campaign date','event date','conversion date','click date','impression date','lead date','lead created date','lead creation date','acquisition date','customer acquisition date','install date','registration date','signup date','sign up date','purchase date','attribution date','activity date','activity timestamp','event timestamp','timestamp','day','week','month','quarter','year','date time','datetime','created at','conversion time','click timestamp','impression timestamp','event date time','event datetime','conversion datetime','lead timestamp','lead created timestamp','first touch date','last touch date','first touch timestamp','last touch timestamp','attribution timestamp','session start time','session end time','date of acquisition','date of conversion'
 ],
 CUSTOMER:['customer id','client id','buyer id','new customer id','user id','user identifier','subscriber id','account id','contact id','lead customer id','customer number','visitor id','anonymous id','device id','person id','member id'],
 IDENTIFIER:['record id','event id','conversion id','click id','lead id','reference id','tracking id','touchpoint id','session id','visit id','visitor id','event key','record key','tracking code','anonymous identifier'],
 IMPRESSIONS:['impression','impressions','ad impression','ad impressions','impression count','impressions served','served impressions','viewable impressions','total impressions','paid impressions','campaign impressions','display impressions','ad views','ad view count','served ad views','video impressions','unique impressions','impression total','impressions total','total ad impressions','impressions count','reach impressions'],
 CLICKS:['click','clicks','ad click','ad clicks','click count','link clicks','outbound clicks','paid clicks','total clicks','campaign clicks','unique clicks','landing page clicks','website clicks','click-throughs','click throughs','click total','clicks total','total ad clicks','unique link clicks','landing page click count','outbound click count','destination clicks'],
 CLICKS_RATE:['click through rate','click-through rate','click rate','ctr','unique click rate'],
 RATE:['conversion rate','lead conversion rate','click conversion rate','visitor conversion rate','landing page conversion rate','cvr','roas','roi','cac','customer acquisition cost','cost per lead','cpl','cost per click','cpc','cost per thousand impressions','cpm','cost per acquisition','cpa','cost per conversion','cost per install','cost per signup','rate','ctr','engagement rate','bounce rate','click through rate','open rate','email open rate','email click rate','unsubscribe rate','return on ad spend','return on investment']
};
const nonAdditive=/\b(rate|ratio|percent|percentage|average|avg|mean|median|margin|roas|roi|cac|cpa|cpc|cpm|cpl|per click|per lead|per acquisition|running|cumulative|rolling|ytd|mtd|qtd)\b/;
const measureConcepts=new Set<MarketingConcept>(['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','REVENUE','COST','QUANTITY']);
const hasPhrase=(key:string,phrase:string)=>(' '+key+' ').includes(' '+phrase+' ');
const present=(value:unknown)=>value!==null&&value!==undefined&&String(value).trim()!=='';
const numericValue=(values:unknown[])=>values.length>0&&values.every(v=>v!==null&&v!==undefined&&typeof v==='number'&&Number.isFinite(v));
const dateValue=(values:unknown[])=>values.length>0&&values.every(v=>v!==null&&v!==undefined&&(typeof v==='string'||v instanceof Date)&&!Number.isNaN(Date.parse(String(v)))&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(String(v)));
const containsAny=(key:string,words:string[])=>key.split(' ').some(token=>words.includes(token));

export function marketingRoleCandidates(data:DashboardPreparedData,field:string):{concept:MarketingConcept;score:number;evidence:string}[]{
 const key=marketingName(field),tokens=key.split(' '),values=data.rows.map(r=>r[field]),presentValues=values.filter(present);
 const numeric=numericValue(values),date=dateValue(values),complete=values.length>0&&presentValues.length===values.length;
 const nonNegative=numeric&&presentValues.every(v=>Number(v)>=0),integer=numeric&&presentValues.every(v=>Number.isInteger(Number(v)));
 const candidates:{concept:MarketingConcept;score:number;evidence:string}[]=[];
 const add=(concept:MarketingConcept,score:number,evidence:string)=>{const prior=candidates.find(c=>c.concept===concept);if(!prior||score>prior.score){if(prior)candidates.splice(candidates.indexOf(prior),1);candidates.push({concept,score,evidence});}};
 for(const [concept,phrases] of Object.entries(aliases) as [MarketingConcept,string[]][]){
  for(const phrase of phrases){
   const phraseTokens=phrase.split(' '),exact=key===phrase,contained=hasPhrase(key,phrase),compositional=phraseTokens.length>1&&phraseTokens.every(token=>tokens.includes(token));
   if(!exact&&!contained&&!compositional)continue;
   if(measureConcepts.has(concept)&&!numeric)continue;
   if(measureConcepts.has(concept)&&nonAdditive.test(key))continue;
   if(concept==='TIME'&&!date)continue;
   if(['CAMPAIGN','CHANNEL','CUSTOMER','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','CURRENCY','CATEGORY','PRODUCT','ORDER','INVOICE','LINE_ITEM','IDENTIFIER'].includes(concept)&&!presentValues.length)continue;
   if(concept==='MARKETING_SPEND'&&containsAny(key,['lead','conversion','acquisition','revenue','impression','click','rate','ratio']))continue;
   if(concept==='MARKETING_LEADS'&&containsAny(key,['spend','cost','conversion','acquisition','revenue','impression','click']))continue;
   if(concept==='MARKETING_CONVERSIONS'&&containsAny(key,['spend','cost','lead','acquisition','revenue','impression','click','rate']))continue;
   if(concept==='MARKETING_ACQUISITIONS'&&containsAny(key,['spend','cost','lead','conversion','revenue','impression','click']))continue;
   if(concept==='ATTRIBUTED_REVENUE'&&containsAny(key,['cost','spend','budget','target','forecast']))continue;
   const score=exact?100:90;
   let evidence=exact?'Exact field-name match; observed values were checked.':'Semantic phrase match; observed values were checked.';
   if(!complete)evidence+=' Some values are missing; completeness requires review.';
   if(measureConcepts.has(concept)){
    if(nonNegative)evidence+=' Values are non-negative, consistent with this measure.';
    else evidence+=' Negative values are present; confirm whether they represent adjustments or reversals.';
    if(['MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','IMPRESSIONS','CLICKS'].includes(concept)&&integer)evidence+=' Values are whole-number counts.';
    if(['MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','IMPRESSIONS','CLICKS'].includes(concept)&&!integer)evidence+=' Fractional values are unusual for counts and require review.';
   }
   if(concept==='TIME'&&complete)evidence+=' Date values are parseable and complete.';
   add(concept,score,evidence);
  }
 }
 // Interpret common Marketing platform and attribution vocabulary compositionally,
 // including names that do not appear as a single literal alias.
 const has=(...terms:string[])=>terms.every(term=>tokens.includes(term));
 const hasAny=(...terms:string[])=>terms.some(term=>tokens.includes(term));
 const addSemantic=(concept:MarketingConcept,score:number,evidence:string)=>{
  if(measureConcepts.has(concept)&&!numeric)return;
  if(measureConcepts.has(concept)&&nonAdditive.test(key))return;
  if(concept==='TIME'&&!date)return;
  if(!presentValues.length&&['CAMPAIGN','CHANNEL','CUSTOMER','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','CURRENCY','CATEGORY','PRODUCT','ORDER','INVOICE','LINE_ITEM','IDENTIFIER'].includes(concept))return;
  add(concept,score,evidence);
 };
 const semanticEvidence='Marketing-specific semantic tokens and observed value type agree; confirm the source meaning if the header is not explicit.';
 if(has('utm','campaign')||has('ad','campaign')||has('advertising','campaign')||has('marketing','campaign'))addSemantic('CAMPAIGN',90,semanticEvidence);
 if(has('utm','source')||has('utm','medium')||has('traffic','source')||has('acquisition','channel')||has('marketing','channel')||has('ad','platform')||has('media','platform')||has('referral','source'))addSemantic('CHANNEL',90,semanticEvidence);
 if(has('ad','set')||has('adset')||has('ad','group')||has('adgroup')||has('campaign','group')||has('ad','creative')||has('creative','id')||has('creative','name')||has('placement','id')||has('placement','name'))addSemantic('CAMPAIGN',85,semanticEvidence+' The field may represent a campaign sub-entity rather than the campaign itself.');
 if((hasAny('paid','advertising','advertisement','media','marketing','ad','ads')&&hasAny('spend','cost','expenditure','investment','amount'))&& !hasAny('per','cpc','cpm','cpa','cpl','cac','budget','target','forecast'))addSemantic('MARKETING_SPEND',90,semanticEvidence);
 if((hasAny('lead','leads','mql','sql','prospect','prospects')&&hasAny('count','volume','generated','generation','submission','submissions','qualified','new','total','number'))||has('form','submission')||has('form','submissions'))addSemantic('MARKETING_LEADS',90,semanticEvidence);
 if(hasAny('conversion','conversions','convert')&&hasAny('count','volume','event','events','action','actions','attributed','completed','total','number'))addSemantic('MARKETING_CONVERSIONS',90,semanticEvidence);
 if(hasAny('acquisition','acquisitions','acquired','install','installs','signup','signups','subscriber')&&hasAny('count','volume','new','total','number','attributed','customer','customers','user','users'))addSemantic('MARKETING_ACQUISITIONS',90,semanticEvidence);
 if(hasAny('attributed','attribution','campaign','channel','source','medium','marketing','paid')&&hasAny('revenue','sales','value')&&!hasAny('cost','spend','budget','target','forecast','rate','ratio'))addSemantic('ATTRIBUTED_REVENUE',90,semanticEvidence+' Attribution is inferred from the header wording, not proven by the values alone.');
 if(hasAny('impression','impressions','click','clicks')&&hasAny('count','volume','total','unique','paid','ad','ads','campaign','link','outbound'))addSemantic(hasAny('impression','impressions')?'IMPRESSIONS':'CLICKS',90,semanticEvidence);
 if(hasAny('date','day','week','month','quarter','year','timestamp','datetime','time')&&hasAny('campaign','conversion','click','impression','lead','acquisition','install','registration','signup','purchase','event','report','activity'))addSemantic('TIME',90,semanticEvidence);
 // Keep contextual guesses below explicit semantic matches, as in Sales recognition.
 if(numeric&&!candidates.some(c=>measureConcepts.has(c.concept))){
  if(/spend|advert|media|budget|cost/.test(key)&&!nonAdditive.test(key))add('MARKETING_SPEND',65,'Spend-like wording and numeric values; semantic confirmation is required.');
  if(/lead/.test(key))add('MARKETING_LEADS',65,'Lead-like wording and numeric values; semantic confirmation is required.');
  if(/conversion|convert/.test(key))add('MARKETING_CONVERSIONS',65,'Conversion-like wording and numeric values; semantic confirmation is required.');
  if(/acquisition|acquired/.test(key))add('MARKETING_ACQUISITIONS',65,'Acquisition-like wording and numeric values; semantic confirmation is required.');
  if(/revenue|sales|value/.test(key)&&/campaign|marketing|attribut|conversion/.test(key)&&!nonAdditive.test(key))add('ATTRIBUTED_REVENUE',65,'Marketing-related revenue wording and numeric values; attribution still requires source evidence.');
 }
 return candidates.sort((a,b)=>b.score-a.score);
}

export function identifyMarketingFields(data:DashboardPreparedData,overrides:Record<string,MarketingConcept>={}):MarketingField[]{
 return data.columns.map(column=>{
  const candidates=marketingRoleCandidates(data,column.name),top=candidates[0],second=candidates[1],values=data.rows.map(r=>r[column.name]),presentValues=values.filter(present);
  const distinct=new Set(presentValues.map(v=>JSON.stringify(v))).size;
  let concept:MarketingConcept='UNKNOWN',confidence=0,evidence='No Marketing-specific field meaning could be established from the header and observed values.';
  if(top&&top.score/100>=MARKETING_AUTO_MAPPING_CONFIDENCE&&(!second||top.score>second.score)){
   concept=top.concept;confidence=top.score/100;evidence=top.evidence;
  } else if(top){
   concept=top.concept;confidence=Math.min(top.score/100,0.7);
   evidence='Candidate is below the automatic-selection threshold or is tied with another candidate; review is required. '+top.evidence;
  }
  if(Object.hasOwn(overrides,column.name)){
   concept=overrides[column.name];confidence=1;evidence='Explicit Marketing interpretation correction.';
  }
  return {name:column.name,concept,dataType:column.dataType,confidence,evidence,complete:values.length>0&&presentValues.length===values.length,distinct,unique:values.length>0&&presentValues.length===values.length&&distinct===values.length,examples:[...new Set(presentValues.map(v=>String(v)))].slice(0,3).map(v=>v.slice(0,80)),candidates:candidates.slice(0,6)};
 });
}
