import type {DashboardPreparedData} from '../ingestion/ingest';
import {MARKETING_AUTO_MAPPING_CONFIDENCE} from './contracts';
import type {MarketingConcept,MarketingField} from './contracts';

export const marketingName=(name:string)=>name.replace(/([a-z])([A-Z])/g,'$1 $2').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const aliases:Partial<Record<MarketingConcept,string[]>> = {
 // Spend and media investment: distinguish actual spend from budgets, targets and unit rates.
 MARKETING_SPEND:[
  'marketing spend','marketing expenditure','marketing expense','marketing expenses','spend','ad spend','ads spend','advertising spend','advertisement spend','paid advertising spend','paid media spend','media spend','media cost','ad cost','ads cost','advertising cost','advertising costs','paid media cost','paid search spend','paid social spend','paid search cost','paid social cost','campaign spend','campaign cost','campaign expenditure','media investment','advertising investment','amount spent','total spend','total ad spend','total advertising spend','actual spend','platform spend','google ads spend','meta ads spend','facebook ads spend','instagram ads spend','linkedin ads spend','tiktok ads spend','search ads spend','display ad spend','social ad spend','ppc spend','cpc spend total','marketing spend amount','marketing spend total','ad spend amount','ads spend amount','advertising spend amount','media spend amount','paid media investment','media buying cost','media buying spend','gross media spend','net media spend','actual media spend','total media investment','paid media costs','media buying costs','advertising spend total','paid advertising cost','paid advertising costs','ad spend total','advert spend','advertising expenditure','media expenditure','campaign media spend','campaign media cost','marketing investment amount','total paid media cost','paid campaign spend','paid channel spend','media cost total','platform advertising cost','total campaign cost','gross advertising spend','net advertising spend'
 ],
 MARKETING_LEADS:[
  'marketing leads','lead','leads','lead count','lead volume','number of leads','leads generated','generated leads','new leads','total leads','marketing lead count','qualified leads','sales qualified leads','marketing qualified leads','mql','mqls','sql','sqls','inbound leads','outbound leads','prospects generated','lead generation','lead submissions','form submissions','enquiries','inquiries','contact requests','demo requests','demo signups','trial signups','newsletter signups','registrations','sign ups','signups','lead form completions','form leads','inbound enquiries','inbound inquiries','marketing contacts','new contacts','contact submissions','qualified prospects','marketing qualified prospect count','crm leads','lead event count','lead capture count','lead captures','contact form leads','contact form submissions','qualified lead submissions','marketing generated leads','lead generation count','lead creation count','new mql','new sql','new marketing qualified leads','new sales qualified leads','prospect count','prospect volume','inbound prospect count','outbound prospect count','lead records','lead record count','new contact leads'
 ],
 MARKETING_CONVERSIONS:[
  'marketing conversion','marketing conversions','conversion','conversions','conversion count','conversion volume','number of conversions','total conversions','conversions generated','attributed conversion','attributed conversions','source attributed conversions','ad conversions','ads conversions','campaign conversions','paid conversions','website conversions','online conversions','conversion events','converted leads','lead conversions','purchase conversions','purchase conversion','completed purchases','completed transactions','goal completions','key events','conversion actions','conversion count total','conversion event count','conversions total','total conversion events','attributed conversion count','primary conversions','secondary conversions','assisted conversions','conversion completions','goal conversion count','conversion action count','conversion actions count','purchase event count','purchase conversion count','signup conversion count','registration conversion count','trial conversion count','completed goal count','goal event count','key event count','key events count','conversion completion count','conversion outcome count','conversion records','converted users count','conversion event total','total goal completions','attributed action count','conversion action total'
 ],
 MARKETING_ACQUISITIONS:[
  'marketing acquisition','marketing acquisitions','acquisition','acquisitions','acquired customers','customer acquisitions','customer acquisition count','new customer acquisitions','new customers acquired','new customers','new customer count','number of new customers','customers acquired','acquired users','new users acquired','new users','new user count','first time customers','first-time customers','first purchases','new buyers','new subscribers','new accounts','new installs','app installs','install count','downloads attributed','attributed acquisitions','paid acquisitions','campaign acquisitions','first-time buyers','first time buyers','newly acquired customers','newly acquired users','new paid subscribers','new paying customers','customer adds','customer additions','new customer adds','customer acquisition volume','newly acquired buyers','first-time purchasers','first time purchasers','new customer signups','new user signups','new subscriber count','new account signups','new installs count','app installation count','new app users','new paying users','new paid customers','customer acquisition events','acquired customer count','acquired user count','new customer activations','first-time subscribers','newly activated users'
 ],
 ATTRIBUTED_REVENUE:[
  'attributed revenue','attribution revenue','revenue attributed','attributed sales','sales attributed','ad attributed revenue','ads attributed revenue','advertising attributed revenue','campaign attributed revenue','campaign revenue attributed','marketing attributed revenue','marketing generated revenue','marketing driven revenue','marketing-driven revenue','source attributed revenue','source-attributed revenue','channel attributed revenue','channel-attributed revenue','paid media revenue','paid search revenue','paid social revenue','ad generated revenue','ad-driven revenue','conversion revenue','revenue from conversions','revenue from campaign','revenue from campaigns','revenue by campaign','revenue by channel','tracked revenue','attribution value','conversion value','purchase conversion value','attributed purchase revenue','attributed order value','ad-attributed sales','marketing-attributed sales','paid campaign revenue','paid channel revenue','conversion value total','total conversion value','attributed transaction value','revenue attributed to ads','revenue attributed to marketing','revenue attributed to source','revenue attributed to channel','sales attributed to ads','sales attributed to marketing','sales by traffic source','sales by acquisition channel','marketing sourced revenue','marketing-sourced revenue','source sourced revenue','paid traffic revenue','paid social attributed revenue','paid search attributed revenue','campaign conversion value','channel conversion value','source conversion value','attributed purchase value','attributed sales value','ad conversion value','advertising conversion value','revenue credit','attribution revenue amount'
 ],
 REVENUE:['revenue','sales revenue','net sales','turnover','sales amount','sales value','total sales','total revenue','net revenue','booked revenue','recognized revenue','transaction revenue'],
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
  'campaign','campaign name','campaign id','campaign code','campaign key','campaign identifier','campaign title','campaign reference','campaign number','ad campaign','ad campaign name','ad campaign id','advertising campaign','marketing campaign','campaign group','campaign type','campaign objective','campaign label','utm campaign','utm campaign name','utm campaign id','campaign tag','campaign uuid','campaign external id','campaign platform id','campaign objective name','campaign budget name','google campaign','google ads campaign','meta campaign','facebook campaign','instagram campaign','linkedin campaign','tiktok campaign','pinterest campaign','snapchat campaign','campaign id number','campaign identifier value','campaign external identifier','external campaign key','campaign platform identifier','campaign reference id','campaign tracking id','campaign source id','campaign display name','campaign label name','campaign objective type','campaign delivery type','ad group id','ad group name','ad set id','ad set name','creative id','creative name','advertisement id','advertisement name','placement id','placement name'
 ],
 CHANNEL:[
  'marketing channel','marketing channels','channel','channel name','channel group','channel grouping','traffic source','source of traffic','acquisition channel','customer acquisition channel','marketing source','lead source','conversion source','utm source','utm medium','source medium','traffic medium','medium','paid channel','paid media channel','advertising channel','ad channel','social channel','referral source','referrer','publisher','ad network','media platform','advertising platform','marketing platform','placement','ad placement','distribution channel','utm source name','utm medium name','paid search channel','paid social channel','organic search','organic social','email marketing','affiliate channel','influencer channel','display channel','video channel','mobile push channel','sms channel','direct traffic','organic traffic','referral traffic','cross-network','cross network','utm campaign source','utm campaign medium','utm content','utm term','utm id','campaign channel','campaign source','campaign medium','traffic channel','traffic medium name','traffic source name','first touch channel','last touch channel','first touch source','last touch source','acquisition source','original source','lead acquisition source','conversion acquisition source','paid traffic source','organic traffic source','referral channel','social network','ad publisher','publisher platform','marketing touchpoint','touchpoint channel'
 ],
 TIME:[
  'date','report date','reporting date','date reported','period date','campaign date','event date','conversion date','click date','impression date','lead date','lead created date','lead creation date','acquisition date','customer acquisition date','install date','registration date','signup date','sign up date','purchase date','attribution date','activity date','activity timestamp','event timestamp','timestamp','day','week','month','quarter','year','date time','datetime','created at','conversion time','click timestamp','impression timestamp','event date time','event datetime','conversion datetime','lead timestamp','lead created timestamp','first touch date','last touch date','first touch timestamp','last touch timestamp','attribution timestamp','session start time','session end time','date of acquisition','date of conversion','campaign start date','campaign end date','campaign launch date','campaign reporting date','ad delivery date','ad event date','lead submission date','lead capture date','lead qualification date','conversion completion date','purchase completion date','signup timestamp','registration timestamp','acquisition timestamp','customer created date','customer created timestamp','first conversion date','last conversion date','first touch date time','last touch date time','session date','session start timestamp','session end timestamp','event occurred at','occurred at','recorded at','reporting period start','reporting period end'
 ],
 CUSTOMER:['customer id','client id','buyer id','new customer id','user id','user identifier','subscriber id','account id','contact id','lead customer id','customer number','visitor id','anonymous id','device id','person id','member id','crm contact id','crm lead id','prospect id','lead reference','lead identifier','marketing contact id','subscriber identifier','user key','customer key','contact key','account key','person identifier','external customer id','external user id','platform user id','ga client id','ga session id','anonymous user id','device identifier'],
 IDENTIFIER:['record id','event id','conversion id','click id','lead id','reference id','tracking id','touchpoint id','session id','visit id','visitor id','event key','record key','tracking code','anonymous identifier','marketing event id','event identifier','conversion identifier','click identifier','impression identifier','touchpoint identifier','session identifier','visitor identifier','lead identifier','external event id','platform event id','tracking identifier','campaign tracking identifier','utm identifier','record identifier','source record id'],
 IMPRESSIONS:['impression','impressions','ad impression','ad impressions','impression count','impressions served','served impressions','viewable impressions','total impressions','paid impressions','campaign impressions','display impressions','ad views','ad view count','served ad views','video impressions','unique impressions','impression total','impressions total','total ad impressions','impressions count','reach impressions','ad impression total','impression events','impression event count','impressions delivered','total served impressions','unique ad impressions','video ad views','paid impressions count','campaign impression count','display impression count','viewable ad impressions','impressions delivered total'],
 CLICKS:['click','clicks','ad click','ad clicks','click count','link clicks','outbound clicks','paid clicks','total clicks','campaign clicks','unique clicks','landing page clicks','website clicks','click-throughs','click throughs','click total','clicks total','total ad clicks','unique link clicks','landing page click count','outbound click count','destination clicks','click event count','click events','ad click total','paid click count','link click count','unique outbound clicks','unique landing page clicks','destination click count','website outbound clicks','clicks to website','clicks to landing page','click through count','total link clicks','campaign click count'],
 CLICKS_RATE:['click through rate','click-through rate','click rate','ctr','unique click rate'],
 PRE_DISCOUNT_SALES:['gross sales','gross revenue','sales before adjustments','sales before discounts','pre discount sales','pre-discount sales','sales before returns','gross merchandise sales','gross sold amount'],
 REFUND_ELIGIBLE_SALES:['refund eligible sales','sales eligible for refunds','refundable sales','sales eligible for return'],
 GROSS_SOLD_QUANTITY:['gross sold quantity','quantity before returns','gross units sold','units sold before returns','gross quantity sold'],
 REFUND:['refund','refund amount','refund total','total refunds','refunded amount','amount refunded','refund value','refunds issued','sales refunds'],
 RETURN_QUANTITY:['return quantity','returned quantity','quantity returned','units returned','returned units','return units','sales returns quantity'],
 DISCOUNT:['discount','discount amount','discount total','total discounts','sales discount','discounts applied'],
 SUBCATEGORY:['subcategory','sub-category','product subcategory','product sub-category','item subcategory'],
 SALES_REPRESENTATIVE:['sales representative','sales rep','salesperson','sales person','account executive','account manager','deal owner','opportunity owner','sales agent','representative name','rep name'],
 SALES_OPPORTUNITY_ID:['sales opportunity id','opportunity id','deal id','sales deal id','opportunity identifier','deal identifier','opportunity number'],
 SALES_OPPORTUNITY_OPENED:['opportunity opened date','sales opportunity opened date','deal opened date','opportunity created date','deal created date','pipeline entry date'],
 SALES_OPPORTUNITY_CLOSED:['opportunity closed date','sales opportunity closed date','deal closed date','opportunity close date','deal close date','closed won date'],
 SALES_OPPORTUNITY_STAGE:['opportunity stage','sales opportunity stage','deal stage','pipeline stage','opportunity outcome','deal outcome'],
 SALES_OPPORTUNITY_QUALIFIED:['qualified opportunity','opportunity qualified','sales qualified opportunity','qualified deal','qualification status'],
 SALES_OPEN_PIPELINE_VALUE:['open pipeline value','sales pipeline value','open opportunity value','open deal value','pipeline amount','pipeline value','unweighted pipeline value'],
 RATE:['conversion rate','lead conversion rate','click conversion rate','visitor conversion rate','landing page conversion rate','cvr','roas','roi','cac','customer acquisition cost','cost per lead','cpl','cost per click','cpc','cost per thousand impressions','cpm','cost per acquisition','cpa','cost per conversion','cost per install','cost per signup','rate','ctr','engagement rate','bounce rate','click through rate','open rate','email open rate','email click rate','unsubscribe rate','return on ad spend','return on investment']
};
const nonAdditive=/\b(rate|ratio|percent|percentage|average|avg|mean|median|margin|roas|roi|cac|cpa|cpc|cpm|cpl|per click|per lead|per acquisition|running|cumulative|rolling|ytd|mtd|qtd)\b/;
const measureConcepts=new Set<MarketingConcept>(['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','REVENUE','COST','QUANTITY','IMPRESSIONS','CLICKS','PRE_DISCOUNT_SALES','REFUND_ELIGIBLE_SALES','GROSS_SOLD_QUANTITY','REFUND','RETURN_QUANTITY','DISCOUNT','SALES_OPEN_PIPELINE_VALUE']);
const hasPhrase=(key:string,phrase:string)=>(' '+key+' ').includes(' '+phrase+' ');
const present=(value:unknown)=>value!==null&&value!==undefined&&String(value).trim()!=='';

const containsAny=(key:string,words:string[])=>key.split(' ').some(token=>words.includes(token));

export function marketingRoleCandidates(data:DashboardPreparedData,field:string):{concept:MarketingConcept;score:number;evidence:string}[]{
 const key=marketingName(field),tokens=key.split(' '),values=data.rows.map(r=>r[field]),presentValues=values.filter(present);
 const column=data.columns.find(item=>item.name===field),complete=values.length>0&&presentValues.length===values.length;
 const numericValues=presentValues.filter((value):value is number=>typeof value==='number'&&Number.isFinite(value));
 const dateValues=presentValues.filter(value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)&&Number.isFinite(Date.parse(value)));
 const numericCoverage=presentValues.length?numericValues.length/presentValues.length:0;
 const dateCoverage=presentValues.length?dateValues.length/presentValues.length:0;
 const numeric=numericCoverage>=0.9;
 const nonNegativeRatio=numericValues.length?numericValues.filter(value=>value>=0).length/numericValues.length:0;
 const integerRatio=numericValues.length?numericValues.filter(value=>Number.isInteger(value)).length/numericValues.length:0;
 const distinct=new Set(presentValues.map(value=>JSON.stringify(value))).size;
 const distinctRate=presentValues.length?distinct/presentValues.length:0;
 const decimalRatio=numericValues.length?numericValues.filter(value=>!Number.isInteger(value)).length/numericValues.length:0;
 const zeroRatio=numericValues.length?numericValues.filter(value=>value===0).length/numericValues.length:0;
 const negativeRatio=numericValues.length?numericValues.filter(value=>value<0).length/numericValues.length:0;
 const rawValues=data.rawRows.map(row=>row[field]);
 const currencyMarkerRatio=rawValues.length?rawValues.filter(value=>typeof value==='string'&&/(?:[$£€¥₩₹]|\b(?:USD|EUR|GBP|JPY|CAD|AUD)\b)/i.test(value)).length/rawValues.length:0;
 const channelValuePattern=/\b(google|meta|facebook|instagram|linkedin|tiktok|pinterest|snapchat|email|organic|paid search|paid social|search|social|affiliate|referral|direct|display|video|sms|push|influencer|cross.network|youtube|bing|newsletter)\b/i;
 const channelValueRatio=presentValues.length?presentValues.filter(value=>typeof value==='string'&&channelValuePattern.test(value.trim())).length/presentValues.length:0;
 const candidates:{concept:MarketingConcept;score:number;evidence:string}[]=[];
 const countConcepts=new Set<MarketingConcept>(['MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','IMPRESSIONS','CLICKS','GROSS_SOLD_QUANTITY','RETURN_QUANTITY']);
 const valueEvidence=(concept:MarketingConcept,baseScore:number,baseEvidence:string)=>{
  let score=baseScore;
  const notes:string[]=[];
  const isMeasure=measureConcepts.has(concept)||concept==='IMPRESSIONS'||concept==='CLICKS';
  if(isMeasure){
   if(numericCoverage>=0.95&&column?.dataType==='NUMBER')notes.push('Observed nonblank values are numeric and agree with the inferred NUMBER type.');
   else if(numericCoverage>=0.9){score-=3;notes.push('Most nonblank values are numeric, but the column type or numeric coverage is not fully aligned.');}
   else if(numericCoverage>=0.75){score-=15;notes.push('Numeric values cover only part of the nonblank column; manual review is required.');}
   else if(numericCoverage>=0.5){score-=30;notes.push('Many nonblank values are not numeric; the measure interpretation is weak.');}
   else{score-=40;notes.push('Observed values do not establish a numeric measure.');}
   if(!complete){
    const missingRate=values.length?(values.length-presentValues.length)/values.length:1;
    score-=Math.min(20,Math.ceil(missingRate*40));
    notes.push('The column is incomplete ('+Math.round((1-missingRate)*100)+'% populated).');
    if(missingRate>0.1)score=Math.min(score,89);
   }
   if(countConcepts.has(concept)&&numericValues.length&&integerRatio<0.95){
    score-=10;score=Math.min(score,89);
    notes.push('Some observed values are fractional although this concept normally represents a count.');
   }
   if(countConcepts.has(concept)&&numericValues.length&&nonNegativeRatio<0.95){
    score-=8;score=Math.min(score,89);
    notes.push('Negative values occur in a count-like field; confirm their meaning.');
   }
   if(countConcepts.has(concept)&&numericValues.length&&zeroRatio===1){
    score=Math.min(score,89);
    notes.push('Every observed count is zero; the header supports the role, but the values provide no positive-event evidence.');
   }
   if(numericValues.length>=10&&distinctRate<=0.05){
    score-=5;
    if(distinctRate===1/numericValues.length)score=Math.min(score,89);
    notes.push('The numeric values have very low variation, so the measure interpretation merits review.');
   }
   if(['MARKETING_SPEND','ATTRIBUTED_REVENUE','REVENUE','COST','PRE_DISCOUNT_SALES','REFUND_ELIGIBLE_SALES','REFUND','DISCOUNT','SALES_OPEN_PIPELINE_VALUE'].includes(concept)&&numericValues.length){
    if(decimalRatio>0&&nonNegativeRatio>=0.95)notes.push('Decimal-valued, mostly non-negative observations are compatible with a monetary measure, but cannot distinguish spend, revenue, or cost without header evidence.');
    if(currencyMarkerRatio>=0.2)notes.push('Source values include currency markers; this supports monetary interpretation but does not establish which monetary concept applies.');
    if(negativeRatio>0){
     score-=Math.min(8,Math.ceil(negativeRatio*10));
     notes.push('Negative monetary values occur; they may represent refunds, credits, adjustments, or reversals and must not be silently treated as ordinary positive amounts.');
    }
   }
   if(concept==='QUANTITY'&&numericValues.length){
    if(integerRatio>=0.95)notes.push('Observed quantities are predominantly whole numbers.');
    else if(decimalRatio>=0.05)notes.push('Fractional quantities are present; this can be valid for weights, duration, or other measured units and should be interpreted from the header.');
   }
   if(!countConcepts.has(concept)&&numericValues.length&&nonNegativeRatio<0.95&&!['MARKETING_SPEND','ATTRIBUTED_REVENUE','REVENUE','COST','PRE_DISCOUNT_SALES','REFUND_ELIGIBLE_SALES','REFUND','DISCOUNT','SALES_OPEN_PIPELINE_VALUE'].includes(concept))notes.push('Negative values occur; confirm whether they represent valid adjustments or reversals.');
  }else if(['TIME','SALES_OPPORTUNITY_OPENED','SALES_OPPORTUNITY_CLOSED'].includes(concept)){
   if(dateCoverage>=0.95&&column?.dataType==='DATE')notes.push('Observed values are parseable calendar dates and agree with the inferred DATE type.');
   else if(dateCoverage>=0.9){score-=5;notes.push('Most nonblank values are date-like, but the inferred type is not DATE.');}
   else if(dateCoverage>=0.75){score-=20;notes.push('Date-like values cover only part of the column; manual review is required.');}
   else{score-=40;notes.push('Observed values do not consistently establish a date field.');}
   if(!complete){
    const missingRate=values.length?(values.length-presentValues.length)/values.length:1;
    score-=Math.min(20,Math.ceil(missingRate*40));
    notes.push('The date column is incomplete ('+Math.round((1-missingRate)*100)+'% populated).');
    if(missingRate>0.1)score=Math.min(score,89);
   }
   const eventWords=['campaign','conversion','click','impression','lead','acquisition','install','registration','signup','purchase','event','activity','session','report','created','touch'];
   if(!tokens.some(token=>eventWords.includes(token))){
    score=Math.min(score,75);
    notes.push('The header is generic date/time wording and does not identify the Marketing event or reporting period.');
   }
  }else{
   if(!presentValues.length){score=Math.min(score,40);notes.push('No observed nonblank values support this interpretation.');}
   else if(!complete){
    const missingRate=values.length?(values.length-presentValues.length)/values.length:1;
    score-=Math.min(15,Math.ceil(missingRate*30));
    notes.push('The field is incomplete ('+Math.round((1-missingRate)*100)+'% populated).');
   }
   if(concept==='CHANNEL'){
    if(channelValueRatio>=0.25){score=Math.min(100,score+5);notes.push('Observed values include recognizable marketing channels or platforms.');}
    else if(presentValues.length&&presentValues.every(value=>typeof value==='number')){score-=15;notes.push('Values are numeric codes rather than recognizable channel labels; review the code definitions.');}
    else if(presentValues.length&&distinctRate<=0.02){score=Math.min(score,84);notes.push('The channel candidate has very few distinct observed values relative to row count; confirm that the column is a channel dimension rather than a flag or status.');}
   }
   if(concept==='IDENTIFIER'){
    if(distinctRate>=0.95&&complete){score=Math.min(100,score+5);notes.push('The complete values are nearly all distinct, consistent with an identifier-like field.');}
    else if(distinctRate<=0.1){score=Math.min(score,84);notes.push('The header suggests an identifier, but low observed cardinality weakens that interpretation.');}
   }
   if(['CAMPAIGN','CUSTOMER','PRODUCT','ORDER','INVOICE','LINE_ITEM'].includes(concept)){
    if(!complete){score=Math.min(score,89);notes.push('Missing values weaken the field’s suitability as a complete business dimension or key.');}
    if(distinctRate===1&&presentValues.length>1)notes.push('Every observed value is distinct; this may be an entity identifier rather than a reusable descriptive category.');
   }
  }
  if(concept==='ATTRIBUTED_REVENUE'){
   const explicitAttribution=/\b(attribut(?:ed|ion)|conversion value|paid (?:media|search|social|campaign|channel) revenue|ad generated revenue|ad driven revenue|marketing generated revenue|marketing driven revenue|revenue from conversions?)\b/.test(key);
   if(!explicitAttribution){score=Math.min(score,84);notes.push('Numeric values cannot prove marketing attribution; the header does not explicitly establish an attribution basis.');}
   else notes.push('The header suggests attribution, but observed values alone cannot prove the source attribution method.');
  }
  const valueSummary=presentValues.length?'Observed '+presentValues.length+'/'+values.length+' nonblank rows; '+distinct+' distinct value(s) ('+Math.round(distinctRate*100)+'% of nonblank rows).':'No nonblank values were observed.';
  return {score:Math.max(0,Math.min(100,score)),evidence:[baseEvidence,valueSummary,...notes].join(' ')};
 };
 const add=(concept:MarketingConcept,score:number,evidence:string)=>{
  const assessed=valueEvidence(concept,score,evidence),prior=candidates.find(c=>c.concept===concept);
  if(!prior||assessed.score>prior.score){if(prior)candidates.splice(candidates.indexOf(prior),1);candidates.push({concept,score:assessed.score,evidence:assessed.evidence});}
 };
 for(const [concept,phrases] of Object.entries(aliases) as [MarketingConcept,string[]][]){
  for(const phrase of phrases){
   const phraseTokens=phrase.split(' '),exact=key===phrase,contained=hasPhrase(key,phrase),compositional=phraseTokens.length>1&&phraseTokens.every(token=>tokens.includes(token));
   if(!exact&&!contained&&!compositional)continue;
   if(measureConcepts.has(concept)&&nonAdditive.test(key))continue;
   if(['CAMPAIGN','CHANNEL','CUSTOMER','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','CURRENCY','CATEGORY','PRODUCT','ORDER','INVOICE','LINE_ITEM','IDENTIFIER'].includes(concept)&&!presentValues.length)continue;
   if(concept==='MARKETING_SPEND'&&containsAny(key,['lead','conversion','acquisition','revenue','impression','click','rate','ratio']))continue;
   if(concept==='MARKETING_LEADS'&&containsAny(key,['spend','cost','conversion','acquisition','revenue','impression','click']))continue;
   if(concept==='MARKETING_CONVERSIONS'&&containsAny(key,['spend','cost','lead','acquisition','revenue','impression','click','rate']))continue;
   if(concept==='MARKETING_ACQUISITIONS'&&containsAny(key,['spend','cost','lead','conversion','revenue','impression','click']))continue;
   if(concept==='ATTRIBUTED_REVENUE'&&containsAny(key,['cost','spend','budget','target','forecast']))continue;
   add(concept,key===phrase?100:90,key===phrase?'Exact field-name match.':'Marketing alias or semantic phrase match.');
  }
 }
 const has=(...terms:string[])=>terms.every(term=>tokens.includes(term));
 const hasAny=(...terms:string[])=>terms.some(term=>tokens.includes(term));
 const semanticEvidence='Marketing-specific semantic tokens were evaluated together with observed value properties; header wording alone is not proof of business meaning.';
 const addSemantic=(concept:MarketingConcept,score:number,evidence:string)=>{
  if(!presentValues.length&&['CAMPAIGN','CHANNEL','CUSTOMER','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','CURRENCY','CATEGORY','PRODUCT','ORDER','INVOICE','LINE_ITEM','IDENTIFIER'].includes(concept))return;
  if(measureConcepts.has(concept)&&nonAdditive.test(key))return;
  add(concept,score,evidence);
 };
 if(has('utm','campaign')||has('ad','campaign')||has('advertising','campaign')||has('marketing','campaign'))addSemantic('CAMPAIGN',90,semanticEvidence);
 if(has('utm','source')||has('utm','medium')||has('traffic','source')||has('acquisition','channel')||has('marketing','channel')||has('ad','platform')||has('media','platform')||has('referral','source'))addSemantic('CHANNEL',90,semanticEvidence);
 if(has('ad','set')||has('adset')||has('ad','group')||has('adgroup')||has('campaign','group')||has('ad','creative')||has('creative','id')||has('creative','name')||has('placement','id')||has('placement','name'))addSemantic('CAMPAIGN',85,semanticEvidence+' The field may represent a campaign sub-entity rather than the campaign itself.');
 if((hasAny('paid','advertising','advertisement','media','marketing','ad','ads')&&hasAny('spend','cost','expenditure','investment','amount'))&&!hasAny('per','cpc','cpm','cpa','cpl','cac','budget','target','forecast'))addSemantic('MARKETING_SPEND',90,semanticEvidence);
 if((hasAny('lead','leads','mql','sql','prospect','prospects')&&hasAny('count','volume','generated','generation','submission','submissions','qualified','new','total','number'))||has('form','submission')||has('form','submissions'))addSemantic('MARKETING_LEADS',90,semanticEvidence);
 if(hasAny('conversion','conversions','convert')&&hasAny('count','volume','event','events','action','actions','attributed','completed','total','number'))addSemantic('MARKETING_CONVERSIONS',90,semanticEvidence);
 if(hasAny('acquisition','acquisitions','acquired','install','installs','signup','signups','subscriber')&&hasAny('count','volume','new','total','number','attributed','customer','customers','user','users'))addSemantic('MARKETING_ACQUISITIONS',90,semanticEvidence);
 if(hasAny('attributed','attribution','campaign','channel','source','medium','marketing','paid')&&hasAny('revenue','sales','value')&&!hasAny('cost','spend','budget','target','forecast','rate','ratio'))addSemantic('ATTRIBUTED_REVENUE',90,semanticEvidence+' Attribution is inferred from the header wording, not proven by the values alone.');
 if(hasAny('impression','impressions','click','clicks')&&hasAny('count','volume','total','unique','paid','ad','ads','campaign','link','outbound'))addSemantic(hasAny('impression','impressions')?'IMPRESSIONS':'CLICKS',90,semanticEvidence);
 if(hasAny('date','day','week','month','quarter','year','timestamp','datetime','time')&&hasAny('campaign','conversion','click','impression','lead','acquisition','install','registration','signup','purchase','event','report','activity'))addSemantic('TIME',90,semanticEvidence);
 if((hasAny('lead','leads','prospect','prospects','contact','contacts','enquiry','enquiries','inquiry','inquiries')&&hasAny('count','volume','generated','generation','submission','submissions','qualified','new','total','number','created','captured','capture','form','records'))&&!hasAny('cost','spend','rate','ratio'))addSemantic('MARKETING_LEADS',88,semanticEvidence+' Lead-related terms and lead-generation context agree; confirm whether contacts and prospects meet your lead definition.');
 if((hasAny('source','medium','traffic','utm','channel','touchpoint','publisher','referrer','referral')&&hasAny('spend','cost','revenue','sales','conversion','conversions','click','clicks','impression','impressions','lead','leads','acquisition'))&&!hasAny('budget','target','forecast','rate','ratio')) {
  if(hasAny('source','medium','traffic','utm','channel','touchpoint','publisher'))addSemantic('CHANNEL',86,semanticEvidence+' The header connects acquisition or traffic context to a marketing dimension.');
 }
 if((hasAny('campaign','adset','adgroup','creative','placement')||has('ad','set')||has('ad','group'))&&hasAny('id','identifier','key','code','name','label','objective','type','group','set','creative','placement','uuid')&&!hasAny('spend','cost','revenue','sales','rate','ratio'))addSemantic('CAMPAIGN',86,semanticEvidence+' Campaign or advertising-entity wording identifies a campaign dimension or sub-entity.');
 if((hasAny('conversion','conversions','convert')&&hasAny('count','volume','event','events','action','actions','attributed','completed','total','number','goal','goals','completion','completions'))&&!hasAny('rate','ratio','value','revenue','cost','spend'))addSemantic('MARKETING_CONVERSIONS',90,semanticEvidence+' Conversion event/count wording distinguishes counts from conversion rates and monetary values.');
 if((hasAny('new','first','firsttime','acquired','acquisition')&&hasAny('customer','customers','buyer','buyers','user','users','subscriber','subscribers','account','accounts','install','installs','signup','signups'))&&!hasAny('cost','spend','rate','ratio','revenue','value'))addSemantic('MARKETING_ACQUISITIONS',88,semanticEvidence+' New-entity or first-time wording supports an acquisition interpretation; it does not prove customer uniqueness across periods.');
 if((hasAny('revenue','sales','value','purchase')&&hasAny('attributed','attribution','campaign','channel','source','medium','marketing','paid','ad','ads','conversion'))&&!hasAny('cost','spend','budget','target','forecast','rate','ratio','margin'))addSemantic('ATTRIBUTED_REVENUE',88,semanticEvidence+' Marketing/source context supports a candidate only; attribution method must be established separately.');
 if((hasAny('impression','impressions')&&hasAny('count','volume','total','unique','paid','ad','ads','campaign','served','viewable','video','reach','event'))&&!hasAny('rate','ratio','cost','spend'))addSemantic('IMPRESSIONS',88,semanticEvidence+' Impression terminology and delivery/count context agree.');
 if((hasAny('click','clicks')&&hasAny('count','volume','total','unique','paid','ad','ads','campaign','link','outbound','landing','destination','event'))&&!hasAny('rate','ratio','cost','spend'))addSemantic('CLICKS',88,semanticEvidence+' Click terminology and interaction/count context agree.');
 if(numeric&&!candidates.some(c=>measureConcepts.has(c.concept))){
  if(/spend|advert|media|budget|cost/.test(key)&&!nonAdditive.test(key)&&!/budget|target|forecast/.test(key))add('MARKETING_SPEND',65,'Spend-like wording and observed values; semantic confirmation is required.');
  if(/lead/.test(key))add('MARKETING_LEADS',65,'Lead-like wording and observed values; semantic confirmation is required.');
  if(/conversion|convert/.test(key))add('MARKETING_CONVERSIONS',65,'Conversion-like wording and observed values; semantic confirmation is required.');
  if(/acquisition|acquired/.test(key))add('MARKETING_ACQUISITIONS',65,'Acquisition-like wording and observed values; semantic confirmation is required.');
  if(/revenue|sales|value/.test(key)&&/campaign|marketing|attribut|conversion/.test(key)&&!nonAdditive.test(key))add('ATTRIBUTED_REVENUE',65,'Marketing-related revenue wording and observed values; attribution still requires source evidence.');
 }
 return candidates.sort((a,b)=>b.score-a.score);
}

export function identifyMarketingFields(data:DashboardPreparedData,overrides:Record<string,MarketingConcept>={}):MarketingField[]{
 return data.columns.map(column=>{
  const values=data.rows.map(row=>row[column.name]),presentValues=values.filter(present);
  const candidates=marketingRoleCandidates(data,column.name),top=candidates[0],second=candidates[1];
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
