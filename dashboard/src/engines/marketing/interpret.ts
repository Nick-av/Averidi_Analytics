import type {DashboardPreparedData,DashboardRow} from '../ingestion/ingest';
import {MARKETING_AUTO_MAPPING_CONFIDENCE,MARKETING_BASE_FIELD_CONCEPTS,MARKETING_FIELD_CONCEPTS,type MarketingConcept,type MarketingInterpretation} from './contracts';
import {identifyMarketingFields} from './recognition';
import {inferMarketingSchema} from './schema-inference';

const supported=new Set<string>([...MARKETING_BASE_FIELD_CONCEPTS,...MARKETING_FIELD_CONCEPTS,'CAMPAIGN','CURRENCY','IMPRESSIONS','CLICKS','CLICKS_RATE','RATE']);
const numericConcepts=new Set<MarketingConcept>(['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','REVENUE','COST','QUANTITY','IMPRESSIONS','CLICKS','PRE_DISCOUNT_SALES','REFUND_ELIGIBLE_SALES','GROSS_SOLD_QUANTITY','REFUND','RETURN_QUANTITY','DISCOUNT','SALES_OPEN_PIPELINE_VALUE']);
const dateConcepts=new Set<MarketingConcept>(['TIME','SALES_OPPORTUNITY_OPENED','SALES_OPPORTUNITY_CLOSED']);
const canonicalConcept=(concept:MarketingConcept):MarketingConcept|null=>supported.has(concept)?concept:null;
const present=(value:unknown)=>value!==null&&value!==undefined&&String(value).trim()!=='';
const marketingName=(field:string)=>field.toLowerCase().replace(/[_-]+/g,' ').trim();
export function normalizeMarketingCurrency(value:unknown):string|null{
 if(typeof value!=='string'&&typeof value!=='number')return null;
 const raw=String(value).trim().toUpperCase();if(!raw)return null;
 const numericCodes:Record<string,string>={'840':'USD','978':'EUR','826':'GBP','392':'JPY','124':'CAD','036':'AUD','554':'NZD','756':'CHF','156':'CNY','356':'INR','702':'SGD','344':'HKD','410':'KRW','752':'SEK','578':'NOK','208':'DKK','985':'PLN','986':'BRL','484':'MXN','710':'ZAR','784':'AED','682':'SAR','949':'TRY','764':'THB','360':'IDR','458':'MYR','608':'PHP','704':'VND','376':'ILS','901':'TWD'};
 if(numericCodes[raw])return numericCodes[raw];
 const compact=raw.replace(/[^A-Z]/g,'');
 const codes=new Set(['USD','EUR','GBP','JPY','CAD','AUD','NZD','CHF','CNY','INR','SGD','HKD','KRW','SEK','NOK','DKK','PLN','BRL','MXN','ZAR','AED','SAR','TRY','THB','IDR','MYR','PHP','VND','ILS','TWD']);
 if(codes.has(compact))return compact;
 if(raw==='US
 if(/^EUROS?$/.test(compact)||raw==='€')return 'EUR';
 if(/^(BRITISH|UK)POUNDS?(STERLING)?$|^POUNDSTERLING$/.test(compact)||raw==='£')return 'GBP';
 if(/^JAPANESEYEN$/.test(compact)||raw==='¥'&&/JAPAN|JPY/i.test(value))return 'JPY';
 if(/^CANADIANDOLLARS?$/.test(compact))return 'CAD';
 if(/^AUSTRALIANDOLLARS?$/.test(compact))return 'AUD';
 if(/^NEWZEALANDDOLLARS?$/.test(compact))return 'NZD';
 if(/^SWISSFRANCS?$/.test(compact))return 'CHF';
 if(/^(CHINESEYUAN|RENMINBI)$/.test(compact))return 'CNY';
 if(/^INDIANRUPEES?$/.test(compact)||raw==='₹')return 'INR';
 if(/^SINGAPOREDOLLARS?$/.test(compact))return 'SGD';
 if(/^HONGKONGDOLLARS?$/.test(compact))return 'HKD';
 if(/^SOUTHKOREANWON$/.test(compact)||raw==='₩')return 'KRW';
 return null;
}

/** Domain-specific interpretation of the prepared Marketing version; it never changes Studio's data. */
export function interpretMarketing(data:DashboardPreparedData,overrides:Record<string,MarketingConcept>={}):MarketingInterpretation{
 const sourceApiVersions=[...new Set(data.rows.map(row=>typeof row.source_api_version==='string'?row.source_api_version.trim():'' ).filter(Boolean))];
 const hasGoogleAds=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^google-ads-/i.test(row.source_api_version));
 const hasGa4=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^analytics-data-/i.test(row.source_api_version));
 const sourceProvider:MarketingInterpretation['sourceMetadata']['provider']=hasGoogleAds&&!hasGa4?'GOOGLE_ADS':hasGa4&&!hasGoogleAds?'GOOGLE_ANALYTICS':'UNKNOWN';
 const sourceColumns=new Set(data.columns.map(column=>column.name));
 const sourceTimezones=[...new Set(data.rows.map(row=>typeof row.source_timezone==='string'?row.source_timezone.trim():'' ).filter(Boolean))];
 const validSourceTimezone=(zone:string)=>{try{new Intl.DateTimeFormat('en-US',{timeZone:zone}).format();return true;}catch{return false;}};
 const sourceTimezone=sourceTimezones.length===1&&validSourceTimezone(sourceTimezones[0])?sourceTimezones[0]:null;
 const sourceOverrides:Record<string,MarketingConcept>={};
 if(sourceProvider==='GOOGLE_ADS'){if(sourceColumns.has('marketing_spend_major'))sourceOverrides.marketing_spend_major='MARKETING_SPEND';if(sourceColumns.has('source_reported_conversions'))sourceOverrides.source_reported_conversions='MARKETING_CONVERSIONS';if(sourceColumns.has('source_reported_conversion_value_major'))sourceOverrides.source_reported_conversion_value_major='ATTRIBUTED_REVENUE';}
 if(sourceProvider==='GOOGLE_ANALYTICS'&&sourceColumns.has('campaign_id')&&sourceColumns.has('source_medium')){if(sourceColumns.has('ga4_total_revenue_major'))sourceOverrides.ga4_total_revenue_major='ATTRIBUTED_REVENUE';if(sourceColumns.has('source_reported_purchases'))sourceOverrides.source_reported_purchases='MARKETING_CONVERSIONS';}
 const effectiveOverrides={...sourceOverrides,...overrides};
 const recognizedFields=identifyMarketingFields(data,effectiveOverrides),schema=inferMarketingSchema(data,recognizedFields,effectiveOverrides),fields=schema.fields,warnings=[...schema.warnings];
 const byConcept=new Map<string,typeof fields>();
 for(const field of fields){const list=byConcept.get(field.concept)??[];list.push(field);byConcept.set(field.concept,list);}
 const confirmedMappings:MarketingInterpretation['confirmedMappings']=[];
 const explicitlyMappedConcepts=new Set(fields.filter(field=>Object.hasOwn(overrides,field.name)).map(field=>field.concept));
 for(const field of fields){
  const canonical=canonicalConcept(field.concept);
  const explicitlyCorrected=Object.hasOwn(overrides,field.name);
  if(!canonical||!explicitlyCorrected&&(field.confidence<MARKETING_AUTO_MAPPING_CONFIDENCE||schema.ambiguousFields.includes(field.name)))continue;
  if(explicitlyCorrected){
   confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
   continue;
  }
  if(explicitlyMappedConcepts.has(field.concept))continue;
  if(numericConcepts.has(field.concept)&&!data.rows.some(row=>typeof row[field.name]==='number'&&Number.isFinite(row[field.name])))continue;
  if(dateConcepts.has(field.concept)&&!data.rows.some(row=>typeof row[field.name]==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(String(row[field.name]))&&!Number.isNaN(Date.parse(String(row[field.name])))))continue;
  if(['CUSTOMER','IDENTIFIER','ORDER','INVOICE','LINE_ITEM'].includes(field.concept)&&!field.complete)continue;
  if(field.concept==='IDENTIFIER'&&!field.unique)continue;
  const peers=byConcept.get(field.concept)??[];
  if(field.concept==='MARKETING_CONVERSIONS'){
   const attributed=(candidate:typeof field)=>/attribut|source[_\s-]*reported[_\s-]*(?:conversions|purchases)/i.test(candidate.name)||sourceProvider==='GOOGLE_ADS'&&candidate.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&candidate.name==='source_reported_purchases';
   if(peers.filter(candidate=>attributed(candidate)===attributed(field)).length!==1)continue;
  }else if(peers.length!==1)continue;
  confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
 }
 const recognized=new Set(confirmedMappings.map(mapping=>mapping.sourceField));
 const revenueField=fields.find(field=>field.concept==='ATTRIBUTED_REVENUE'&&recognized.has(field.name))?.name??null;
 const conversionField=fields.find(field=>field.concept==='MARKETING_CONVERSIONS'&&recognized.has(field.name)&&(/attribut|attribution|source[_\s-]*reported[_\s-]*(?:conversions|purchases)/i.test(field.name)||sourceProvider==='GOOGLE_ADS'&&field.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&field.name==='source_reported_purchases'))?.name??null;
 const grossRevenueFields=fields.filter(field=>field.concept==='PRE_DISCOUNT_SALES'&&recognized.has(field.name));
 const netRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bnet\b/.test(marketingName(field.name)));
 const reportedRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name));
 const explicitlyGrossRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bgross\b/.test(marketingName(field.name)));
 const grossField=grossRevenueFields.length===1?grossRevenueFields[0].name:grossRevenueFields.length===0&&explicitlyGrossRevenueFields.length===1?explicitlyGrossRevenueFields[0].name:null;
 const netField=netRevenueFields.length===1?netRevenueFields[0].name:null;
 const reportedField=reportedRevenueFields.length===1?reportedRevenueFields[0].name:reportedRevenueFields.length===0&&grossField?grossField:null;
 const adjustmentFields=fields.filter(field=>['REFUND','DISCOUNT'].includes(field.concept)&&recognized.has(field.name)).map(field=>field.name);
 const rowNumber=(row:DashboardRow,field:string|null)=>field&&typeof row[field]==='number'&&Number.isFinite(row[field])?row[field] as number:null;
 const adjustmentFactors=new Map<string,number>();
 const adjustmentsComplete=adjustmentFields.length>0&&data.rows.length>0&&adjustmentFields.every(field=>{
  const values=data.rows.map(row=>rowNumber(row,field));
  const complete=values.every((value):value is number=>value!==null);
  if(complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0)))adjustmentFactors.set(field,values.every(value=>value<=0)?1:-1);
  return complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0));
 });
 const closeRevenue=(left:number,right:number)=>Math.abs(left-right)<=Math.max(0.01,Math.max(Math.abs(left),Math.abs(right))*0.000001);
 const matchesRevenue=(expected:(row:DashboardRow)=>number|null)=>Boolean(reportedField&&data.rows.length&&data.rows.every(row=>{const actual=rowNumber(row,reportedField),value=expected(row);return actual!==null&&value!==null&&closeRevenue(actual,value);}));
 const grossMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&matchesRevenue(row=>rowNumber(row,grossField)));
 const netMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&adjustmentsComplete&&matchesRevenue(row=>{
  const gross=rowNumber(row,grossField);if(gross===null)return null;
  return gross+adjustmentFields.reduce((total,field)=>total+(rowNumber(row,field)??0)*(adjustmentFactors.get(field)??0),0);
 }));
 const revenueBasis:MarketingInterpretation['revenueBasis']={
  reportedField,basis:netField&&reportedField===netField?'NET':grossField&&reportedField===grossField?'GROSS':netMatches?'NET':grossMatches?'GROSS':'UNKNOWN',
  grossField,netField,adjustmentFields,
  evidence:netField&&reportedField===netField?'The reported revenue field is explicitly named as net revenue/sales.':grossField&&reportedField===grossField?'The reported revenue field is explicitly identified as gross/pre-adjustment sales.':netMatches?'Reported revenue reconciles row by row to gross sales less the separately recorded refunds/discounts.':grossMatches?'Reported revenue reconciles row by row to the identified gross sales field.':'The reported revenue basis is not explicit or cannot be reconciled from complete row-level evidence. It remains reported revenue without assuming gross or net treatment.'
 };
  const acquisitionEntityCandidates=fields.filter(field=>field.concept==='CUSTOMER'&&field.complete);
  const acquisitionEntityMappings=acquisitionEntityCandidates.filter(field=>recognized.has(field.name));
  const acquisitionEntityField=acquisitionEntityMappings.length===1?acquisitionEntityMappings[0].name:null;
  const acquisitionCandidates=fields.filter(field=>field.concept==='MARKETING_ACQUISITIONS');
  const acquisitionFields=acquisitionCandidates.filter(field=>recognized.has(field.name));
  const acquisitionField=acquisitionFields.length===1?acquisitionFields[0].name:null;
  const acquisitionFieldComplete=Boolean(acquisitionField&&acquisitionFields[0].complete);
  const acquisitionOverlapRows=acquisitionEntityField?data.rows.length-new Set(data.rows.map(row=>String(row[acquisitionEntityField]))).size:0;
  const acquisitionSourceAttributed=Boolean(acquisitionField&&/attribut|source reported/i.test(marketingName(acquisitionField)));
  const acquisitionPopulation:MarketingInterpretation['acquisitionPopulation']={entityField:acquisitionEntityField,acquisitionField,sourceAttributed:acquisitionSourceAttributed,status:acquisitionFields.length>1||acquisitionCandidates.length>1&&acquisitionFields.length===0||acquisitionEntityMappings.length>1||acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length===0||acquisitionOverlapRows>0||Boolean(acquisitionField&&(!acquisitionSourceAttributed||!acquisitionFieldComplete))?'AMBIGUOUS':!acquisitionField?'NO_ACQUISITION_FIELD':!acquisitionEntityField?'NO_ENTITY_ID':'SAFE',overlapRows:acquisitionOverlapRows,evidence:acquisitionCandidates.length>1&&acquisitionFields.length!==1?'Multiple acquisition-count fields compete; no unique acquisition measure is selected.':acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length!==1?'Multiple customer identity fields compete; no unique acquisition population is selected.':!acquisitionField?'No explicit new-customer/acquisition-count field was established; customer identity alone does not establish new acquisitions.':!acquisitionFieldComplete?'Acquisition field '+acquisitionField+' contains missing values; unique new-customer counts are not established.':!acquisitionEntityField?'Acquisition field '+acquisitionField+' is present, but no single complete customer identifier establishes unique customers.':acquisitionOverlapRows?acquisitionOverlapRows+' rows share a customer identifier; acquisition values are not treated as unique new customers.':!acquisitionSourceAttributed?'An acquisition field and unique customer identifier were found, but source attribution is not explicit; no attributed-new-customer claim is made.':'A source-attributed acquisition field and a unique customer identifier were established.'};
  const sourceMetadataEvidence=sourceProvider==='GOOGLE_ADS'?['Google Ads source API metadata identifies its conversion and conversion-value fields as source-reported advertising outcomes.']:sourceProvider==='GOOGLE_ANALYTICS'?['GA4 source API metadata and session campaign/source-medium dimensions identify source-reported purchase and revenue measures.']:[];
 const attributionEvidence=[...(revenueField?['Source field '+revenueField+' is explicitly source-reported as attributed revenue.']:[]),...(conversionField?['Source field '+conversionField+' is explicitly source-reported as attributed conversions.']:[]),...sourceMetadataEvidence];
 const sourceReported=Boolean(revenueField||conversionField);
 const spendCandidates=fields.filter(field=>field.concept==='MARKETING_SPEND');
 const spendMappings=spendCandidates.filter(field=>recognized.has(field.name));
 const spendField=spendMappings.length===1?spendMappings[0].name:null;
 const campaignField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name))?.name??null;
 const dateField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name))?.name??null;
 const channelField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name))?.name??null;
 const conversionIdField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&recognized.has(field.name))?.name??null;
 let deduplicatedGroups=0,spendStatus:MarketingInterpretation['spendAggregation']['status']=spendMappings.length>1||spendCandidates.length>1&&spendMappings.length===0?'AMBIGUOUS':spendField?'SAFE':'NOT_PRESENT';
 const spendEvidence:string[]=spendCandidates.length>1&&spendMappings.length!==1?['Multiple source spend fields compete; no spend measure is selected automatically.']:spendCandidates.length===1&&!spendField?['A spend-like field was identified but did not meet the automatic evidence threshold; its aggregation is not assumed.']:[];
 if(spendField){
  const groups=new Map<string,{rows:{amount:number;conversionId:string|null}[] }>();
  const unkeyedSpend:number[]=[];
  if(campaignField&&dateField)for(const row of data.rows){
   const amount=row[spendField],campaign=row[campaignField],date=row[dateField];
   if(typeof amount!=='number'||!Number.isFinite(amount))continue;
   if(!present(campaign)||!present(date)||channelField&&!present(row[channelField])){unkeyedSpend.push(amount);continue;}
   const key=JSON.stringify([campaign,date,channelField?row[channelField]:null]),group=groups.get(key)??{rows:[]};
   group.rows.push({amount,conversionId:conversionIdField&&present(row[conversionIdField])?String(row[conversionIdField]):null});groups.set(key,group);
  }else for(const row of data.rows){const amount=row[spendField];if(typeof amount==='number'&&Number.isFinite(amount))unkeyedSpend.push(amount);}
  const repeated=[...groups.values()].flatMap(group=>{
   const buckets=new Map<number,{rows:{amount:number;conversionId:string|null}[]}>();
   for(const row of group.rows)buckets.set(row.amount,{rows:[...(buckets.get(row.amount)?.rows??[]),row]});
   return [...buckets.values()].filter(bucket=>bucket.rows.length>1);
  });
  const unkeyedCounts=new Map<number,number>();for(const value of unkeyedSpend)unkeyedCounts.set(value,(unkeyedCounts.get(value)??0)+1);
  const repeatedUnkeyed=[...unkeyedCounts.values()].some(count=>count>1);
  if(repeated.length||repeatedUnkeyed){
   const safe=!repeatedUnkeyed&&Boolean(conversionIdField)&&repeated.every(bucket=>bucket.rows.every(row=>row.conversionId!==null)&&new Set(bucket.rows.map(row=>row.conversionId)).size===bucket.rows.length);
   if(safe){spendStatus='DEDUPLICATED';deduplicatedGroups=repeated.length;spendEvidence.push('Repeated spend values were identified within campaign/date groups, including groups that also contain other spend amounts. Every repeated-value group has a distinct conversion/event identifier per row, supporting one spend record repeated across conversion rows.');}
   else{spendStatus='AMBIGUOUS';spendEvidence.push('Repeated spend values were found, but conversion/event identifiers do not establish which values represent one spend record. No rows are silently discarded.');}
  }else if(unkeyedSpend.length)spendEvidence.push('Some spend rows lack complete campaign/date/channel keys. No duplication was inferred from amounts alone; source values are retained.');
  else spendEvidence.push(campaignField&&dateField?'No repeated spend values were found within complete campaign/date/channel groups; source spend rows are retained.':'No repeated spend values were found, but campaign/date keys are incomplete; source spend rows are retained without speculative deduplication.');
 }
 const currencyCandidates=fields.filter(field=>field.concept==='CURRENCY');
 const currencyField=currencyCandidates.length===1&&recognized.has(currencyCandidates[0].name)?currencyCandidates[0].name:null;
 const currencyAmbiguous=!currencyField&&currencyCandidates.length>0;
 const monetaryConcepts=['MARKETING_SPEND','ATTRIBUTED_REVENUE','REVENUE','COST'];
 const explicitCurrencyCodes=[...new Set(fields.filter(field=>monetaryConcepts.includes(field.concept)&&recognized.has(field.name)).flatMap(field=>[...field.name.toUpperCase().matchAll(/(?:^|[^A-Z])(USD|EUR|GBP|JPY|CAD|AUD|NZD|CHF|CNY|INR|SGD|HKD|KRW|SEK|NOK|DKK|PLN|BRL|MXN|ZAR|AED|SAR|TRY|THB|IDR|MYR|PHP|VND|ILS|TWD)(?=$|[^A-Z])/g)].map(match=>match[1])))];
 const rowCurrencyRawValues=currencyField?[...new Set(data.rows.map(row=>String(row[currencyField]??'').trim()).filter(Boolean))]:[];
 const rowCurrencyValues=[...new Set(rowCurrencyRawValues.map(normalizeMarketingCurrency).filter((value):value is string=>Boolean(value)))];
 const rowCurrencyUnrecognized=rowCurrencyRawValues.some(value=>!normalizeMarketingCurrency(value));
 const currencyConflict=Boolean(currencyField&&explicitCurrencyCodes.length&&(explicitCurrencyCodes.length!==1||rowCurrencyValues.some(value=>value!==explicitCurrencyCodes[0])));
 const currencyValues=currencyField?[...new Set([...rowCurrencyValues,...explicitCurrencyCodes])]:explicitCurrencyCodes;
 const currencyMode:MarketingInterpretation['currency']['mode']=currencyAmbiguous||currencyConflict||rowCurrencyUnrecognized||currencyValues.length>1?'MULTI':currencyValues.length===1?'SINGLE':'UNSPECIFIED';
 const conversionGrainField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&field.unique&&recognized.has(field.name));
 const campaignGrainField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name));
 const dateGrainField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name));
 const channelGrainField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name));
 const campaignDateChannelUnique=Boolean(campaignGrainField&&dateGrainField&&channelGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name],row[channelGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])&&present(row[channelGrainField.name])));
 const campaignDateUnique=Boolean(campaignGrainField&&dateGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])));
 const rowGrain:MarketingInterpretation['rowGrain']=conversionGrainField?{level:'CONVERSION',keyFields:[conversionGrainField.name],evidence:'A complete unique conversion/event identifier establishes conversion-level records.'}:campaignDateUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name],evidence:'Campaign and date form a complete unique key across prepared rows.'}:campaignDateChannelUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name,channelGrainField!.name],evidence:'Campaign, date and source channel form a complete unique key across prepared rows.'}:campaignGrainField?.unique?{level:'CAMPAIGN',keyFields:[campaignGrainField.name],evidence:'Campaign identifier is complete and unique across prepared rows.'}:schema.grainKeys[0]?{level:'RECORD',keyFields:schema.grainKeys[0].fields,evidence:schema.grainKeys[0].evidence}:{level:'UNKNOWN',keyFields:[],evidence:'No complete unique Marketing record key was established.'};
 const ambiguousFields=[...new Set([...schema.ambiguousFields,...fields.filter(field=>field.concept!=='UNKNOWN'&&!recognized.has(field.name)&&!overrides[field.name]).map(field=>field.name)])];
 if(ambiguousFields.length)warnings.push('Some candidate fields remain unconfirmed because their meaning, data type, or uniqueness is ambiguous.');
  if(revenueBasis.basis==='UNKNOWN'&&reportedField)warnings.push(revenueBasis.evidence);
  if(acquisitionPopulation.status!=='SAFE')warnings.push(acquisitionPopulation.evidence);
 return {version:1,fields,profiles:schema.profiles,confirmedMappings,ambiguousFields,dateCandidates:schema.dateCandidates,warnings:[...new Set(warnings)],relationships:schema.relationships,grainKeys:schema.grainKeys,
  sourceMetadata:{provider:sourceProvider,apiVersions:sourceApiVersions,timezone:sourceTimezone,evidence:[...(sourceMetadataEvidence.length?sourceMetadataEvidence:['No recognized Marketing connector API metadata was present in the prepared rows.']),...(sourceTimezone?['Reporting timezone inferred from source metadata: '+sourceTimezone+'.']:sourceTimezones.length>1?['Multiple source timezones were found; no single reporting timezone was assumed.']:[])]},
  attribution:{sourceReported,revenueField,conversionField,evidence:attributionEvidence.length?attributionEvidence:['No explicit source-attribution field was established; campaign/channel co-occurrence is not attribution evidence.']},
   revenueBasis,acquisitionPopulation,
  spendAggregation:{status:spendStatus,field:spendField,campaignField,dateField,channelField,conversionField:conversionIdField,deduplicatedGroups,evidence:spendEvidence},
  currency:{field:currencyField,values:currencyValues,mode:currencyMode,conflict:currencyConflict,evidence:currencyConflict?'Currency values in '+currencyField+' conflict with explicit currency codes embedded in monetary source-field names; incompatible monetary units are not combined.':rowCurrencyUnrecognized?'Some values in '+currencyField+' do not identify an unambiguous currency. Recognized currency groups remain separate; unidentified groups are withheld from monetary calculations.':currencyField&&rowCurrencyValues.length?'Currency values were normalized from '+currencyField+' and checked against explicit monetary-field currency codes; separate currency values remain separate groups.':currencyAmbiguous?'Currency field mapping is ambiguous; monetary measures are not combined across an unresolved currency field.':currencyValues.length?'Currency inferred from explicit currency codes in monetary field names.':'No reliable source currency field or explicit currency code was established; monetary values remain unlabelled.'},rowGrain};
}
||raw==='US 
 if(/^EUROS?$/.test(compact)||raw==='€')return 'EUR';
 if(/^(BRITISH|UK)POUNDS?(STERLING)?$|^POUNDSTERLING$/.test(compact)||raw==='£')return 'GBP';
 if(/^JAPANESEYEN$/.test(compact)||raw==='¥'&&/JAPAN|JPY/i.test(value))return 'JPY';
 if(/^CANADIANDOLLARS?$/.test(compact))return 'CAD';
 if(/^AUSTRALIANDOLLARS?$/.test(compact))return 'AUD';
 if(/^NEWZEALANDDOLLARS?$/.test(compact))return 'NZD';
 if(/^SWISSFRANCS?$/.test(compact))return 'CHF';
 if(/^(CHINESEYUAN|RENMINBI)$/.test(compact))return 'CNY';
 if(/^INDIANRUPEES?$/.test(compact)||raw==='₹')return 'INR';
 if(/^SINGAPOREDOLLARS?$/.test(compact))return 'SGD';
 if(/^HONGKONGDOLLARS?$/.test(compact))return 'HKD';
 if(/^SOUTHKOREANWON$/.test(compact)||raw==='₩')return 'KRW';
 return null;
}

/** Domain-specific interpretation of the prepared Marketing version; it never changes Studio's data. */
export function interpretMarketing(data:DashboardPreparedData,overrides:Record<string,MarketingConcept>={}):MarketingInterpretation{
 const sourceApiVersions=[...new Set(data.rows.map(row=>typeof row.source_api_version==='string'?row.source_api_version.trim():'' ).filter(Boolean))];
 const hasGoogleAds=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^google-ads-/i.test(row.source_api_version));
 const hasGa4=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^analytics-data-/i.test(row.source_api_version));
 const sourceProvider:MarketingInterpretation['sourceMetadata']['provider']=hasGoogleAds&&!hasGa4?'GOOGLE_ADS':hasGa4&&!hasGoogleAds?'GOOGLE_ANALYTICS':'UNKNOWN';
 const sourceColumns=new Set(data.columns.map(column=>column.name));
 const sourceTimezones=[...new Set(data.rows.map(row=>typeof row.source_timezone==='string'?row.source_timezone.trim():'' ).filter(Boolean))];
 const validSourceTimezone=(zone:string)=>{try{new Intl.DateTimeFormat('en-US',{timeZone:zone}).format();return true;}catch{return false;}};
 const sourceTimezone=sourceTimezones.length===1&&validSourceTimezone(sourceTimezones[0])?sourceTimezones[0]:null;
 const sourceOverrides:Record<string,MarketingConcept>={};
 if(sourceProvider==='GOOGLE_ADS'){if(sourceColumns.has('marketing_spend_major'))sourceOverrides.marketing_spend_major='MARKETING_SPEND';if(sourceColumns.has('source_reported_conversions'))sourceOverrides.source_reported_conversions='MARKETING_CONVERSIONS';if(sourceColumns.has('source_reported_conversion_value_major'))sourceOverrides.source_reported_conversion_value_major='ATTRIBUTED_REVENUE';}
 if(sourceProvider==='GOOGLE_ANALYTICS'&&sourceColumns.has('campaign_id')&&sourceColumns.has('source_medium')){if(sourceColumns.has('ga4_total_revenue_major'))sourceOverrides.ga4_total_revenue_major='ATTRIBUTED_REVENUE';if(sourceColumns.has('source_reported_purchases'))sourceOverrides.source_reported_purchases='MARKETING_CONVERSIONS';}
 const effectiveOverrides={...sourceOverrides,...overrides};
 const recognizedFields=identifyMarketingFields(data,effectiveOverrides),schema=inferMarketingSchema(data,recognizedFields,effectiveOverrides),fields=schema.fields,warnings=[...schema.warnings];
 const byConcept=new Map<string,typeof fields>();
 for(const field of fields){const list=byConcept.get(field.concept)??[];list.push(field);byConcept.set(field.concept,list);}
 const confirmedMappings:MarketingInterpretation['confirmedMappings']=[];
 const explicitlyMappedConcepts=new Set(fields.filter(field=>Object.hasOwn(overrides,field.name)).map(field=>field.concept));
 for(const field of fields){
  const canonical=canonicalConcept(field.concept);
  if(!canonical||field.confidence<MARKETING_AUTO_MAPPING_CONFIDENCE||schema.ambiguousFields.includes(field.name))continue;
  if(Object.hasOwn(overrides,field.name)){
   confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
   continue;
  }
  if(explicitlyMappedConcepts.has(field.concept))continue;
  if(numericConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='number'&&Number.isFinite(row[field.name])))continue;
  if(dateConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(String(row[field.name]))&&!Number.isNaN(Date.parse(String(row[field.name])))))continue;
  if(['CUSTOMER','IDENTIFIER','ORDER','INVOICE','LINE_ITEM','PRODUCT','CHANNEL','CATEGORY','SUBCATEGORY','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','SALES_REPRESENTATIVE','SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED'].includes(field.concept)&&!field.complete)continue;
  if(field.concept==='IDENTIFIER'&&!field.unique)continue;
  const peers=byConcept.get(field.concept)??[];
  if(field.concept==='MARKETING_CONVERSIONS'){
   const attributed=(candidate:typeof field)=>/attribut|source[_\s-]*reported[_\s-]*(?:conversions|purchases)/i.test(candidate.name)||sourceProvider==='GOOGLE_ADS'&&candidate.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&candidate.name==='source_reported_purchases';
   if(peers.filter(candidate=>attributed(candidate)===attributed(field)).length!==1)continue;
  }else if(peers.length!==1)continue;
  confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
 }
 const recognized=new Set(confirmedMappings.map(mapping=>mapping.sourceField));
 const revenueField=fields.find(field=>field.concept==='ATTRIBUTED_REVENUE'&&recognized.has(field.name))?.name??null;
 const conversionField=fields.find(field=>field.concept==='MARKETING_CONVERSIONS'&&recognized.has(field.name)&&(/attribut|attribution/i.test(field.name)||sourceProvider==='GOOGLE_ADS'&&field.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&field.name==='source_reported_purchases'))?.name??null;
 const grossRevenueFields=fields.filter(field=>field.concept==='PRE_DISCOUNT_SALES'&&recognized.has(field.name));
 const netRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bnet\b/.test(marketingName(field.name)));
 const reportedRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name));
 const explicitlyGrossRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bgross\b/.test(marketingName(field.name)));
 const grossField=grossRevenueFields.length===1?grossRevenueFields[0].name:grossRevenueFields.length===0&&explicitlyGrossRevenueFields.length===1?explicitlyGrossRevenueFields[0].name:null;
 const netField=netRevenueFields.length===1?netRevenueFields[0].name:null;
 const reportedField=reportedRevenueFields.length===1?reportedRevenueFields[0].name:reportedRevenueFields.length===0&&grossField?grossField:null;
 const adjustmentFields=fields.filter(field=>['REFUND','DISCOUNT'].includes(field.concept)&&recognized.has(field.name)).map(field=>field.name);
 const rowNumber=(row:DashboardRow,field:string|null)=>field&&typeof row[field]==='number'&&Number.isFinite(row[field])?row[field] as number:null;
 const adjustmentFactors=new Map<string,number>();
 const adjustmentsComplete=adjustmentFields.length>0&&data.rows.length>0&&adjustmentFields.every(field=>{
  const values=data.rows.map(row=>rowNumber(row,field));
  const complete=values.every((value):value is number=>value!==null);
  if(complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0)))adjustmentFactors.set(field,values.every(value=>value<=0)?1:-1);
  return complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0));
 });
 const closeRevenue=(left:number,right:number)=>Math.abs(left-right)<=Math.max(0.01,Math.max(Math.abs(left),Math.abs(right))*0.000001);
 const matchesRevenue=(expected:(row:DashboardRow)=>number|null)=>Boolean(reportedField&&data.rows.length&&data.rows.every(row=>{const actual=rowNumber(row,reportedField),value=expected(row);return actual!==null&&value!==null&&closeRevenue(actual,value);}));
 const grossMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&matchesRevenue(row=>rowNumber(row,grossField)));
 const netMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&adjustmentsComplete&&matchesRevenue(row=>{
  const gross=rowNumber(row,grossField);if(gross===null)return null;
  return gross+adjustmentFields.reduce((total,field)=>total+(rowNumber(row,field)??0)*(adjustmentFactors.get(field)??0),0);
 }));
 const revenueBasis:MarketingInterpretation['revenueBasis']={
  reportedField,basis:netField&&reportedField===netField?'NET':grossField&&reportedField===grossField?'GROSS':netMatches?'NET':grossMatches?'GROSS':'UNKNOWN',
  grossField,netField,adjustmentFields,
  evidence:netField&&reportedField===netField?'The reported revenue field is explicitly named as net revenue/sales.':grossField&&reportedField===grossField?'The reported revenue field is explicitly identified as gross/pre-adjustment sales.':netMatches?'Reported revenue reconciles row by row to gross sales less the separately recorded refunds/discounts.':grossMatches?'Reported revenue reconciles row by row to the identified gross sales field.':'The reported revenue basis is not explicit or cannot be reconciled from complete row-level evidence. It remains reported revenue without assuming gross or net treatment.'
 };
  const acquisitionEntityCandidates=fields.filter(field=>field.concept==='CUSTOMER'&&field.complete);
  const acquisitionEntityMappings=acquisitionEntityCandidates.filter(field=>recognized.has(field.name));
  const acquisitionEntityField=acquisitionEntityMappings.length===1?acquisitionEntityMappings[0].name:null;
  const acquisitionCandidates=fields.filter(field=>field.concept==='MARKETING_ACQUISITIONS');
  const acquisitionFields=acquisitionCandidates.filter(field=>recognized.has(field.name));
  const acquisitionField=acquisitionFields.length===1?acquisitionFields[0].name:null;
  const acquisitionOverlapRows=acquisitionEntityField?data.rows.length-new Set(data.rows.map(row=>String(row[acquisitionEntityField]))).size:0;
  const acquisitionSourceAttributed=Boolean(acquisitionField&&/attribut|source reported/i.test(marketingName(acquisitionField)));
  const acquisitionPopulation:MarketingInterpretation['acquisitionPopulation']={entityField:acquisitionEntityField,acquisitionField,sourceAttributed:acquisitionSourceAttributed,status:acquisitionFields.length>1||acquisitionCandidates.length>1&&acquisitionFields.length===0||acquisitionEntityMappings.length>1||acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length===0||acquisitionOverlapRows>0||Boolean(acquisitionField&&!acquisitionSourceAttributed)?'AMBIGUOUS':!acquisitionField?'NO_ACQUISITION_FIELD':!acquisitionEntityField?'NO_ENTITY_ID':'SAFE',overlapRows:acquisitionOverlapRows,evidence:acquisitionCandidates.length>1&&acquisitionFields.length!==1?'Multiple acquisition-count fields compete; no unique acquisition measure is selected.':acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length!==1?'Multiple customer identity fields compete; no unique acquisition population is selected.':!acquisitionField?'No explicit new-customer/acquisition-count field was established; customer identity alone does not establish new acquisitions.':!acquisitionEntityField?'Acquisition field '+acquisitionField+' is present, but no single complete customer identifier establishes unique customers.':acquisitionOverlapRows?acquisitionOverlapRows+' rows share a customer identifier; acquisition values are not treated as unique new customers.':!acquisitionSourceAttributed?'An acquisition field and unique customer identifier were found, but source attribution is not explicit; no attributed-new-customer claim is made.':'A source-attributed acquisition field and a unique customer identifier were established.'};
  const sourceMetadataEvidence=sourceProvider==='GOOGLE_ADS'?['Google Ads source API metadata identifies its conversion and conversion-value fields as source-reported advertising outcomes.']:sourceProvider==='GOOGLE_ANALYTICS'?['GA4 source API metadata and session campaign/source-medium dimensions identify source-reported purchase and revenue measures.']:[];
 const attributionEvidence=[...(revenueField?['Source field '+revenueField+' is explicitly source-reported as attributed revenue.']:[]),...(conversionField?['Source field '+conversionField+' is explicitly source-reported as attributed conversions.']:[]),...sourceMetadataEvidence];
 const sourceReported=Boolean(revenueField||conversionField);
 const spendCandidates=fields.filter(field=>field.concept==='MARKETING_SPEND');
 const spendMappings=spendCandidates.filter(field=>recognized.has(field.name));
 const spendField=spendMappings.length===1?spendMappings[0].name:null;
 const campaignField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name))?.name??null;
 const dateField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name))?.name??null;
 const channelField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name))?.name??null;
 const conversionIdField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&recognized.has(field.name))?.name??null;
 let deduplicatedGroups=0,spendStatus:MarketingInterpretation['spendAggregation']['status']=spendMappings.length>1||spendCandidates.length>1&&spendMappings.length===0?'AMBIGUOUS':spendField?'SAFE':'NOT_PRESENT';
 const spendEvidence:string[]=spendCandidates.length>1&&spendMappings.length!==1?['Multiple source spend fields compete; no spend measure is selected automatically.']:spendCandidates.length===1&&!spendField?['A spend-like field was identified but did not meet the automatic evidence threshold; its aggregation is not assumed.']:[];
 if(spendField){
  const groups=new Map<string,{rows:{amount:number;conversionId:string|null}[] }>();
  const unkeyedSpend:number[]=[];
  if(campaignField&&dateField)for(const row of data.rows){
   const amount=row[spendField],campaign=row[campaignField],date=row[dateField];
   if(typeof amount!=='number'||!Number.isFinite(amount))continue;
   if(!present(campaign)||!present(date)||channelField&&!present(row[channelField])){unkeyedSpend.push(amount);continue;}
   const key=JSON.stringify([campaign,date,channelField?row[channelField]:null]),group=groups.get(key)??{rows:[]};
   group.rows.push({amount,conversionId:conversionIdField&&present(row[conversionIdField])?String(row[conversionIdField]):null});groups.set(key,group);
  }else for(const row of data.rows){const amount=row[spendField];if(typeof amount==='number'&&Number.isFinite(amount))unkeyedSpend.push(amount);}
  const repeated=[...groups.values()].flatMap(group=>{
   const buckets=new Map<number,{rows:{amount:number;conversionId:string|null}[]}>();
   for(const row of group.rows)buckets.set(row.amount,{rows:[...(buckets.get(row.amount)?.rows??[]),row]});
   return [...buckets.values()].filter(bucket=>bucket.rows.length>1);
  });
  const unkeyedCounts=new Map<number,number>();for(const value of unkeyedSpend)unkeyedCounts.set(value,(unkeyedCounts.get(value)??0)+1);
  const repeatedUnkeyed=[...unkeyedCounts.values()].some(count=>count>1);
  if(repeated.length||repeatedUnkeyed){
   const safe=!repeatedUnkeyed&&Boolean(conversionIdField)&&repeated.every(bucket=>bucket.rows.every(row=>row.conversionId!==null)&&new Set(bucket.rows.map(row=>row.conversionId)).size===bucket.rows.length);
   if(safe){spendStatus='DEDUPLICATED';deduplicatedGroups=repeated.length;spendEvidence.push('Repeated spend values were identified within campaign/date groups, including groups that also contain other spend amounts. Every repeated-value group has a distinct conversion/event identifier per row, supporting one spend record repeated across conversion rows.');}
   else{spendStatus='AMBIGUOUS';spendEvidence.push('Repeated spend values were found, but conversion/event identifiers do not establish which values represent one spend record. No rows are silently discarded.');}
  }
 }
 const currencyCandidates=fields.filter(field=>field.concept==='CURRENCY');
 const currencyField=currencyCandidates.length===1&&recognized.has(currencyCandidates[0].name)?currencyCandidates[0].name:null;
 const currencyAmbiguous=!currencyField&&currencyCandidates.length>0;
 const monetaryConcepts=['MARKETING_SPEND','ATTRIBUTED_REVENUE','REVENUE','COST'];
 const explicitCurrencyCodes=[...new Set(fields.filter(field=>monetaryConcepts.includes(field.concept)&&recognized.has(field.name)).flatMap(field=>[...field.name.toUpperCase().matchAll(/(?:^|[^A-Z])(USD|EUR|GBP|JPY|CAD|AUD|NZD|CHF|CNY|INR|SGD|HKD|KRW|SEK|NOK|DKK|PLN|BRL|MXN|ZAR|AED|SAR|TRY|THB|IDR|MYR|PHP|VND|ILS|TWD)(?=$|[^A-Z])/g)].map(match=>match[1])))];
 const rowCurrencyRawValues=currencyField?[...new Set(data.rows.map(row=>String(row[currencyField]??'').trim()).filter(Boolean))]:[];
 const rowCurrencyValues=[...new Set(rowCurrencyRawValues.map(normalizeMarketingCurrency).filter((value):value is string=>Boolean(value)))];
 const rowCurrencyUnrecognized=rowCurrencyRawValues.some(value=>!normalizeMarketingCurrency(value));
 const currencyConflict=Boolean(currencyField&&explicitCurrencyCodes.length&&(explicitCurrencyCodes.length!==1||rowCurrencyValues.some(value=>value!==explicitCurrencyCodes[0])));
 const currencyValues=currencyField?[...new Set([...rowCurrencyValues,...explicitCurrencyCodes])]:explicitCurrencyCodes;
 const currencyMode:MarketingInterpretation['currency']['mode']=currencyAmbiguous||currencyConflict||rowCurrencyUnrecognized||currencyValues.length>1?'MULTI':currencyValues.length===1?'SINGLE':'UNSPECIFIED';
 const conversionGrainField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&field.unique&&recognized.has(field.name));
 const campaignGrainField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name));
 const dateGrainField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name));
 const channelGrainField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name));
 const campaignDateChannelUnique=Boolean(campaignGrainField&&dateGrainField&&channelGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name],row[channelGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])&&present(row[channelGrainField.name])));
 const campaignDateUnique=Boolean(campaignGrainField&&dateGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])));
 const rowGrain:MarketingInterpretation['rowGrain']=conversionGrainField?{level:'CONVERSION',keyFields:[conversionGrainField.name],evidence:'A complete unique conversion/event identifier establishes conversion-level records.'}:campaignDateUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name],evidence:'Campaign and date form a complete unique key across prepared rows.'}:campaignDateChannelUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name,channelGrainField!.name],evidence:'Campaign, date and source channel form a complete unique key across prepared rows.'}:campaignGrainField?.unique?{level:'CAMPAIGN',keyFields:[campaignGrainField.name],evidence:'Campaign identifier is complete and unique across prepared rows.'}:schema.grainKeys[0]?{level:'RECORD',keyFields:schema.grainKeys[0].fields,evidence:schema.grainKeys[0].evidence}:{level:'UNKNOWN',keyFields:[],evidence:'No complete unique Marketing record key was established.'};
 const ambiguousFields=[...new Set([...schema.ambiguousFields,...fields.filter(field=>field.concept!=='UNKNOWN'&&!recognized.has(field.name)&&!overrides[field.name]).map(field=>field.name)])];
 if(ambiguousFields.length)warnings.push('Some candidate fields remain unconfirmed because their meaning, data type, or uniqueness is ambiguous.');
  if(revenueBasis.basis==='UNKNOWN'&&reportedField)warnings.push(revenueBasis.evidence);
  if(acquisitionPopulation.status!=='SAFE')warnings.push(acquisitionPopulation.evidence);
 return {version:1,fields,profiles:schema.profiles,confirmedMappings,ambiguousFields,dateCandidates:schema.dateCandidates,warnings:[...new Set(warnings)],relationships:schema.relationships,grainKeys:schema.grainKeys,
  sourceMetadata:{provider:sourceProvider,apiVersions:sourceApiVersions,timezone:sourceTimezone,evidence:[...(sourceMetadataEvidence.length?sourceMetadataEvidence:['No recognized Marketing connector API metadata was present in the prepared rows.']),...(sourceTimezone?['Reporting timezone inferred from source metadata: '+sourceTimezone+'.']:sourceTimezones.length>1?['Multiple source timezones were found; no single reporting timezone was assumed.']:[])]},
  attribution:{sourceReported,revenueField,conversionField,evidence:attributionEvidence.length?attributionEvidence:['No explicit source-attribution field was established; campaign/channel co-occurrence is not attribution evidence.']},
   revenueBasis,acquisitionPopulation,
  spendAggregation:{status:spendStatus,field:spendField,campaignField,dateField,channelField,conversionField:conversionIdField,deduplicatedGroups,evidence:spendEvidence},
  currency:{field:currencyField,values:currencyValues,mode:currencyMode,conflict:currencyConflict,evidence:currencyConflict?'Currency values in '+currencyField+' conflict with explicit currency codes embedded in monetary source-field names or include unrecognized currency values; incompatible monetary units are not combined.':rowCurrencyUnrecognized?'Some values in '+currencyField+' do not identify an unambiguous currency. Recognized currency groups remain separate; unidentified groups are withheld from monetary calculations.':currencyField&&rowCurrencyValues.length?'Currency values were normalized from '+currencyField+' and checked against explicit monetary-field currency codes; separate currency values remain separate groups.':currencyAmbiguous?'Currency field mapping is ambiguous; monetary measures are not combined across an unresolved currency field.':currencyValues.length?'Currency inferred from explicit currency codes in monetary field names.':'No reliable source currency field or explicit currency code was established; monetary values remain unlabelled.'},rowGrain};
}
)return 'USD';
 if(raw==='C
 if(/^EUROS?$/.test(compact)||raw==='€')return 'EUR';
 if(/^(BRITISH|UK)POUNDS?(STERLING)?$|^POUNDSTERLING$/.test(compact)||raw==='£')return 'GBP';
 if(/^JAPANESEYEN$/.test(compact)||raw==='¥'&&/JAPAN|JPY/i.test(value))return 'JPY';
 if(/^CANADIANDOLLARS?$/.test(compact))return 'CAD';
 if(/^AUSTRALIANDOLLARS?$/.test(compact))return 'AUD';
 if(/^NEWZEALANDDOLLARS?$/.test(compact))return 'NZD';
 if(/^SWISSFRANCS?$/.test(compact))return 'CHF';
 if(/^(CHINESEYUAN|RENMINBI)$/.test(compact))return 'CNY';
 if(/^INDIANRUPEES?$/.test(compact)||raw==='₹')return 'INR';
 if(/^SINGAPOREDOLLARS?$/.test(compact))return 'SGD';
 if(/^HONGKONGDOLLARS?$/.test(compact))return 'HKD';
 if(/^SOUTHKOREANWON$/.test(compact)||raw==='₩')return 'KRW';
 return null;
}

/** Domain-specific interpretation of the prepared Marketing version; it never changes Studio's data. */
export function interpretMarketing(data:DashboardPreparedData,overrides:Record<string,MarketingConcept>={}):MarketingInterpretation{
 const sourceApiVersions=[...new Set(data.rows.map(row=>typeof row.source_api_version==='string'?row.source_api_version.trim():'' ).filter(Boolean))];
 const hasGoogleAds=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^google-ads-/i.test(row.source_api_version));
 const hasGa4=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^analytics-data-/i.test(row.source_api_version));
 const sourceProvider:MarketingInterpretation['sourceMetadata']['provider']=hasGoogleAds&&!hasGa4?'GOOGLE_ADS':hasGa4&&!hasGoogleAds?'GOOGLE_ANALYTICS':'UNKNOWN';
 const sourceColumns=new Set(data.columns.map(column=>column.name));
 const sourceTimezones=[...new Set(data.rows.map(row=>typeof row.source_timezone==='string'?row.source_timezone.trim():'' ).filter(Boolean))];
 const validSourceTimezone=(zone:string)=>{try{new Intl.DateTimeFormat('en-US',{timeZone:zone}).format();return true;}catch{return false;}};
 const sourceTimezone=sourceTimezones.length===1&&validSourceTimezone(sourceTimezones[0])?sourceTimezones[0]:null;
 const sourceOverrides:Record<string,MarketingConcept>={};
 if(sourceProvider==='GOOGLE_ADS'){if(sourceColumns.has('marketing_spend_major'))sourceOverrides.marketing_spend_major='MARKETING_SPEND';if(sourceColumns.has('source_reported_conversions'))sourceOverrides.source_reported_conversions='MARKETING_CONVERSIONS';if(sourceColumns.has('source_reported_conversion_value_major'))sourceOverrides.source_reported_conversion_value_major='ATTRIBUTED_REVENUE';}
 if(sourceProvider==='GOOGLE_ANALYTICS'&&sourceColumns.has('campaign_id')&&sourceColumns.has('source_medium')){if(sourceColumns.has('ga4_total_revenue_major'))sourceOverrides.ga4_total_revenue_major='ATTRIBUTED_REVENUE';if(sourceColumns.has('source_reported_purchases'))sourceOverrides.source_reported_purchases='MARKETING_CONVERSIONS';}
 const effectiveOverrides={...sourceOverrides,...overrides};
 const recognizedFields=identifyMarketingFields(data,effectiveOverrides),schema=inferMarketingSchema(data,recognizedFields,effectiveOverrides),fields=schema.fields,warnings=[...schema.warnings];
 const byConcept=new Map<string,typeof fields>();
 for(const field of fields){const list=byConcept.get(field.concept)??[];list.push(field);byConcept.set(field.concept,list);}
 const confirmedMappings:MarketingInterpretation['confirmedMappings']=[];
 const explicitlyMappedConcepts=new Set(fields.filter(field=>Object.hasOwn(overrides,field.name)).map(field=>field.concept));
 for(const field of fields){
  const canonical=canonicalConcept(field.concept);
  if(!canonical||field.confidence<MARKETING_AUTO_MAPPING_CONFIDENCE||schema.ambiguousFields.includes(field.name))continue;
  if(Object.hasOwn(overrides,field.name)){
   confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
   continue;
  }
  if(explicitlyMappedConcepts.has(field.concept))continue;
  if(numericConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='number'&&Number.isFinite(row[field.name])))continue;
  if(dateConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(String(row[field.name]))&&!Number.isNaN(Date.parse(String(row[field.name])))))continue;
  if(['CUSTOMER','IDENTIFIER','ORDER','INVOICE','LINE_ITEM','PRODUCT','CHANNEL','CATEGORY','SUBCATEGORY','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','SALES_REPRESENTATIVE','SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED'].includes(field.concept)&&!field.complete)continue;
  if(field.concept==='IDENTIFIER'&&!field.unique)continue;
  const peers=byConcept.get(field.concept)??[];
  if(field.concept==='MARKETING_CONVERSIONS'){
   const attributed=(candidate:typeof field)=>/attribut|source[_\s-]*reported[_\s-]*(?:conversions|purchases)/i.test(candidate.name)||sourceProvider==='GOOGLE_ADS'&&candidate.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&candidate.name==='source_reported_purchases';
   if(peers.filter(candidate=>attributed(candidate)===attributed(field)).length!==1)continue;
  }else if(peers.length!==1)continue;
  confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
 }
 const recognized=new Set(confirmedMappings.map(mapping=>mapping.sourceField));
 const revenueField=fields.find(field=>field.concept==='ATTRIBUTED_REVENUE'&&recognized.has(field.name))?.name??null;
 const conversionField=fields.find(field=>field.concept==='MARKETING_CONVERSIONS'&&recognized.has(field.name)&&(/attribut|attribution/i.test(field.name)||sourceProvider==='GOOGLE_ADS'&&field.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&field.name==='source_reported_purchases'))?.name??null;
 const grossRevenueFields=fields.filter(field=>field.concept==='PRE_DISCOUNT_SALES'&&recognized.has(field.name));
 const netRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bnet\b/.test(marketingName(field.name)));
 const reportedRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name));
 const explicitlyGrossRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bgross\b/.test(marketingName(field.name)));
 const grossField=grossRevenueFields.length===1?grossRevenueFields[0].name:grossRevenueFields.length===0&&explicitlyGrossRevenueFields.length===1?explicitlyGrossRevenueFields[0].name:null;
 const netField=netRevenueFields.length===1?netRevenueFields[0].name:null;
 const reportedField=reportedRevenueFields.length===1?reportedRevenueFields[0].name:reportedRevenueFields.length===0&&grossField?grossField:null;
 const adjustmentFields=fields.filter(field=>['REFUND','DISCOUNT'].includes(field.concept)&&recognized.has(field.name)).map(field=>field.name);
 const rowNumber=(row:DashboardRow,field:string|null)=>field&&typeof row[field]==='number'&&Number.isFinite(row[field])?row[field] as number:null;
 const adjustmentFactors=new Map<string,number>();
 const adjustmentsComplete=adjustmentFields.length>0&&data.rows.length>0&&adjustmentFields.every(field=>{
  const values=data.rows.map(row=>rowNumber(row,field));
  const complete=values.every((value):value is number=>value!==null);
  if(complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0)))adjustmentFactors.set(field,values.every(value=>value<=0)?1:-1);
  return complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0));
 });
 const closeRevenue=(left:number,right:number)=>Math.abs(left-right)<=Math.max(0.01,Math.max(Math.abs(left),Math.abs(right))*0.000001);
 const matchesRevenue=(expected:(row:DashboardRow)=>number|null)=>Boolean(reportedField&&data.rows.length&&data.rows.every(row=>{const actual=rowNumber(row,reportedField),value=expected(row);return actual!==null&&value!==null&&closeRevenue(actual,value);}));
 const grossMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&matchesRevenue(row=>rowNumber(row,grossField)));
 const netMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&adjustmentsComplete&&matchesRevenue(row=>{
  const gross=rowNumber(row,grossField);if(gross===null)return null;
  return gross+adjustmentFields.reduce((total,field)=>total+(rowNumber(row,field)??0)*(adjustmentFactors.get(field)??0),0);
 }));
 const revenueBasis:MarketingInterpretation['revenueBasis']={
  reportedField,basis:netField&&reportedField===netField?'NET':grossField&&reportedField===grossField?'GROSS':netMatches?'NET':grossMatches?'GROSS':'UNKNOWN',
  grossField,netField,adjustmentFields,
  evidence:netField&&reportedField===netField?'The reported revenue field is explicitly named as net revenue/sales.':grossField&&reportedField===grossField?'The reported revenue field is explicitly identified as gross/pre-adjustment sales.':netMatches?'Reported revenue reconciles row by row to gross sales less the separately recorded refunds/discounts.':grossMatches?'Reported revenue reconciles row by row to the identified gross sales field.':'The reported revenue basis is not explicit or cannot be reconciled from complete row-level evidence. It remains reported revenue without assuming gross or net treatment.'
 };
  const acquisitionEntityCandidates=fields.filter(field=>field.concept==='CUSTOMER'&&field.complete);
  const acquisitionEntityMappings=acquisitionEntityCandidates.filter(field=>recognized.has(field.name));
  const acquisitionEntityField=acquisitionEntityMappings.length===1?acquisitionEntityMappings[0].name:null;
  const acquisitionCandidates=fields.filter(field=>field.concept==='MARKETING_ACQUISITIONS');
  const acquisitionFields=acquisitionCandidates.filter(field=>recognized.has(field.name));
  const acquisitionField=acquisitionFields.length===1?acquisitionFields[0].name:null;
  const acquisitionOverlapRows=acquisitionEntityField?data.rows.length-new Set(data.rows.map(row=>String(row[acquisitionEntityField]))).size:0;
  const acquisitionSourceAttributed=Boolean(acquisitionField&&/attribut|source reported/i.test(marketingName(acquisitionField)));
  const acquisitionPopulation:MarketingInterpretation['acquisitionPopulation']={entityField:acquisitionEntityField,acquisitionField,sourceAttributed:acquisitionSourceAttributed,status:acquisitionFields.length>1||acquisitionCandidates.length>1&&acquisitionFields.length===0||acquisitionEntityMappings.length>1||acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length===0||acquisitionOverlapRows>0||Boolean(acquisitionField&&!acquisitionSourceAttributed)?'AMBIGUOUS':!acquisitionField?'NO_ACQUISITION_FIELD':!acquisitionEntityField?'NO_ENTITY_ID':'SAFE',overlapRows:acquisitionOverlapRows,evidence:acquisitionCandidates.length>1&&acquisitionFields.length!==1?'Multiple acquisition-count fields compete; no unique acquisition measure is selected.':acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length!==1?'Multiple customer identity fields compete; no unique acquisition population is selected.':!acquisitionField?'No explicit new-customer/acquisition-count field was established; customer identity alone does not establish new acquisitions.':!acquisitionEntityField?'Acquisition field '+acquisitionField+' is present, but no single complete customer identifier establishes unique customers.':acquisitionOverlapRows?acquisitionOverlapRows+' rows share a customer identifier; acquisition values are not treated as unique new customers.':!acquisitionSourceAttributed?'An acquisition field and unique customer identifier were found, but source attribution is not explicit; no attributed-new-customer claim is made.':'A source-attributed acquisition field and a unique customer identifier were established.'};
  const sourceMetadataEvidence=sourceProvider==='GOOGLE_ADS'?['Google Ads source API metadata identifies its conversion and conversion-value fields as source-reported advertising outcomes.']:sourceProvider==='GOOGLE_ANALYTICS'?['GA4 source API metadata and session campaign/source-medium dimensions identify source-reported purchase and revenue measures.']:[];
 const attributionEvidence=[...(revenueField?['Source field '+revenueField+' is explicitly source-reported as attributed revenue.']:[]),...(conversionField?['Source field '+conversionField+' is explicitly source-reported as attributed conversions.']:[]),...sourceMetadataEvidence];
 const sourceReported=Boolean(revenueField||conversionField);
 const spendCandidates=fields.filter(field=>field.concept==='MARKETING_SPEND');
 const spendMappings=spendCandidates.filter(field=>recognized.has(field.name));
 const spendField=spendMappings.length===1?spendMappings[0].name:null;
 const campaignField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name))?.name??null;
 const dateField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name))?.name??null;
 const channelField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name))?.name??null;
 const conversionIdField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&recognized.has(field.name))?.name??null;
 let deduplicatedGroups=0,spendStatus:MarketingInterpretation['spendAggregation']['status']=spendMappings.length>1||spendCandidates.length>1&&spendMappings.length===0?'AMBIGUOUS':spendField?'SAFE':'NOT_PRESENT';
 const spendEvidence:string[]=spendCandidates.length>1&&spendMappings.length!==1?['Multiple source spend fields compete; no spend measure is selected automatically.']:spendCandidates.length===1&&!spendField?['A spend-like field was identified but did not meet the automatic evidence threshold; its aggregation is not assumed.']:[];
 if(spendField){
  const groups=new Map<string,{rows:{amount:number;conversionId:string|null}[] }>();
  const unkeyedSpend:number[]=[];
  if(campaignField&&dateField)for(const row of data.rows){
   const amount=row[spendField],campaign=row[campaignField],date=row[dateField];
   if(typeof amount!=='number'||!Number.isFinite(amount))continue;
   if(!present(campaign)||!present(date)||channelField&&!present(row[channelField])){unkeyedSpend.push(amount);continue;}
   const key=JSON.stringify([campaign,date,channelField?row[channelField]:null]),group=groups.get(key)??{rows:[]};
   group.rows.push({amount,conversionId:conversionIdField&&present(row[conversionIdField])?String(row[conversionIdField]):null});groups.set(key,group);
  }else for(const row of data.rows){const amount=row[spendField];if(typeof amount==='number'&&Number.isFinite(amount))unkeyedSpend.push(amount);}
  const repeated=[...groups.values()].flatMap(group=>{
   const buckets=new Map<number,{rows:{amount:number;conversionId:string|null}[]}>();
   for(const row of group.rows)buckets.set(row.amount,{rows:[...(buckets.get(row.amount)?.rows??[]),row]});
   return [...buckets.values()].filter(bucket=>bucket.rows.length>1);
  });
  const unkeyedCounts=new Map<number,number>();for(const value of unkeyedSpend)unkeyedCounts.set(value,(unkeyedCounts.get(value)??0)+1);
  const repeatedUnkeyed=[...unkeyedCounts.values()].some(count=>count>1);
  if(repeated.length||repeatedUnkeyed){
   const safe=!repeatedUnkeyed&&Boolean(conversionIdField)&&repeated.every(bucket=>bucket.rows.every(row=>row.conversionId!==null)&&new Set(bucket.rows.map(row=>row.conversionId)).size===bucket.rows.length);
   if(safe){spendStatus='DEDUPLICATED';deduplicatedGroups=repeated.length;spendEvidence.push('Repeated spend values were identified within campaign/date groups, including groups that also contain other spend amounts. Every repeated-value group has a distinct conversion/event identifier per row, supporting one spend record repeated across conversion rows.');}
   else{spendStatus='AMBIGUOUS';spendEvidence.push('Repeated spend values were found, but conversion/event identifiers do not establish which values represent one spend record. No rows are silently discarded.');}
  }
 }
 const currencyCandidates=fields.filter(field=>field.concept==='CURRENCY');
 const currencyField=currencyCandidates.length===1&&recognized.has(currencyCandidates[0].name)?currencyCandidates[0].name:null;
 const currencyAmbiguous=!currencyField&&currencyCandidates.length>0;
 const monetaryConcepts=['MARKETING_SPEND','ATTRIBUTED_REVENUE','REVENUE','COST'];
 const explicitCurrencyCodes=[...new Set(fields.filter(field=>monetaryConcepts.includes(field.concept)&&recognized.has(field.name)).flatMap(field=>[...field.name.toUpperCase().matchAll(/(?:^|[^A-Z])(USD|EUR|GBP|JPY|CAD|AUD|NZD|CHF|CNY|INR|SGD|HKD|KRW|SEK|NOK|DKK|PLN|BRL|MXN|ZAR|AED|SAR|TRY|THB|IDR|MYR|PHP|VND|ILS|TWD)(?=$|[^A-Z])/g)].map(match=>match[1])))];
 const rowCurrencyRawValues=currencyField?[...new Set(data.rows.map(row=>String(row[currencyField]??'').trim()).filter(Boolean))]:[];
 const rowCurrencyValues=[...new Set(rowCurrencyRawValues.map(normalizeMarketingCurrency).filter((value):value is string=>Boolean(value)))];
 const rowCurrencyUnrecognized=rowCurrencyRawValues.some(value=>!normalizeMarketingCurrency(value));
 const currencyConflict=Boolean(currencyField&&explicitCurrencyCodes.length&&(explicitCurrencyCodes.length!==1||rowCurrencyValues.some(value=>value!==explicitCurrencyCodes[0])));
 const currencyValues=currencyField?[...new Set([...rowCurrencyValues,...explicitCurrencyCodes])]:explicitCurrencyCodes;
 const currencyMode:MarketingInterpretation['currency']['mode']=currencyAmbiguous||currencyConflict||rowCurrencyUnrecognized||currencyValues.length>1?'MULTI':currencyValues.length===1?'SINGLE':'UNSPECIFIED';
 const conversionGrainField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&field.unique&&recognized.has(field.name));
 const campaignGrainField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name));
 const dateGrainField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name));
 const channelGrainField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name));
 const campaignDateChannelUnique=Boolean(campaignGrainField&&dateGrainField&&channelGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name],row[channelGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])&&present(row[channelGrainField.name])));
 const campaignDateUnique=Boolean(campaignGrainField&&dateGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])));
 const rowGrain:MarketingInterpretation['rowGrain']=conversionGrainField?{level:'CONVERSION',keyFields:[conversionGrainField.name],evidence:'A complete unique conversion/event identifier establishes conversion-level records.'}:campaignDateUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name],evidence:'Campaign and date form a complete unique key across prepared rows.'}:campaignDateChannelUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name,channelGrainField!.name],evidence:'Campaign, date and source channel form a complete unique key across prepared rows.'}:campaignGrainField?.unique?{level:'CAMPAIGN',keyFields:[campaignGrainField.name],evidence:'Campaign identifier is complete and unique across prepared rows.'}:schema.grainKeys[0]?{level:'RECORD',keyFields:schema.grainKeys[0].fields,evidence:schema.grainKeys[0].evidence}:{level:'UNKNOWN',keyFields:[],evidence:'No complete unique Marketing record key was established.'};
 const ambiguousFields=[...new Set([...schema.ambiguousFields,...fields.filter(field=>field.concept!=='UNKNOWN'&&!recognized.has(field.name)&&!overrides[field.name]).map(field=>field.name)])];
 if(ambiguousFields.length)warnings.push('Some candidate fields remain unconfirmed because their meaning, data type, or uniqueness is ambiguous.');
  if(revenueBasis.basis==='UNKNOWN'&&reportedField)warnings.push(revenueBasis.evidence);
  if(acquisitionPopulation.status!=='SAFE')warnings.push(acquisitionPopulation.evidence);
 return {version:1,fields,profiles:schema.profiles,confirmedMappings,ambiguousFields,dateCandidates:schema.dateCandidates,warnings:[...new Set(warnings)],relationships:schema.relationships,grainKeys:schema.grainKeys,
  sourceMetadata:{provider:sourceProvider,apiVersions:sourceApiVersions,timezone:sourceTimezone,evidence:[...(sourceMetadataEvidence.length?sourceMetadataEvidence:['No recognized Marketing connector API metadata was present in the prepared rows.']),...(sourceTimezone?['Reporting timezone inferred from source metadata: '+sourceTimezone+'.']:sourceTimezones.length>1?['Multiple source timezones were found; no single reporting timezone was assumed.']:[])]},
  attribution:{sourceReported,revenueField,conversionField,evidence:attributionEvidence.length?attributionEvidence:['No explicit source-attribution field was established; campaign/channel co-occurrence is not attribution evidence.']},
   revenueBasis,acquisitionPopulation,
  spendAggregation:{status:spendStatus,field:spendField,campaignField,dateField,channelField,conversionField:conversionIdField,deduplicatedGroups,evidence:spendEvidence},
  currency:{field:currencyField,values:currencyValues,mode:currencyMode,conflict:currencyConflict,evidence:currencyConflict?'Currency values in '+currencyField+' conflict with explicit currency codes embedded in monetary source-field names or include unrecognized currency values; incompatible monetary units are not combined.':rowCurrencyUnrecognized?'Some values in '+currencyField+' do not identify an unambiguous currency. Recognized currency groups remain separate; unidentified groups are withheld from monetary calculations.':currencyField&&rowCurrencyValues.length?'Currency values were normalized from '+currencyField+' and checked against explicit monetary-field currency codes; separate currency values remain separate groups.':currencyAmbiguous?'Currency field mapping is ambiguous; monetary measures are not combined across an unresolved currency field.':currencyValues.length?'Currency inferred from explicit currency codes in monetary field names.':'No reliable source currency field or explicit currency code was established; monetary values remain unlabelled.'},rowGrain};
}
||raw==='CA
 if(/^EUROS?$/.test(compact)||raw==='€')return 'EUR';
 if(/^(BRITISH|UK)POUNDS?(STERLING)?$|^POUNDSTERLING$/.test(compact)||raw==='£')return 'GBP';
 if(/^JAPANESEYEN$/.test(compact)||raw==='¥'&&/JAPAN|JPY/i.test(value))return 'JPY';
 if(/^CANADIANDOLLARS?$/.test(compact))return 'CAD';
 if(/^AUSTRALIANDOLLARS?$/.test(compact))return 'AUD';
 if(/^NEWZEALANDDOLLARS?$/.test(compact))return 'NZD';
 if(/^SWISSFRANCS?$/.test(compact))return 'CHF';
 if(/^(CHINESEYUAN|RENMINBI)$/.test(compact))return 'CNY';
 if(/^INDIANRUPEES?$/.test(compact)||raw==='₹')return 'INR';
 if(/^SINGAPOREDOLLARS?$/.test(compact))return 'SGD';
 if(/^HONGKONGDOLLARS?$/.test(compact))return 'HKD';
 if(/^SOUTHKOREANWON$/.test(compact)||raw==='₩')return 'KRW';
 return null;
}

/** Domain-specific interpretation of the prepared Marketing version; it never changes Studio's data. */
export function interpretMarketing(data:DashboardPreparedData,overrides:Record<string,MarketingConcept>={}):MarketingInterpretation{
 const sourceApiVersions=[...new Set(data.rows.map(row=>typeof row.source_api_version==='string'?row.source_api_version.trim():'' ).filter(Boolean))];
 const hasGoogleAds=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^google-ads-/i.test(row.source_api_version));
 const hasGa4=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^analytics-data-/i.test(row.source_api_version));
 const sourceProvider:MarketingInterpretation['sourceMetadata']['provider']=hasGoogleAds&&!hasGa4?'GOOGLE_ADS':hasGa4&&!hasGoogleAds?'GOOGLE_ANALYTICS':'UNKNOWN';
 const sourceColumns=new Set(data.columns.map(column=>column.name));
 const sourceTimezones=[...new Set(data.rows.map(row=>typeof row.source_timezone==='string'?row.source_timezone.trim():'' ).filter(Boolean))];
 const validSourceTimezone=(zone:string)=>{try{new Intl.DateTimeFormat('en-US',{timeZone:zone}).format();return true;}catch{return false;}};
 const sourceTimezone=sourceTimezones.length===1&&validSourceTimezone(sourceTimezones[0])?sourceTimezones[0]:null;
 const sourceOverrides:Record<string,MarketingConcept>={};
 if(sourceProvider==='GOOGLE_ADS'){if(sourceColumns.has('marketing_spend_major'))sourceOverrides.marketing_spend_major='MARKETING_SPEND';if(sourceColumns.has('source_reported_conversions'))sourceOverrides.source_reported_conversions='MARKETING_CONVERSIONS';if(sourceColumns.has('source_reported_conversion_value_major'))sourceOverrides.source_reported_conversion_value_major='ATTRIBUTED_REVENUE';}
 if(sourceProvider==='GOOGLE_ANALYTICS'&&sourceColumns.has('campaign_id')&&sourceColumns.has('source_medium')){if(sourceColumns.has('ga4_total_revenue_major'))sourceOverrides.ga4_total_revenue_major='ATTRIBUTED_REVENUE';if(sourceColumns.has('source_reported_purchases'))sourceOverrides.source_reported_purchases='MARKETING_CONVERSIONS';}
 const effectiveOverrides={...sourceOverrides,...overrides};
 const recognizedFields=identifyMarketingFields(data,effectiveOverrides),schema=inferMarketingSchema(data,recognizedFields,effectiveOverrides),fields=schema.fields,warnings=[...schema.warnings];
 const byConcept=new Map<string,typeof fields>();
 for(const field of fields){const list=byConcept.get(field.concept)??[];list.push(field);byConcept.set(field.concept,list);}
 const confirmedMappings:MarketingInterpretation['confirmedMappings']=[];
 const explicitlyMappedConcepts=new Set(fields.filter(field=>Object.hasOwn(overrides,field.name)).map(field=>field.concept));
 for(const field of fields){
  const canonical=canonicalConcept(field.concept);
  if(!canonical||field.confidence<MARKETING_AUTO_MAPPING_CONFIDENCE||schema.ambiguousFields.includes(field.name))continue;
  if(Object.hasOwn(overrides,field.name)){
   confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
   continue;
  }
  if(explicitlyMappedConcepts.has(field.concept))continue;
  if(numericConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='number'&&Number.isFinite(row[field.name])))continue;
  if(dateConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(String(row[field.name]))&&!Number.isNaN(Date.parse(String(row[field.name])))))continue;
  if(['CUSTOMER','IDENTIFIER','ORDER','INVOICE','LINE_ITEM','PRODUCT','CHANNEL','CATEGORY','SUBCATEGORY','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','SALES_REPRESENTATIVE','SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED'].includes(field.concept)&&!field.complete)continue;
  if(field.concept==='IDENTIFIER'&&!field.unique)continue;
  const peers=byConcept.get(field.concept)??[];
  if(field.concept==='MARKETING_CONVERSIONS'){
   const attributed=(candidate:typeof field)=>/attribut|source[_\s-]*reported[_\s-]*(?:conversions|purchases)/i.test(candidate.name)||sourceProvider==='GOOGLE_ADS'&&candidate.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&candidate.name==='source_reported_purchases';
   if(peers.filter(candidate=>attributed(candidate)===attributed(field)).length!==1)continue;
  }else if(peers.length!==1)continue;
  confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
 }
 const recognized=new Set(confirmedMappings.map(mapping=>mapping.sourceField));
 const revenueField=fields.find(field=>field.concept==='ATTRIBUTED_REVENUE'&&recognized.has(field.name))?.name??null;
 const conversionField=fields.find(field=>field.concept==='MARKETING_CONVERSIONS'&&recognized.has(field.name)&&(/attribut|attribution/i.test(field.name)||sourceProvider==='GOOGLE_ADS'&&field.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&field.name==='source_reported_purchases'))?.name??null;
 const grossRevenueFields=fields.filter(field=>field.concept==='PRE_DISCOUNT_SALES'&&recognized.has(field.name));
 const netRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bnet\b/.test(marketingName(field.name)));
 const reportedRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name));
 const explicitlyGrossRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bgross\b/.test(marketingName(field.name)));
 const grossField=grossRevenueFields.length===1?grossRevenueFields[0].name:grossRevenueFields.length===0&&explicitlyGrossRevenueFields.length===1?explicitlyGrossRevenueFields[0].name:null;
 const netField=netRevenueFields.length===1?netRevenueFields[0].name:null;
 const reportedField=reportedRevenueFields.length===1?reportedRevenueFields[0].name:reportedRevenueFields.length===0&&grossField?grossField:null;
 const adjustmentFields=fields.filter(field=>['REFUND','DISCOUNT'].includes(field.concept)&&recognized.has(field.name)).map(field=>field.name);
 const rowNumber=(row:DashboardRow,field:string|null)=>field&&typeof row[field]==='number'&&Number.isFinite(row[field])?row[field] as number:null;
 const adjustmentFactors=new Map<string,number>();
 const adjustmentsComplete=adjustmentFields.length>0&&data.rows.length>0&&adjustmentFields.every(field=>{
  const values=data.rows.map(row=>rowNumber(row,field));
  const complete=values.every((value):value is number=>value!==null);
  if(complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0)))adjustmentFactors.set(field,values.every(value=>value<=0)?1:-1);
  return complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0));
 });
 const closeRevenue=(left:number,right:number)=>Math.abs(left-right)<=Math.max(0.01,Math.max(Math.abs(left),Math.abs(right))*0.000001);
 const matchesRevenue=(expected:(row:DashboardRow)=>number|null)=>Boolean(reportedField&&data.rows.length&&data.rows.every(row=>{const actual=rowNumber(row,reportedField),value=expected(row);return actual!==null&&value!==null&&closeRevenue(actual,value);}));
 const grossMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&matchesRevenue(row=>rowNumber(row,grossField)));
 const netMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&adjustmentsComplete&&matchesRevenue(row=>{
  const gross=rowNumber(row,grossField);if(gross===null)return null;
  return gross+adjustmentFields.reduce((total,field)=>total+(rowNumber(row,field)??0)*(adjustmentFactors.get(field)??0),0);
 }));
 const revenueBasis:MarketingInterpretation['revenueBasis']={
  reportedField,basis:netField&&reportedField===netField?'NET':grossField&&reportedField===grossField?'GROSS':netMatches?'NET':grossMatches?'GROSS':'UNKNOWN',
  grossField,netField,adjustmentFields,
  evidence:netField&&reportedField===netField?'The reported revenue field is explicitly named as net revenue/sales.':grossField&&reportedField===grossField?'The reported revenue field is explicitly identified as gross/pre-adjustment sales.':netMatches?'Reported revenue reconciles row by row to gross sales less the separately recorded refunds/discounts.':grossMatches?'Reported revenue reconciles row by row to the identified gross sales field.':'The reported revenue basis is not explicit or cannot be reconciled from complete row-level evidence. It remains reported revenue without assuming gross or net treatment.'
 };
  const acquisitionEntityCandidates=fields.filter(field=>field.concept==='CUSTOMER'&&field.complete);
  const acquisitionEntityMappings=acquisitionEntityCandidates.filter(field=>recognized.has(field.name));
  const acquisitionEntityField=acquisitionEntityMappings.length===1?acquisitionEntityMappings[0].name:null;
  const acquisitionCandidates=fields.filter(field=>field.concept==='MARKETING_ACQUISITIONS');
  const acquisitionFields=acquisitionCandidates.filter(field=>recognized.has(field.name));
  const acquisitionField=acquisitionFields.length===1?acquisitionFields[0].name:null;
  const acquisitionOverlapRows=acquisitionEntityField?data.rows.length-new Set(data.rows.map(row=>String(row[acquisitionEntityField]))).size:0;
  const acquisitionSourceAttributed=Boolean(acquisitionField&&/attribut|source reported/i.test(marketingName(acquisitionField)));
  const acquisitionPopulation:MarketingInterpretation['acquisitionPopulation']={entityField:acquisitionEntityField,acquisitionField,sourceAttributed:acquisitionSourceAttributed,status:acquisitionFields.length>1||acquisitionCandidates.length>1&&acquisitionFields.length===0||acquisitionEntityMappings.length>1||acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length===0||acquisitionOverlapRows>0||Boolean(acquisitionField&&!acquisitionSourceAttributed)?'AMBIGUOUS':!acquisitionField?'NO_ACQUISITION_FIELD':!acquisitionEntityField?'NO_ENTITY_ID':'SAFE',overlapRows:acquisitionOverlapRows,evidence:acquisitionCandidates.length>1&&acquisitionFields.length!==1?'Multiple acquisition-count fields compete; no unique acquisition measure is selected.':acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length!==1?'Multiple customer identity fields compete; no unique acquisition population is selected.':!acquisitionField?'No explicit new-customer/acquisition-count field was established; customer identity alone does not establish new acquisitions.':!acquisitionEntityField?'Acquisition field '+acquisitionField+' is present, but no single complete customer identifier establishes unique customers.':acquisitionOverlapRows?acquisitionOverlapRows+' rows share a customer identifier; acquisition values are not treated as unique new customers.':!acquisitionSourceAttributed?'An acquisition field and unique customer identifier were found, but source attribution is not explicit; no attributed-new-customer claim is made.':'A source-attributed acquisition field and a unique customer identifier were established.'};
  const sourceMetadataEvidence=sourceProvider==='GOOGLE_ADS'?['Google Ads source API metadata identifies its conversion and conversion-value fields as source-reported advertising outcomes.']:sourceProvider==='GOOGLE_ANALYTICS'?['GA4 source API metadata and session campaign/source-medium dimensions identify source-reported purchase and revenue measures.']:[];
 const attributionEvidence=[...(revenueField?['Source field '+revenueField+' is explicitly source-reported as attributed revenue.']:[]),...(conversionField?['Source field '+conversionField+' is explicitly source-reported as attributed conversions.']:[]),...sourceMetadataEvidence];
 const sourceReported=Boolean(revenueField||conversionField);
 const spendCandidates=fields.filter(field=>field.concept==='MARKETING_SPEND');
 const spendMappings=spendCandidates.filter(field=>recognized.has(field.name));
 const spendField=spendMappings.length===1?spendMappings[0].name:null;
 const campaignField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name))?.name??null;
 const dateField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name))?.name??null;
 const channelField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name))?.name??null;
 const conversionIdField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&recognized.has(field.name))?.name??null;
 let deduplicatedGroups=0,spendStatus:MarketingInterpretation['spendAggregation']['status']=spendMappings.length>1||spendCandidates.length>1&&spendMappings.length===0?'AMBIGUOUS':spendField?'SAFE':'NOT_PRESENT';
 const spendEvidence:string[]=spendCandidates.length>1&&spendMappings.length!==1?['Multiple source spend fields compete; no spend measure is selected automatically.']:spendCandidates.length===1&&!spendField?['A spend-like field was identified but did not meet the automatic evidence threshold; its aggregation is not assumed.']:[];
 if(spendField){
  const groups=new Map<string,{rows:{amount:number;conversionId:string|null}[] }>();
  const unkeyedSpend:number[]=[];
  if(campaignField&&dateField)for(const row of data.rows){
   const amount=row[spendField],campaign=row[campaignField],date=row[dateField];
   if(typeof amount!=='number'||!Number.isFinite(amount))continue;
   if(!present(campaign)||!present(date)||channelField&&!present(row[channelField])){unkeyedSpend.push(amount);continue;}
   const key=JSON.stringify([campaign,date,channelField?row[channelField]:null]),group=groups.get(key)??{rows:[]};
   group.rows.push({amount,conversionId:conversionIdField&&present(row[conversionIdField])?String(row[conversionIdField]):null});groups.set(key,group);
  }else for(const row of data.rows){const amount=row[spendField];if(typeof amount==='number'&&Number.isFinite(amount))unkeyedSpend.push(amount);}
  const repeated=[...groups.values()].flatMap(group=>{
   const buckets=new Map<number,{rows:{amount:number;conversionId:string|null}[]}>();
   for(const row of group.rows)buckets.set(row.amount,{rows:[...(buckets.get(row.amount)?.rows??[]),row]});
   return [...buckets.values()].filter(bucket=>bucket.rows.length>1);
  });
  const unkeyedCounts=new Map<number,number>();for(const value of unkeyedSpend)unkeyedCounts.set(value,(unkeyedCounts.get(value)??0)+1);
  const repeatedUnkeyed=[...unkeyedCounts.values()].some(count=>count>1);
  if(repeated.length||repeatedUnkeyed){
   const safe=!repeatedUnkeyed&&Boolean(conversionIdField)&&repeated.every(bucket=>bucket.rows.every(row=>row.conversionId!==null)&&new Set(bucket.rows.map(row=>row.conversionId)).size===bucket.rows.length);
   if(safe){spendStatus='DEDUPLICATED';deduplicatedGroups=repeated.length;spendEvidence.push('Repeated spend values were identified within campaign/date groups, including groups that also contain other spend amounts. Every repeated-value group has a distinct conversion/event identifier per row, supporting one spend record repeated across conversion rows.');}
   else{spendStatus='AMBIGUOUS';spendEvidence.push('Repeated spend values were found, but conversion/event identifiers do not establish which values represent one spend record. No rows are silently discarded.');}
  }
 }
 const currencyCandidates=fields.filter(field=>field.concept==='CURRENCY');
 const currencyField=currencyCandidates.length===1&&recognized.has(currencyCandidates[0].name)?currencyCandidates[0].name:null;
 const currencyAmbiguous=!currencyField&&currencyCandidates.length>0;
 const monetaryConcepts=['MARKETING_SPEND','ATTRIBUTED_REVENUE','REVENUE','COST'];
 const explicitCurrencyCodes=[...new Set(fields.filter(field=>monetaryConcepts.includes(field.concept)&&recognized.has(field.name)).flatMap(field=>[...field.name.toUpperCase().matchAll(/(?:^|[^A-Z])(USD|EUR|GBP|JPY|CAD|AUD|NZD|CHF|CNY|INR|SGD|HKD|KRW|SEK|NOK|DKK|PLN|BRL|MXN|ZAR|AED|SAR|TRY|THB|IDR|MYR|PHP|VND|ILS|TWD)(?=$|[^A-Z])/g)].map(match=>match[1])))];
 const rowCurrencyRawValues=currencyField?[...new Set(data.rows.map(row=>String(row[currencyField]??'').trim()).filter(Boolean))]:[];
 const rowCurrencyValues=[...new Set(rowCurrencyRawValues.map(normalizeMarketingCurrency).filter((value):value is string=>Boolean(value)))];
 const rowCurrencyUnrecognized=rowCurrencyRawValues.some(value=>!normalizeMarketingCurrency(value));
 const currencyConflict=Boolean(currencyField&&explicitCurrencyCodes.length&&(explicitCurrencyCodes.length!==1||rowCurrencyValues.some(value=>value!==explicitCurrencyCodes[0])));
 const currencyValues=currencyField?[...new Set([...rowCurrencyValues,...explicitCurrencyCodes])]:explicitCurrencyCodes;
 const currencyMode:MarketingInterpretation['currency']['mode']=currencyAmbiguous||currencyConflict||rowCurrencyUnrecognized||currencyValues.length>1?'MULTI':currencyValues.length===1?'SINGLE':'UNSPECIFIED';
 const conversionGrainField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&field.unique&&recognized.has(field.name));
 const campaignGrainField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name));
 const dateGrainField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name));
 const channelGrainField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name));
 const campaignDateChannelUnique=Boolean(campaignGrainField&&dateGrainField&&channelGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name],row[channelGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])&&present(row[channelGrainField.name])));
 const campaignDateUnique=Boolean(campaignGrainField&&dateGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])));
 const rowGrain:MarketingInterpretation['rowGrain']=conversionGrainField?{level:'CONVERSION',keyFields:[conversionGrainField.name],evidence:'A complete unique conversion/event identifier establishes conversion-level records.'}:campaignDateUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name],evidence:'Campaign and date form a complete unique key across prepared rows.'}:campaignDateChannelUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name,channelGrainField!.name],evidence:'Campaign, date and source channel form a complete unique key across prepared rows.'}:campaignGrainField?.unique?{level:'CAMPAIGN',keyFields:[campaignGrainField.name],evidence:'Campaign identifier is complete and unique across prepared rows.'}:schema.grainKeys[0]?{level:'RECORD',keyFields:schema.grainKeys[0].fields,evidence:schema.grainKeys[0].evidence}:{level:'UNKNOWN',keyFields:[],evidence:'No complete unique Marketing record key was established.'};
 const ambiguousFields=[...new Set([...schema.ambiguousFields,...fields.filter(field=>field.concept!=='UNKNOWN'&&!recognized.has(field.name)&&!overrides[field.name]).map(field=>field.name)])];
 if(ambiguousFields.length)warnings.push('Some candidate fields remain unconfirmed because their meaning, data type, or uniqueness is ambiguous.');
  if(revenueBasis.basis==='UNKNOWN'&&reportedField)warnings.push(revenueBasis.evidence);
  if(acquisitionPopulation.status!=='SAFE')warnings.push(acquisitionPopulation.evidence);
 return {version:1,fields,profiles:schema.profiles,confirmedMappings,ambiguousFields,dateCandidates:schema.dateCandidates,warnings:[...new Set(warnings)],relationships:schema.relationships,grainKeys:schema.grainKeys,
  sourceMetadata:{provider:sourceProvider,apiVersions:sourceApiVersions,timezone:sourceTimezone,evidence:[...(sourceMetadataEvidence.length?sourceMetadataEvidence:['No recognized Marketing connector API metadata was present in the prepared rows.']),...(sourceTimezone?['Reporting timezone inferred from source metadata: '+sourceTimezone+'.']:sourceTimezones.length>1?['Multiple source timezones were found; no single reporting timezone was assumed.']:[])]},
  attribution:{sourceReported,revenueField,conversionField,evidence:attributionEvidence.length?attributionEvidence:['No explicit source-attribution field was established; campaign/channel co-occurrence is not attribution evidence.']},
   revenueBasis,acquisitionPopulation,
  spendAggregation:{status:spendStatus,field:spendField,campaignField,dateField,channelField,conversionField:conversionIdField,deduplicatedGroups,evidence:spendEvidence},
  currency:{field:currencyField,values:currencyValues,mode:currencyMode,conflict:currencyConflict,evidence:currencyConflict?'Currency values in '+currencyField+' conflict with explicit currency codes embedded in monetary source-field names or include unrecognized currency values; incompatible monetary units are not combined.':rowCurrencyUnrecognized?'Some values in '+currencyField+' do not identify an unambiguous currency. Recognized currency groups remain separate; unidentified groups are withheld from monetary calculations.':currencyField&&rowCurrencyValues.length?'Currency values were normalized from '+currencyField+' and checked against explicit monetary-field currency codes; separate currency values remain separate groups.':currencyAmbiguous?'Currency field mapping is ambiguous; monetary measures are not combined across an unresolved currency field.':currencyValues.length?'Currency inferred from explicit currency codes in monetary field names.':'No reliable source currency field or explicit currency code was established; monetary values remain unlabelled.'},rowGrain};
}
)return 'CAD';
 if(raw==='A
 if(/^EUROS?$/.test(compact)||raw==='€')return 'EUR';
 if(/^(BRITISH|UK)POUNDS?(STERLING)?$|^POUNDSTERLING$/.test(compact)||raw==='£')return 'GBP';
 if(/^JAPANESEYEN$/.test(compact)||raw==='¥'&&/JAPAN|JPY/i.test(value))return 'JPY';
 if(/^CANADIANDOLLARS?$/.test(compact))return 'CAD';
 if(/^AUSTRALIANDOLLARS?$/.test(compact))return 'AUD';
 if(/^NEWZEALANDDOLLARS?$/.test(compact))return 'NZD';
 if(/^SWISSFRANCS?$/.test(compact))return 'CHF';
 if(/^(CHINESEYUAN|RENMINBI)$/.test(compact))return 'CNY';
 if(/^INDIANRUPEES?$/.test(compact)||raw==='₹')return 'INR';
 if(/^SINGAPOREDOLLARS?$/.test(compact))return 'SGD';
 if(/^HONGKONGDOLLARS?$/.test(compact))return 'HKD';
 if(/^SOUTHKOREANWON$/.test(compact)||raw==='₩')return 'KRW';
 return null;
}

/** Domain-specific interpretation of the prepared Marketing version; it never changes Studio's data. */
export function interpretMarketing(data:DashboardPreparedData,overrides:Record<string,MarketingConcept>={}):MarketingInterpretation{
 const sourceApiVersions=[...new Set(data.rows.map(row=>typeof row.source_api_version==='string'?row.source_api_version.trim():'' ).filter(Boolean))];
 const hasGoogleAds=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^google-ads-/i.test(row.source_api_version));
 const hasGa4=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^analytics-data-/i.test(row.source_api_version));
 const sourceProvider:MarketingInterpretation['sourceMetadata']['provider']=hasGoogleAds&&!hasGa4?'GOOGLE_ADS':hasGa4&&!hasGoogleAds?'GOOGLE_ANALYTICS':'UNKNOWN';
 const sourceColumns=new Set(data.columns.map(column=>column.name));
 const sourceTimezones=[...new Set(data.rows.map(row=>typeof row.source_timezone==='string'?row.source_timezone.trim():'' ).filter(Boolean))];
 const validSourceTimezone=(zone:string)=>{try{new Intl.DateTimeFormat('en-US',{timeZone:zone}).format();return true;}catch{return false;}};
 const sourceTimezone=sourceTimezones.length===1&&validSourceTimezone(sourceTimezones[0])?sourceTimezones[0]:null;
 const sourceOverrides:Record<string,MarketingConcept>={};
 if(sourceProvider==='GOOGLE_ADS'){if(sourceColumns.has('marketing_spend_major'))sourceOverrides.marketing_spend_major='MARKETING_SPEND';if(sourceColumns.has('source_reported_conversions'))sourceOverrides.source_reported_conversions='MARKETING_CONVERSIONS';if(sourceColumns.has('source_reported_conversion_value_major'))sourceOverrides.source_reported_conversion_value_major='ATTRIBUTED_REVENUE';}
 if(sourceProvider==='GOOGLE_ANALYTICS'&&sourceColumns.has('campaign_id')&&sourceColumns.has('source_medium')){if(sourceColumns.has('ga4_total_revenue_major'))sourceOverrides.ga4_total_revenue_major='ATTRIBUTED_REVENUE';if(sourceColumns.has('source_reported_purchases'))sourceOverrides.source_reported_purchases='MARKETING_CONVERSIONS';}
 const effectiveOverrides={...sourceOverrides,...overrides};
 const recognizedFields=identifyMarketingFields(data,effectiveOverrides),schema=inferMarketingSchema(data,recognizedFields,effectiveOverrides),fields=schema.fields,warnings=[...schema.warnings];
 const byConcept=new Map<string,typeof fields>();
 for(const field of fields){const list=byConcept.get(field.concept)??[];list.push(field);byConcept.set(field.concept,list);}
 const confirmedMappings:MarketingInterpretation['confirmedMappings']=[];
 const explicitlyMappedConcepts=new Set(fields.filter(field=>Object.hasOwn(overrides,field.name)).map(field=>field.concept));
 for(const field of fields){
  const canonical=canonicalConcept(field.concept);
  if(!canonical||field.confidence<MARKETING_AUTO_MAPPING_CONFIDENCE||schema.ambiguousFields.includes(field.name))continue;
  if(Object.hasOwn(overrides,field.name)){
   confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
   continue;
  }
  if(explicitlyMappedConcepts.has(field.concept))continue;
  if(numericConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='number'&&Number.isFinite(row[field.name])))continue;
  if(dateConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(String(row[field.name]))&&!Number.isNaN(Date.parse(String(row[field.name])))))continue;
  if(['CUSTOMER','IDENTIFIER','ORDER','INVOICE','LINE_ITEM','PRODUCT','CHANNEL','CATEGORY','SUBCATEGORY','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','SALES_REPRESENTATIVE','SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED'].includes(field.concept)&&!field.complete)continue;
  if(field.concept==='IDENTIFIER'&&!field.unique)continue;
  const peers=byConcept.get(field.concept)??[];
  if(field.concept==='MARKETING_CONVERSIONS'){
   const attributed=(candidate:typeof field)=>/attribut|source[_\s-]*reported[_\s-]*(?:conversions|purchases)/i.test(candidate.name)||sourceProvider==='GOOGLE_ADS'&&candidate.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&candidate.name==='source_reported_purchases';
   if(peers.filter(candidate=>attributed(candidate)===attributed(field)).length!==1)continue;
  }else if(peers.length!==1)continue;
  confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
 }
 const recognized=new Set(confirmedMappings.map(mapping=>mapping.sourceField));
 const revenueField=fields.find(field=>field.concept==='ATTRIBUTED_REVENUE'&&recognized.has(field.name))?.name??null;
 const conversionField=fields.find(field=>field.concept==='MARKETING_CONVERSIONS'&&recognized.has(field.name)&&(/attribut|attribution/i.test(field.name)||sourceProvider==='GOOGLE_ADS'&&field.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&field.name==='source_reported_purchases'))?.name??null;
 const grossRevenueFields=fields.filter(field=>field.concept==='PRE_DISCOUNT_SALES'&&recognized.has(field.name));
 const netRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bnet\b/.test(marketingName(field.name)));
 const reportedRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name));
 const explicitlyGrossRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bgross\b/.test(marketingName(field.name)));
 const grossField=grossRevenueFields.length===1?grossRevenueFields[0].name:grossRevenueFields.length===0&&explicitlyGrossRevenueFields.length===1?explicitlyGrossRevenueFields[0].name:null;
 const netField=netRevenueFields.length===1?netRevenueFields[0].name:null;
 const reportedField=reportedRevenueFields.length===1?reportedRevenueFields[0].name:reportedRevenueFields.length===0&&grossField?grossField:null;
 const adjustmentFields=fields.filter(field=>['REFUND','DISCOUNT'].includes(field.concept)&&recognized.has(field.name)).map(field=>field.name);
 const rowNumber=(row:DashboardRow,field:string|null)=>field&&typeof row[field]==='number'&&Number.isFinite(row[field])?row[field] as number:null;
 const adjustmentFactors=new Map<string,number>();
 const adjustmentsComplete=adjustmentFields.length>0&&data.rows.length>0&&adjustmentFields.every(field=>{
  const values=data.rows.map(row=>rowNumber(row,field));
  const complete=values.every((value):value is number=>value!==null);
  if(complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0)))adjustmentFactors.set(field,values.every(value=>value<=0)?1:-1);
  return complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0));
 });
 const closeRevenue=(left:number,right:number)=>Math.abs(left-right)<=Math.max(0.01,Math.max(Math.abs(left),Math.abs(right))*0.000001);
 const matchesRevenue=(expected:(row:DashboardRow)=>number|null)=>Boolean(reportedField&&data.rows.length&&data.rows.every(row=>{const actual=rowNumber(row,reportedField),value=expected(row);return actual!==null&&value!==null&&closeRevenue(actual,value);}));
 const grossMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&matchesRevenue(row=>rowNumber(row,grossField)));
 const netMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&adjustmentsComplete&&matchesRevenue(row=>{
  const gross=rowNumber(row,grossField);if(gross===null)return null;
  return gross+adjustmentFields.reduce((total,field)=>total+(rowNumber(row,field)??0)*(adjustmentFactors.get(field)??0),0);
 }));
 const revenueBasis:MarketingInterpretation['revenueBasis']={
  reportedField,basis:netField&&reportedField===netField?'NET':grossField&&reportedField===grossField?'GROSS':netMatches?'NET':grossMatches?'GROSS':'UNKNOWN',
  grossField,netField,adjustmentFields,
  evidence:netField&&reportedField===netField?'The reported revenue field is explicitly named as net revenue/sales.':grossField&&reportedField===grossField?'The reported revenue field is explicitly identified as gross/pre-adjustment sales.':netMatches?'Reported revenue reconciles row by row to gross sales less the separately recorded refunds/discounts.':grossMatches?'Reported revenue reconciles row by row to the identified gross sales field.':'The reported revenue basis is not explicit or cannot be reconciled from complete row-level evidence. It remains reported revenue without assuming gross or net treatment.'
 };
  const acquisitionEntityCandidates=fields.filter(field=>field.concept==='CUSTOMER'&&field.complete);
  const acquisitionEntityMappings=acquisitionEntityCandidates.filter(field=>recognized.has(field.name));
  const acquisitionEntityField=acquisitionEntityMappings.length===1?acquisitionEntityMappings[0].name:null;
  const acquisitionCandidates=fields.filter(field=>field.concept==='MARKETING_ACQUISITIONS');
  const acquisitionFields=acquisitionCandidates.filter(field=>recognized.has(field.name));
  const acquisitionField=acquisitionFields.length===1?acquisitionFields[0].name:null;
  const acquisitionOverlapRows=acquisitionEntityField?data.rows.length-new Set(data.rows.map(row=>String(row[acquisitionEntityField]))).size:0;
  const acquisitionSourceAttributed=Boolean(acquisitionField&&/attribut|source reported/i.test(marketingName(acquisitionField)));
  const acquisitionPopulation:MarketingInterpretation['acquisitionPopulation']={entityField:acquisitionEntityField,acquisitionField,sourceAttributed:acquisitionSourceAttributed,status:acquisitionFields.length>1||acquisitionCandidates.length>1&&acquisitionFields.length===0||acquisitionEntityMappings.length>1||acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length===0||acquisitionOverlapRows>0||Boolean(acquisitionField&&!acquisitionSourceAttributed)?'AMBIGUOUS':!acquisitionField?'NO_ACQUISITION_FIELD':!acquisitionEntityField?'NO_ENTITY_ID':'SAFE',overlapRows:acquisitionOverlapRows,evidence:acquisitionCandidates.length>1&&acquisitionFields.length!==1?'Multiple acquisition-count fields compete; no unique acquisition measure is selected.':acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length!==1?'Multiple customer identity fields compete; no unique acquisition population is selected.':!acquisitionField?'No explicit new-customer/acquisition-count field was established; customer identity alone does not establish new acquisitions.':!acquisitionEntityField?'Acquisition field '+acquisitionField+' is present, but no single complete customer identifier establishes unique customers.':acquisitionOverlapRows?acquisitionOverlapRows+' rows share a customer identifier; acquisition values are not treated as unique new customers.':!acquisitionSourceAttributed?'An acquisition field and unique customer identifier were found, but source attribution is not explicit; no attributed-new-customer claim is made.':'A source-attributed acquisition field and a unique customer identifier were established.'};
  const sourceMetadataEvidence=sourceProvider==='GOOGLE_ADS'?['Google Ads source API metadata identifies its conversion and conversion-value fields as source-reported advertising outcomes.']:sourceProvider==='GOOGLE_ANALYTICS'?['GA4 source API metadata and session campaign/source-medium dimensions identify source-reported purchase and revenue measures.']:[];
 const attributionEvidence=[...(revenueField?['Source field '+revenueField+' is explicitly source-reported as attributed revenue.']:[]),...(conversionField?['Source field '+conversionField+' is explicitly source-reported as attributed conversions.']:[]),...sourceMetadataEvidence];
 const sourceReported=Boolean(revenueField||conversionField);
 const spendCandidates=fields.filter(field=>field.concept==='MARKETING_SPEND');
 const spendMappings=spendCandidates.filter(field=>recognized.has(field.name));
 const spendField=spendMappings.length===1?spendMappings[0].name:null;
 const campaignField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name))?.name??null;
 const dateField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name))?.name??null;
 const channelField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name))?.name??null;
 const conversionIdField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&recognized.has(field.name))?.name??null;
 let deduplicatedGroups=0,spendStatus:MarketingInterpretation['spendAggregation']['status']=spendMappings.length>1||spendCandidates.length>1&&spendMappings.length===0?'AMBIGUOUS':spendField?'SAFE':'NOT_PRESENT';
 const spendEvidence:string[]=spendCandidates.length>1&&spendMappings.length!==1?['Multiple source spend fields compete; no spend measure is selected automatically.']:spendCandidates.length===1&&!spendField?['A spend-like field was identified but did not meet the automatic evidence threshold; its aggregation is not assumed.']:[];
 if(spendField){
  const groups=new Map<string,{rows:{amount:number;conversionId:string|null}[] }>();
  const unkeyedSpend:number[]=[];
  if(campaignField&&dateField)for(const row of data.rows){
   const amount=row[spendField],campaign=row[campaignField],date=row[dateField];
   if(typeof amount!=='number'||!Number.isFinite(amount))continue;
   if(!present(campaign)||!present(date)||channelField&&!present(row[channelField])){unkeyedSpend.push(amount);continue;}
   const key=JSON.stringify([campaign,date,channelField?row[channelField]:null]),group=groups.get(key)??{rows:[]};
   group.rows.push({amount,conversionId:conversionIdField&&present(row[conversionIdField])?String(row[conversionIdField]):null});groups.set(key,group);
  }else for(const row of data.rows){const amount=row[spendField];if(typeof amount==='number'&&Number.isFinite(amount))unkeyedSpend.push(amount);}
  const repeated=[...groups.values()].flatMap(group=>{
   const buckets=new Map<number,{rows:{amount:number;conversionId:string|null}[]}>();
   for(const row of group.rows)buckets.set(row.amount,{rows:[...(buckets.get(row.amount)?.rows??[]),row]});
   return [...buckets.values()].filter(bucket=>bucket.rows.length>1);
  });
  const unkeyedCounts=new Map<number,number>();for(const value of unkeyedSpend)unkeyedCounts.set(value,(unkeyedCounts.get(value)??0)+1);
  const repeatedUnkeyed=[...unkeyedCounts.values()].some(count=>count>1);
  if(repeated.length||repeatedUnkeyed){
   const safe=!repeatedUnkeyed&&Boolean(conversionIdField)&&repeated.every(bucket=>bucket.rows.every(row=>row.conversionId!==null)&&new Set(bucket.rows.map(row=>row.conversionId)).size===bucket.rows.length);
   if(safe){spendStatus='DEDUPLICATED';deduplicatedGroups=repeated.length;spendEvidence.push('Repeated spend values were identified within campaign/date groups, including groups that also contain other spend amounts. Every repeated-value group has a distinct conversion/event identifier per row, supporting one spend record repeated across conversion rows.');}
   else{spendStatus='AMBIGUOUS';spendEvidence.push('Repeated spend values were found, but conversion/event identifiers do not establish which values represent one spend record. No rows are silently discarded.');}
  }
 }
 const currencyCandidates=fields.filter(field=>field.concept==='CURRENCY');
 const currencyField=currencyCandidates.length===1&&recognized.has(currencyCandidates[0].name)?currencyCandidates[0].name:null;
 const currencyAmbiguous=!currencyField&&currencyCandidates.length>0;
 const monetaryConcepts=['MARKETING_SPEND','ATTRIBUTED_REVENUE','REVENUE','COST'];
 const explicitCurrencyCodes=[...new Set(fields.filter(field=>monetaryConcepts.includes(field.concept)&&recognized.has(field.name)).flatMap(field=>[...field.name.toUpperCase().matchAll(/(?:^|[^A-Z])(USD|EUR|GBP|JPY|CAD|AUD|NZD|CHF|CNY|INR|SGD|HKD|KRW|SEK|NOK|DKK|PLN|BRL|MXN|ZAR|AED|SAR|TRY|THB|IDR|MYR|PHP|VND|ILS|TWD)(?=$|[^A-Z])/g)].map(match=>match[1])))];
 const rowCurrencyRawValues=currencyField?[...new Set(data.rows.map(row=>String(row[currencyField]??'').trim()).filter(Boolean))]:[];
 const rowCurrencyValues=[...new Set(rowCurrencyRawValues.map(normalizeMarketingCurrency).filter((value):value is string=>Boolean(value)))];
 const rowCurrencyUnrecognized=rowCurrencyRawValues.some(value=>!normalizeMarketingCurrency(value));
 const currencyConflict=Boolean(currencyField&&explicitCurrencyCodes.length&&(explicitCurrencyCodes.length!==1||rowCurrencyValues.some(value=>value!==explicitCurrencyCodes[0])));
 const currencyValues=currencyField?[...new Set([...rowCurrencyValues,...explicitCurrencyCodes])]:explicitCurrencyCodes;
 const currencyMode:MarketingInterpretation['currency']['mode']=currencyAmbiguous||currencyConflict||rowCurrencyUnrecognized||currencyValues.length>1?'MULTI':currencyValues.length===1?'SINGLE':'UNSPECIFIED';
 const conversionGrainField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&field.unique&&recognized.has(field.name));
 const campaignGrainField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name));
 const dateGrainField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name));
 const channelGrainField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name));
 const campaignDateChannelUnique=Boolean(campaignGrainField&&dateGrainField&&channelGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name],row[channelGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])&&present(row[channelGrainField.name])));
 const campaignDateUnique=Boolean(campaignGrainField&&dateGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])));
 const rowGrain:MarketingInterpretation['rowGrain']=conversionGrainField?{level:'CONVERSION',keyFields:[conversionGrainField.name],evidence:'A complete unique conversion/event identifier establishes conversion-level records.'}:campaignDateUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name],evidence:'Campaign and date form a complete unique key across prepared rows.'}:campaignDateChannelUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name,channelGrainField!.name],evidence:'Campaign, date and source channel form a complete unique key across prepared rows.'}:campaignGrainField?.unique?{level:'CAMPAIGN',keyFields:[campaignGrainField.name],evidence:'Campaign identifier is complete and unique across prepared rows.'}:schema.grainKeys[0]?{level:'RECORD',keyFields:schema.grainKeys[0].fields,evidence:schema.grainKeys[0].evidence}:{level:'UNKNOWN',keyFields:[],evidence:'No complete unique Marketing record key was established.'};
 const ambiguousFields=[...new Set([...schema.ambiguousFields,...fields.filter(field=>field.concept!=='UNKNOWN'&&!recognized.has(field.name)&&!overrides[field.name]).map(field=>field.name)])];
 if(ambiguousFields.length)warnings.push('Some candidate fields remain unconfirmed because their meaning, data type, or uniqueness is ambiguous.');
  if(revenueBasis.basis==='UNKNOWN'&&reportedField)warnings.push(revenueBasis.evidence);
  if(acquisitionPopulation.status!=='SAFE')warnings.push(acquisitionPopulation.evidence);
 return {version:1,fields,profiles:schema.profiles,confirmedMappings,ambiguousFields,dateCandidates:schema.dateCandidates,warnings:[...new Set(warnings)],relationships:schema.relationships,grainKeys:schema.grainKeys,
  sourceMetadata:{provider:sourceProvider,apiVersions:sourceApiVersions,timezone:sourceTimezone,evidence:[...(sourceMetadataEvidence.length?sourceMetadataEvidence:['No recognized Marketing connector API metadata was present in the prepared rows.']),...(sourceTimezone?['Reporting timezone inferred from source metadata: '+sourceTimezone+'.']:sourceTimezones.length>1?['Multiple source timezones were found; no single reporting timezone was assumed.']:[])]},
  attribution:{sourceReported,revenueField,conversionField,evidence:attributionEvidence.length?attributionEvidence:['No explicit source-attribution field was established; campaign/channel co-occurrence is not attribution evidence.']},
   revenueBasis,acquisitionPopulation,
  spendAggregation:{status:spendStatus,field:spendField,campaignField,dateField,channelField,conversionField:conversionIdField,deduplicatedGroups,evidence:spendEvidence},
  currency:{field:currencyField,values:currencyValues,mode:currencyMode,conflict:currencyConflict,evidence:currencyConflict?'Currency values in '+currencyField+' conflict with explicit currency codes embedded in monetary source-field names or include unrecognized currency values; incompatible monetary units are not combined.':rowCurrencyUnrecognized?'Some values in '+currencyField+' do not identify an unambiguous currency. Recognized currency groups remain separate; unidentified groups are withheld from monetary calculations.':currencyField&&rowCurrencyValues.length?'Currency values were normalized from '+currencyField+' and checked against explicit monetary-field currency codes; separate currency values remain separate groups.':currencyAmbiguous?'Currency field mapping is ambiguous; monetary measures are not combined across an unresolved currency field.':currencyValues.length?'Currency inferred from explicit currency codes in monetary field names.':'No reliable source currency field or explicit currency code was established; monetary values remain unlabelled.'},rowGrain};
}
||raw==='AU
 if(/^EUROS?$/.test(compact)||raw==='€')return 'EUR';
 if(/^(BRITISH|UK)POUNDS?(STERLING)?$|^POUNDSTERLING$/.test(compact)||raw==='£')return 'GBP';
 if(/^JAPANESEYEN$/.test(compact)||raw==='¥'&&/JAPAN|JPY/i.test(value))return 'JPY';
 if(/^CANADIANDOLLARS?$/.test(compact))return 'CAD';
 if(/^AUSTRALIANDOLLARS?$/.test(compact))return 'AUD';
 if(/^NEWZEALANDDOLLARS?$/.test(compact))return 'NZD';
 if(/^SWISSFRANCS?$/.test(compact))return 'CHF';
 if(/^(CHINESEYUAN|RENMINBI)$/.test(compact))return 'CNY';
 if(/^INDIANRUPEES?$/.test(compact)||raw==='₹')return 'INR';
 if(/^SINGAPOREDOLLARS?$/.test(compact))return 'SGD';
 if(/^HONGKONGDOLLARS?$/.test(compact))return 'HKD';
 if(/^SOUTHKOREANWON$/.test(compact)||raw==='₩')return 'KRW';
 return null;
}

/** Domain-specific interpretation of the prepared Marketing version; it never changes Studio's data. */
export function interpretMarketing(data:DashboardPreparedData,overrides:Record<string,MarketingConcept>={}):MarketingInterpretation{
 const sourceApiVersions=[...new Set(data.rows.map(row=>typeof row.source_api_version==='string'?row.source_api_version.trim():'' ).filter(Boolean))];
 const hasGoogleAds=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^google-ads-/i.test(row.source_api_version));
 const hasGa4=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^analytics-data-/i.test(row.source_api_version));
 const sourceProvider:MarketingInterpretation['sourceMetadata']['provider']=hasGoogleAds&&!hasGa4?'GOOGLE_ADS':hasGa4&&!hasGoogleAds?'GOOGLE_ANALYTICS':'UNKNOWN';
 const sourceColumns=new Set(data.columns.map(column=>column.name));
 const sourceTimezones=[...new Set(data.rows.map(row=>typeof row.source_timezone==='string'?row.source_timezone.trim():'' ).filter(Boolean))];
 const validSourceTimezone=(zone:string)=>{try{new Intl.DateTimeFormat('en-US',{timeZone:zone}).format();return true;}catch{return false;}};
 const sourceTimezone=sourceTimezones.length===1&&validSourceTimezone(sourceTimezones[0])?sourceTimezones[0]:null;
 const sourceOverrides:Record<string,MarketingConcept>={};
 if(sourceProvider==='GOOGLE_ADS'){if(sourceColumns.has('marketing_spend_major'))sourceOverrides.marketing_spend_major='MARKETING_SPEND';if(sourceColumns.has('source_reported_conversions'))sourceOverrides.source_reported_conversions='MARKETING_CONVERSIONS';if(sourceColumns.has('source_reported_conversion_value_major'))sourceOverrides.source_reported_conversion_value_major='ATTRIBUTED_REVENUE';}
 if(sourceProvider==='GOOGLE_ANALYTICS'&&sourceColumns.has('campaign_id')&&sourceColumns.has('source_medium')){if(sourceColumns.has('ga4_total_revenue_major'))sourceOverrides.ga4_total_revenue_major='ATTRIBUTED_REVENUE';if(sourceColumns.has('source_reported_purchases'))sourceOverrides.source_reported_purchases='MARKETING_CONVERSIONS';}
 const effectiveOverrides={...sourceOverrides,...overrides};
 const recognizedFields=identifyMarketingFields(data,effectiveOverrides),schema=inferMarketingSchema(data,recognizedFields,effectiveOverrides),fields=schema.fields,warnings=[...schema.warnings];
 const byConcept=new Map<string,typeof fields>();
 for(const field of fields){const list=byConcept.get(field.concept)??[];list.push(field);byConcept.set(field.concept,list);}
 const confirmedMappings:MarketingInterpretation['confirmedMappings']=[];
 const explicitlyMappedConcepts=new Set(fields.filter(field=>Object.hasOwn(overrides,field.name)).map(field=>field.concept));
 for(const field of fields){
  const canonical=canonicalConcept(field.concept);
  if(!canonical||field.confidence<MARKETING_AUTO_MAPPING_CONFIDENCE||schema.ambiguousFields.includes(field.name))continue;
  if(Object.hasOwn(overrides,field.name)){
   confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
   continue;
  }
  if(explicitlyMappedConcepts.has(field.concept))continue;
  if(numericConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='number'&&Number.isFinite(row[field.name])))continue;
  if(dateConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(String(row[field.name]))&&!Number.isNaN(Date.parse(String(row[field.name])))))continue;
  if(['CUSTOMER','IDENTIFIER','ORDER','INVOICE','LINE_ITEM','PRODUCT','CHANNEL','CATEGORY','SUBCATEGORY','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','SALES_REPRESENTATIVE','SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED'].includes(field.concept)&&!field.complete)continue;
  if(field.concept==='IDENTIFIER'&&!field.unique)continue;
  const peers=byConcept.get(field.concept)??[];
  if(field.concept==='MARKETING_CONVERSIONS'){
   const attributed=(candidate:typeof field)=>/attribut|source[_\s-]*reported[_\s-]*(?:conversions|purchases)/i.test(candidate.name)||sourceProvider==='GOOGLE_ADS'&&candidate.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&candidate.name==='source_reported_purchases';
   if(peers.filter(candidate=>attributed(candidate)===attributed(field)).length!==1)continue;
  }else if(peers.length!==1)continue;
  confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
 }
 const recognized=new Set(confirmedMappings.map(mapping=>mapping.sourceField));
 const revenueField=fields.find(field=>field.concept==='ATTRIBUTED_REVENUE'&&recognized.has(field.name))?.name??null;
 const conversionField=fields.find(field=>field.concept==='MARKETING_CONVERSIONS'&&recognized.has(field.name)&&(/attribut|attribution/i.test(field.name)||sourceProvider==='GOOGLE_ADS'&&field.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&field.name==='source_reported_purchases'))?.name??null;
 const grossRevenueFields=fields.filter(field=>field.concept==='PRE_DISCOUNT_SALES'&&recognized.has(field.name));
 const netRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bnet\b/.test(marketingName(field.name)));
 const reportedRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name));
 const explicitlyGrossRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bgross\b/.test(marketingName(field.name)));
 const grossField=grossRevenueFields.length===1?grossRevenueFields[0].name:grossRevenueFields.length===0&&explicitlyGrossRevenueFields.length===1?explicitlyGrossRevenueFields[0].name:null;
 const netField=netRevenueFields.length===1?netRevenueFields[0].name:null;
 const reportedField=reportedRevenueFields.length===1?reportedRevenueFields[0].name:reportedRevenueFields.length===0&&grossField?grossField:null;
 const adjustmentFields=fields.filter(field=>['REFUND','DISCOUNT'].includes(field.concept)&&recognized.has(field.name)).map(field=>field.name);
 const rowNumber=(row:DashboardRow,field:string|null)=>field&&typeof row[field]==='number'&&Number.isFinite(row[field])?row[field] as number:null;
 const adjustmentFactors=new Map<string,number>();
 const adjustmentsComplete=adjustmentFields.length>0&&data.rows.length>0&&adjustmentFields.every(field=>{
  const values=data.rows.map(row=>rowNumber(row,field));
  const complete=values.every((value):value is number=>value!==null);
  if(complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0)))adjustmentFactors.set(field,values.every(value=>value<=0)?1:-1);
  return complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0));
 });
 const closeRevenue=(left:number,right:number)=>Math.abs(left-right)<=Math.max(0.01,Math.max(Math.abs(left),Math.abs(right))*0.000001);
 const matchesRevenue=(expected:(row:DashboardRow)=>number|null)=>Boolean(reportedField&&data.rows.length&&data.rows.every(row=>{const actual=rowNumber(row,reportedField),value=expected(row);return actual!==null&&value!==null&&closeRevenue(actual,value);}));
 const grossMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&matchesRevenue(row=>rowNumber(row,grossField)));
 const netMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&adjustmentsComplete&&matchesRevenue(row=>{
  const gross=rowNumber(row,grossField);if(gross===null)return null;
  return gross+adjustmentFields.reduce((total,field)=>total+(rowNumber(row,field)??0)*(adjustmentFactors.get(field)??0),0);
 }));
 const revenueBasis:MarketingInterpretation['revenueBasis']={
  reportedField,basis:netField&&reportedField===netField?'NET':grossField&&reportedField===grossField?'GROSS':netMatches?'NET':grossMatches?'GROSS':'UNKNOWN',
  grossField,netField,adjustmentFields,
  evidence:netField&&reportedField===netField?'The reported revenue field is explicitly named as net revenue/sales.':grossField&&reportedField===grossField?'The reported revenue field is explicitly identified as gross/pre-adjustment sales.':netMatches?'Reported revenue reconciles row by row to gross sales less the separately recorded refunds/discounts.':grossMatches?'Reported revenue reconciles row by row to the identified gross sales field.':'The reported revenue basis is not explicit or cannot be reconciled from complete row-level evidence. It remains reported revenue without assuming gross or net treatment.'
 };
  const acquisitionEntityCandidates=fields.filter(field=>field.concept==='CUSTOMER'&&field.complete);
  const acquisitionEntityMappings=acquisitionEntityCandidates.filter(field=>recognized.has(field.name));
  const acquisitionEntityField=acquisitionEntityMappings.length===1?acquisitionEntityMappings[0].name:null;
  const acquisitionCandidates=fields.filter(field=>field.concept==='MARKETING_ACQUISITIONS');
  const acquisitionFields=acquisitionCandidates.filter(field=>recognized.has(field.name));
  const acquisitionField=acquisitionFields.length===1?acquisitionFields[0].name:null;
  const acquisitionOverlapRows=acquisitionEntityField?data.rows.length-new Set(data.rows.map(row=>String(row[acquisitionEntityField]))).size:0;
  const acquisitionSourceAttributed=Boolean(acquisitionField&&/attribut|source reported/i.test(marketingName(acquisitionField)));
  const acquisitionPopulation:MarketingInterpretation['acquisitionPopulation']={entityField:acquisitionEntityField,acquisitionField,sourceAttributed:acquisitionSourceAttributed,status:acquisitionFields.length>1||acquisitionCandidates.length>1&&acquisitionFields.length===0||acquisitionEntityMappings.length>1||acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length===0||acquisitionOverlapRows>0||Boolean(acquisitionField&&!acquisitionSourceAttributed)?'AMBIGUOUS':!acquisitionField?'NO_ACQUISITION_FIELD':!acquisitionEntityField?'NO_ENTITY_ID':'SAFE',overlapRows:acquisitionOverlapRows,evidence:acquisitionCandidates.length>1&&acquisitionFields.length!==1?'Multiple acquisition-count fields compete; no unique acquisition measure is selected.':acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length!==1?'Multiple customer identity fields compete; no unique acquisition population is selected.':!acquisitionField?'No explicit new-customer/acquisition-count field was established; customer identity alone does not establish new acquisitions.':!acquisitionEntityField?'Acquisition field '+acquisitionField+' is present, but no single complete customer identifier establishes unique customers.':acquisitionOverlapRows?acquisitionOverlapRows+' rows share a customer identifier; acquisition values are not treated as unique new customers.':!acquisitionSourceAttributed?'An acquisition field and unique customer identifier were found, but source attribution is not explicit; no attributed-new-customer claim is made.':'A source-attributed acquisition field and a unique customer identifier were established.'};
  const sourceMetadataEvidence=sourceProvider==='GOOGLE_ADS'?['Google Ads source API metadata identifies its conversion and conversion-value fields as source-reported advertising outcomes.']:sourceProvider==='GOOGLE_ANALYTICS'?['GA4 source API metadata and session campaign/source-medium dimensions identify source-reported purchase and revenue measures.']:[];
 const attributionEvidence=[...(revenueField?['Source field '+revenueField+' is explicitly source-reported as attributed revenue.']:[]),...(conversionField?['Source field '+conversionField+' is explicitly source-reported as attributed conversions.']:[]),...sourceMetadataEvidence];
 const sourceReported=Boolean(revenueField||conversionField);
 const spendCandidates=fields.filter(field=>field.concept==='MARKETING_SPEND');
 const spendMappings=spendCandidates.filter(field=>recognized.has(field.name));
 const spendField=spendMappings.length===1?spendMappings[0].name:null;
 const campaignField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name))?.name??null;
 const dateField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name))?.name??null;
 const channelField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name))?.name??null;
 const conversionIdField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&recognized.has(field.name))?.name??null;
 let deduplicatedGroups=0,spendStatus:MarketingInterpretation['spendAggregation']['status']=spendMappings.length>1||spendCandidates.length>1&&spendMappings.length===0?'AMBIGUOUS':spendField?'SAFE':'NOT_PRESENT';
 const spendEvidence:string[]=spendCandidates.length>1&&spendMappings.length!==1?['Multiple source spend fields compete; no spend measure is selected automatically.']:spendCandidates.length===1&&!spendField?['A spend-like field was identified but did not meet the automatic evidence threshold; its aggregation is not assumed.']:[];
 if(spendField){
  const groups=new Map<string,{rows:{amount:number;conversionId:string|null}[] }>();
  const unkeyedSpend:number[]=[];
  if(campaignField&&dateField)for(const row of data.rows){
   const amount=row[spendField],campaign=row[campaignField],date=row[dateField];
   if(typeof amount!=='number'||!Number.isFinite(amount))continue;
   if(!present(campaign)||!present(date)||channelField&&!present(row[channelField])){unkeyedSpend.push(amount);continue;}
   const key=JSON.stringify([campaign,date,channelField?row[channelField]:null]),group=groups.get(key)??{rows:[]};
   group.rows.push({amount,conversionId:conversionIdField&&present(row[conversionIdField])?String(row[conversionIdField]):null});groups.set(key,group);
  }else for(const row of data.rows){const amount=row[spendField];if(typeof amount==='number'&&Number.isFinite(amount))unkeyedSpend.push(amount);}
  const repeated=[...groups.values()].flatMap(group=>{
   const buckets=new Map<number,{rows:{amount:number;conversionId:string|null}[]}>();
   for(const row of group.rows)buckets.set(row.amount,{rows:[...(buckets.get(row.amount)?.rows??[]),row]});
   return [...buckets.values()].filter(bucket=>bucket.rows.length>1);
  });
  const unkeyedCounts=new Map<number,number>();for(const value of unkeyedSpend)unkeyedCounts.set(value,(unkeyedCounts.get(value)??0)+1);
  const repeatedUnkeyed=[...unkeyedCounts.values()].some(count=>count>1);
  if(repeated.length||repeatedUnkeyed){
   const safe=!repeatedUnkeyed&&Boolean(conversionIdField)&&repeated.every(bucket=>bucket.rows.every(row=>row.conversionId!==null)&&new Set(bucket.rows.map(row=>row.conversionId)).size===bucket.rows.length);
   if(safe){spendStatus='DEDUPLICATED';deduplicatedGroups=repeated.length;spendEvidence.push('Repeated spend values were identified within campaign/date groups, including groups that also contain other spend amounts. Every repeated-value group has a distinct conversion/event identifier per row, supporting one spend record repeated across conversion rows.');}
   else{spendStatus='AMBIGUOUS';spendEvidence.push('Repeated spend values were found, but conversion/event identifiers do not establish which values represent one spend record. No rows are silently discarded.');}
  }
 }
 const currencyCandidates=fields.filter(field=>field.concept==='CURRENCY');
 const currencyField=currencyCandidates.length===1&&recognized.has(currencyCandidates[0].name)?currencyCandidates[0].name:null;
 const currencyAmbiguous=!currencyField&&currencyCandidates.length>0;
 const monetaryConcepts=['MARKETING_SPEND','ATTRIBUTED_REVENUE','REVENUE','COST'];
 const explicitCurrencyCodes=[...new Set(fields.filter(field=>monetaryConcepts.includes(field.concept)&&recognized.has(field.name)).flatMap(field=>[...field.name.toUpperCase().matchAll(/(?:^|[^A-Z])(USD|EUR|GBP|JPY|CAD|AUD|NZD|CHF|CNY|INR|SGD|HKD|KRW|SEK|NOK|DKK|PLN|BRL|MXN|ZAR|AED|SAR|TRY|THB|IDR|MYR|PHP|VND|ILS|TWD)(?=$|[^A-Z])/g)].map(match=>match[1])))];
 const rowCurrencyRawValues=currencyField?[...new Set(data.rows.map(row=>String(row[currencyField]??'').trim()).filter(Boolean))]:[];
 const rowCurrencyValues=[...new Set(rowCurrencyRawValues.map(normalizeMarketingCurrency).filter((value):value is string=>Boolean(value)))];
 const rowCurrencyUnrecognized=rowCurrencyRawValues.some(value=>!normalizeMarketingCurrency(value));
 const currencyConflict=Boolean(currencyField&&explicitCurrencyCodes.length&&(explicitCurrencyCodes.length!==1||rowCurrencyValues.some(value=>value!==explicitCurrencyCodes[0])));
 const currencyValues=currencyField?[...new Set([...rowCurrencyValues,...explicitCurrencyCodes])]:explicitCurrencyCodes;
 const currencyMode:MarketingInterpretation['currency']['mode']=currencyAmbiguous||currencyConflict||rowCurrencyUnrecognized||currencyValues.length>1?'MULTI':currencyValues.length===1?'SINGLE':'UNSPECIFIED';
 const conversionGrainField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&field.unique&&recognized.has(field.name));
 const campaignGrainField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name));
 const dateGrainField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name));
 const channelGrainField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name));
 const campaignDateChannelUnique=Boolean(campaignGrainField&&dateGrainField&&channelGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name],row[channelGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])&&present(row[channelGrainField.name])));
 const campaignDateUnique=Boolean(campaignGrainField&&dateGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])));
 const rowGrain:MarketingInterpretation['rowGrain']=conversionGrainField?{level:'CONVERSION',keyFields:[conversionGrainField.name],evidence:'A complete unique conversion/event identifier establishes conversion-level records.'}:campaignDateUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name],evidence:'Campaign and date form a complete unique key across prepared rows.'}:campaignDateChannelUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name,channelGrainField!.name],evidence:'Campaign, date and source channel form a complete unique key across prepared rows.'}:campaignGrainField?.unique?{level:'CAMPAIGN',keyFields:[campaignGrainField.name],evidence:'Campaign identifier is complete and unique across prepared rows.'}:schema.grainKeys[0]?{level:'RECORD',keyFields:schema.grainKeys[0].fields,evidence:schema.grainKeys[0].evidence}:{level:'UNKNOWN',keyFields:[],evidence:'No complete unique Marketing record key was established.'};
 const ambiguousFields=[...new Set([...schema.ambiguousFields,...fields.filter(field=>field.concept!=='UNKNOWN'&&!recognized.has(field.name)&&!overrides[field.name]).map(field=>field.name)])];
 if(ambiguousFields.length)warnings.push('Some candidate fields remain unconfirmed because their meaning, data type, or uniqueness is ambiguous.');
  if(revenueBasis.basis==='UNKNOWN'&&reportedField)warnings.push(revenueBasis.evidence);
  if(acquisitionPopulation.status!=='SAFE')warnings.push(acquisitionPopulation.evidence);
 return {version:1,fields,profiles:schema.profiles,confirmedMappings,ambiguousFields,dateCandidates:schema.dateCandidates,warnings:[...new Set(warnings)],relationships:schema.relationships,grainKeys:schema.grainKeys,
  sourceMetadata:{provider:sourceProvider,apiVersions:sourceApiVersions,timezone:sourceTimezone,evidence:[...(sourceMetadataEvidence.length?sourceMetadataEvidence:['No recognized Marketing connector API metadata was present in the prepared rows.']),...(sourceTimezone?['Reporting timezone inferred from source metadata: '+sourceTimezone+'.']:sourceTimezones.length>1?['Multiple source timezones were found; no single reporting timezone was assumed.']:[])]},
  attribution:{sourceReported,revenueField,conversionField,evidence:attributionEvidence.length?attributionEvidence:['No explicit source-attribution field was established; campaign/channel co-occurrence is not attribution evidence.']},
   revenueBasis,acquisitionPopulation,
  spendAggregation:{status:spendStatus,field:spendField,campaignField,dateField,channelField,conversionField:conversionIdField,deduplicatedGroups,evidence:spendEvidence},
  currency:{field:currencyField,values:currencyValues,mode:currencyMode,conflict:currencyConflict,evidence:currencyConflict?'Currency values in '+currencyField+' conflict with explicit currency codes embedded in monetary source-field names or include unrecognized currency values; incompatible monetary units are not combined.':rowCurrencyUnrecognized?'Some values in '+currencyField+' do not identify an unambiguous currency. Recognized currency groups remain separate; unidentified groups are withheld from monetary calculations.':currencyField&&rowCurrencyValues.length?'Currency values were normalized from '+currencyField+' and checked against explicit monetary-field currency codes; separate currency values remain separate groups.':currencyAmbiguous?'Currency field mapping is ambiguous; monetary measures are not combined across an unresolved currency field.':currencyValues.length?'Currency inferred from explicit currency codes in monetary field names.':'No reliable source currency field or explicit currency code was established; monetary values remain unlabelled.'},rowGrain};
}
)return 'AUD';
 if(raw==='NZ
 if(/^EUROS?$/.test(compact)||raw==='€')return 'EUR';
 if(/^(BRITISH|UK)POUNDS?(STERLING)?$|^POUNDSTERLING$/.test(compact)||raw==='£')return 'GBP';
 if(/^JAPANESEYEN$/.test(compact)||raw==='¥'&&/JAPAN|JPY/i.test(value))return 'JPY';
 if(/^CANADIANDOLLARS?$/.test(compact))return 'CAD';
 if(/^AUSTRALIANDOLLARS?$/.test(compact))return 'AUD';
 if(/^NEWZEALANDDOLLARS?$/.test(compact))return 'NZD';
 if(/^SWISSFRANCS?$/.test(compact))return 'CHF';
 if(/^(CHINESEYUAN|RENMINBI)$/.test(compact))return 'CNY';
 if(/^INDIANRUPEES?$/.test(compact)||raw==='₹')return 'INR';
 if(/^SINGAPOREDOLLARS?$/.test(compact))return 'SGD';
 if(/^HONGKONGDOLLARS?$/.test(compact))return 'HKD';
 if(/^SOUTHKOREANWON$/.test(compact)||raw==='₩')return 'KRW';
 return null;
}

/** Domain-specific interpretation of the prepared Marketing version; it never changes Studio's data. */
export function interpretMarketing(data:DashboardPreparedData,overrides:Record<string,MarketingConcept>={}):MarketingInterpretation{
 const sourceApiVersions=[...new Set(data.rows.map(row=>typeof row.source_api_version==='string'?row.source_api_version.trim():'' ).filter(Boolean))];
 const hasGoogleAds=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^google-ads-/i.test(row.source_api_version));
 const hasGa4=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^analytics-data-/i.test(row.source_api_version));
 const sourceProvider:MarketingInterpretation['sourceMetadata']['provider']=hasGoogleAds&&!hasGa4?'GOOGLE_ADS':hasGa4&&!hasGoogleAds?'GOOGLE_ANALYTICS':'UNKNOWN';
 const sourceColumns=new Set(data.columns.map(column=>column.name));
 const sourceTimezones=[...new Set(data.rows.map(row=>typeof row.source_timezone==='string'?row.source_timezone.trim():'' ).filter(Boolean))];
 const validSourceTimezone=(zone:string)=>{try{new Intl.DateTimeFormat('en-US',{timeZone:zone}).format();return true;}catch{return false;}};
 const sourceTimezone=sourceTimezones.length===1&&validSourceTimezone(sourceTimezones[0])?sourceTimezones[0]:null;
 const sourceOverrides:Record<string,MarketingConcept>={};
 if(sourceProvider==='GOOGLE_ADS'){if(sourceColumns.has('marketing_spend_major'))sourceOverrides.marketing_spend_major='MARKETING_SPEND';if(sourceColumns.has('source_reported_conversions'))sourceOverrides.source_reported_conversions='MARKETING_CONVERSIONS';if(sourceColumns.has('source_reported_conversion_value_major'))sourceOverrides.source_reported_conversion_value_major='ATTRIBUTED_REVENUE';}
 if(sourceProvider==='GOOGLE_ANALYTICS'&&sourceColumns.has('campaign_id')&&sourceColumns.has('source_medium')){if(sourceColumns.has('ga4_total_revenue_major'))sourceOverrides.ga4_total_revenue_major='ATTRIBUTED_REVENUE';if(sourceColumns.has('source_reported_purchases'))sourceOverrides.source_reported_purchases='MARKETING_CONVERSIONS';}
 const effectiveOverrides={...sourceOverrides,...overrides};
 const recognizedFields=identifyMarketingFields(data,effectiveOverrides),schema=inferMarketingSchema(data,recognizedFields,effectiveOverrides),fields=schema.fields,warnings=[...schema.warnings];
 const byConcept=new Map<string,typeof fields>();
 for(const field of fields){const list=byConcept.get(field.concept)??[];list.push(field);byConcept.set(field.concept,list);}
 const confirmedMappings:MarketingInterpretation['confirmedMappings']=[];
 const explicitlyMappedConcepts=new Set(fields.filter(field=>Object.hasOwn(overrides,field.name)).map(field=>field.concept));
 for(const field of fields){
  const canonical=canonicalConcept(field.concept);
  if(!canonical||field.confidence<MARKETING_AUTO_MAPPING_CONFIDENCE||schema.ambiguousFields.includes(field.name))continue;
  if(Object.hasOwn(overrides,field.name)){
   confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
   continue;
  }
  if(explicitlyMappedConcepts.has(field.concept))continue;
  if(numericConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='number'&&Number.isFinite(row[field.name])))continue;
  if(dateConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(String(row[field.name]))&&!Number.isNaN(Date.parse(String(row[field.name])))))continue;
  if(['CUSTOMER','IDENTIFIER','ORDER','INVOICE','LINE_ITEM','PRODUCT','CHANNEL','CATEGORY','SUBCATEGORY','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','SALES_REPRESENTATIVE','SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED'].includes(field.concept)&&!field.complete)continue;
  if(field.concept==='IDENTIFIER'&&!field.unique)continue;
  const peers=byConcept.get(field.concept)??[];
  if(field.concept==='MARKETING_CONVERSIONS'){
   const attributed=(candidate:typeof field)=>/attribut|source[_\s-]*reported[_\s-]*(?:conversions|purchases)/i.test(candidate.name)||sourceProvider==='GOOGLE_ADS'&&candidate.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&candidate.name==='source_reported_purchases';
   if(peers.filter(candidate=>attributed(candidate)===attributed(field)).length!==1)continue;
  }else if(peers.length!==1)continue;
  confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
 }
 const recognized=new Set(confirmedMappings.map(mapping=>mapping.sourceField));
 const revenueField=fields.find(field=>field.concept==='ATTRIBUTED_REVENUE'&&recognized.has(field.name))?.name??null;
 const conversionField=fields.find(field=>field.concept==='MARKETING_CONVERSIONS'&&recognized.has(field.name)&&(/attribut|attribution/i.test(field.name)||sourceProvider==='GOOGLE_ADS'&&field.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&field.name==='source_reported_purchases'))?.name??null;
 const grossRevenueFields=fields.filter(field=>field.concept==='PRE_DISCOUNT_SALES'&&recognized.has(field.name));
 const netRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bnet\b/.test(marketingName(field.name)));
 const reportedRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name));
 const explicitlyGrossRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bgross\b/.test(marketingName(field.name)));
 const grossField=grossRevenueFields.length===1?grossRevenueFields[0].name:grossRevenueFields.length===0&&explicitlyGrossRevenueFields.length===1?explicitlyGrossRevenueFields[0].name:null;
 const netField=netRevenueFields.length===1?netRevenueFields[0].name:null;
 const reportedField=reportedRevenueFields.length===1?reportedRevenueFields[0].name:reportedRevenueFields.length===0&&grossField?grossField:null;
 const adjustmentFields=fields.filter(field=>['REFUND','DISCOUNT'].includes(field.concept)&&recognized.has(field.name)).map(field=>field.name);
 const rowNumber=(row:DashboardRow,field:string|null)=>field&&typeof row[field]==='number'&&Number.isFinite(row[field])?row[field] as number:null;
 const adjustmentFactors=new Map<string,number>();
 const adjustmentsComplete=adjustmentFields.length>0&&data.rows.length>0&&adjustmentFields.every(field=>{
  const values=data.rows.map(row=>rowNumber(row,field));
  const complete=values.every((value):value is number=>value!==null);
  if(complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0)))adjustmentFactors.set(field,values.every(value=>value<=0)?1:-1);
  return complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0));
 });
 const closeRevenue=(left:number,right:number)=>Math.abs(left-right)<=Math.max(0.01,Math.max(Math.abs(left),Math.abs(right))*0.000001);
 const matchesRevenue=(expected:(row:DashboardRow)=>number|null)=>Boolean(reportedField&&data.rows.length&&data.rows.every(row=>{const actual=rowNumber(row,reportedField),value=expected(row);return actual!==null&&value!==null&&closeRevenue(actual,value);}));
 const grossMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&matchesRevenue(row=>rowNumber(row,grossField)));
 const netMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&adjustmentsComplete&&matchesRevenue(row=>{
  const gross=rowNumber(row,grossField);if(gross===null)return null;
  return gross+adjustmentFields.reduce((total,field)=>total+(rowNumber(row,field)??0)*(adjustmentFactors.get(field)??0),0);
 }));
 const revenueBasis:MarketingInterpretation['revenueBasis']={
  reportedField,basis:netField&&reportedField===netField?'NET':grossField&&reportedField===grossField?'GROSS':netMatches?'NET':grossMatches?'GROSS':'UNKNOWN',
  grossField,netField,adjustmentFields,
  evidence:netField&&reportedField===netField?'The reported revenue field is explicitly named as net revenue/sales.':grossField&&reportedField===grossField?'The reported revenue field is explicitly identified as gross/pre-adjustment sales.':netMatches?'Reported revenue reconciles row by row to gross sales less the separately recorded refunds/discounts.':grossMatches?'Reported revenue reconciles row by row to the identified gross sales field.':'The reported revenue basis is not explicit or cannot be reconciled from complete row-level evidence. It remains reported revenue without assuming gross or net treatment.'
 };
  const acquisitionEntityCandidates=fields.filter(field=>field.concept==='CUSTOMER'&&field.complete);
  const acquisitionEntityMappings=acquisitionEntityCandidates.filter(field=>recognized.has(field.name));
  const acquisitionEntityField=acquisitionEntityMappings.length===1?acquisitionEntityMappings[0].name:null;
  const acquisitionCandidates=fields.filter(field=>field.concept==='MARKETING_ACQUISITIONS');
  const acquisitionFields=acquisitionCandidates.filter(field=>recognized.has(field.name));
  const acquisitionField=acquisitionFields.length===1?acquisitionFields[0].name:null;
  const acquisitionOverlapRows=acquisitionEntityField?data.rows.length-new Set(data.rows.map(row=>String(row[acquisitionEntityField]))).size:0;
  const acquisitionSourceAttributed=Boolean(acquisitionField&&/attribut|source reported/i.test(marketingName(acquisitionField)));
  const acquisitionPopulation:MarketingInterpretation['acquisitionPopulation']={entityField:acquisitionEntityField,acquisitionField,sourceAttributed:acquisitionSourceAttributed,status:acquisitionFields.length>1||acquisitionCandidates.length>1&&acquisitionFields.length===0||acquisitionEntityMappings.length>1||acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length===0||acquisitionOverlapRows>0||Boolean(acquisitionField&&!acquisitionSourceAttributed)?'AMBIGUOUS':!acquisitionField?'NO_ACQUISITION_FIELD':!acquisitionEntityField?'NO_ENTITY_ID':'SAFE',overlapRows:acquisitionOverlapRows,evidence:acquisitionCandidates.length>1&&acquisitionFields.length!==1?'Multiple acquisition-count fields compete; no unique acquisition measure is selected.':acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length!==1?'Multiple customer identity fields compete; no unique acquisition population is selected.':!acquisitionField?'No explicit new-customer/acquisition-count field was established; customer identity alone does not establish new acquisitions.':!acquisitionEntityField?'Acquisition field '+acquisitionField+' is present, but no single complete customer identifier establishes unique customers.':acquisitionOverlapRows?acquisitionOverlapRows+' rows share a customer identifier; acquisition values are not treated as unique new customers.':!acquisitionSourceAttributed?'An acquisition field and unique customer identifier were found, but source attribution is not explicit; no attributed-new-customer claim is made.':'A source-attributed acquisition field and a unique customer identifier were established.'};
  const sourceMetadataEvidence=sourceProvider==='GOOGLE_ADS'?['Google Ads source API metadata identifies its conversion and conversion-value fields as source-reported advertising outcomes.']:sourceProvider==='GOOGLE_ANALYTICS'?['GA4 source API metadata and session campaign/source-medium dimensions identify source-reported purchase and revenue measures.']:[];
 const attributionEvidence=[...(revenueField?['Source field '+revenueField+' is explicitly source-reported as attributed revenue.']:[]),...(conversionField?['Source field '+conversionField+' is explicitly source-reported as attributed conversions.']:[]),...sourceMetadataEvidence];
 const sourceReported=Boolean(revenueField||conversionField);
 const spendCandidates=fields.filter(field=>field.concept==='MARKETING_SPEND');
 const spendMappings=spendCandidates.filter(field=>recognized.has(field.name));
 const spendField=spendMappings.length===1?spendMappings[0].name:null;
 const campaignField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name))?.name??null;
 const dateField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name))?.name??null;
 const channelField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name))?.name??null;
 const conversionIdField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&recognized.has(field.name))?.name??null;
 let deduplicatedGroups=0,spendStatus:MarketingInterpretation['spendAggregation']['status']=spendMappings.length>1||spendCandidates.length>1&&spendMappings.length===0?'AMBIGUOUS':spendField?'SAFE':'NOT_PRESENT';
 const spendEvidence:string[]=spendCandidates.length>1&&spendMappings.length!==1?['Multiple source spend fields compete; no spend measure is selected automatically.']:spendCandidates.length===1&&!spendField?['A spend-like field was identified but did not meet the automatic evidence threshold; its aggregation is not assumed.']:[];
 if(spendField){
  const groups=new Map<string,{rows:{amount:number;conversionId:string|null}[] }>();
  const unkeyedSpend:number[]=[];
  if(campaignField&&dateField)for(const row of data.rows){
   const amount=row[spendField],campaign=row[campaignField],date=row[dateField];
   if(typeof amount!=='number'||!Number.isFinite(amount))continue;
   if(!present(campaign)||!present(date)||channelField&&!present(row[channelField])){unkeyedSpend.push(amount);continue;}
   const key=JSON.stringify([campaign,date,channelField?row[channelField]:null]),group=groups.get(key)??{rows:[]};
   group.rows.push({amount,conversionId:conversionIdField&&present(row[conversionIdField])?String(row[conversionIdField]):null});groups.set(key,group);
  }else for(const row of data.rows){const amount=row[spendField];if(typeof amount==='number'&&Number.isFinite(amount))unkeyedSpend.push(amount);}
  const repeated=[...groups.values()].flatMap(group=>{
   const buckets=new Map<number,{rows:{amount:number;conversionId:string|null}[]}>();
   for(const row of group.rows)buckets.set(row.amount,{rows:[...(buckets.get(row.amount)?.rows??[]),row]});
   return [...buckets.values()].filter(bucket=>bucket.rows.length>1);
  });
  const unkeyedCounts=new Map<number,number>();for(const value of unkeyedSpend)unkeyedCounts.set(value,(unkeyedCounts.get(value)??0)+1);
  const repeatedUnkeyed=[...unkeyedCounts.values()].some(count=>count>1);
  if(repeated.length||repeatedUnkeyed){
   const safe=!repeatedUnkeyed&&Boolean(conversionIdField)&&repeated.every(bucket=>bucket.rows.every(row=>row.conversionId!==null)&&new Set(bucket.rows.map(row=>row.conversionId)).size===bucket.rows.length);
   if(safe){spendStatus='DEDUPLICATED';deduplicatedGroups=repeated.length;spendEvidence.push('Repeated spend values were identified within campaign/date groups, including groups that also contain other spend amounts. Every repeated-value group has a distinct conversion/event identifier per row, supporting one spend record repeated across conversion rows.');}
   else{spendStatus='AMBIGUOUS';spendEvidence.push('Repeated spend values were found, but conversion/event identifiers do not establish which values represent one spend record. No rows are silently discarded.');}
  }
 }
 const currencyCandidates=fields.filter(field=>field.concept==='CURRENCY');
 const currencyField=currencyCandidates.length===1&&recognized.has(currencyCandidates[0].name)?currencyCandidates[0].name:null;
 const currencyAmbiguous=!currencyField&&currencyCandidates.length>0;
 const monetaryConcepts=['MARKETING_SPEND','ATTRIBUTED_REVENUE','REVENUE','COST'];
 const explicitCurrencyCodes=[...new Set(fields.filter(field=>monetaryConcepts.includes(field.concept)&&recognized.has(field.name)).flatMap(field=>[...field.name.toUpperCase().matchAll(/(?:^|[^A-Z])(USD|EUR|GBP|JPY|CAD|AUD|NZD|CHF|CNY|INR|SGD|HKD|KRW|SEK|NOK|DKK|PLN|BRL|MXN|ZAR|AED|SAR|TRY|THB|IDR|MYR|PHP|VND|ILS|TWD)(?=$|[^A-Z])/g)].map(match=>match[1])))];
 const rowCurrencyRawValues=currencyField?[...new Set(data.rows.map(row=>String(row[currencyField]??'').trim()).filter(Boolean))]:[];
 const rowCurrencyValues=[...new Set(rowCurrencyRawValues.map(normalizeMarketingCurrency).filter((value):value is string=>Boolean(value)))];
 const rowCurrencyUnrecognized=rowCurrencyRawValues.some(value=>!normalizeMarketingCurrency(value));
 const currencyConflict=Boolean(currencyField&&explicitCurrencyCodes.length&&(explicitCurrencyCodes.length!==1||rowCurrencyValues.some(value=>value!==explicitCurrencyCodes[0])));
 const currencyValues=currencyField?[...new Set([...rowCurrencyValues,...explicitCurrencyCodes])]:explicitCurrencyCodes;
 const currencyMode:MarketingInterpretation['currency']['mode']=currencyAmbiguous||currencyConflict||rowCurrencyUnrecognized||currencyValues.length>1?'MULTI':currencyValues.length===1?'SINGLE':'UNSPECIFIED';
 const conversionGrainField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&field.unique&&recognized.has(field.name));
 const campaignGrainField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name));
 const dateGrainField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name));
 const channelGrainField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name));
 const campaignDateChannelUnique=Boolean(campaignGrainField&&dateGrainField&&channelGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name],row[channelGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])&&present(row[channelGrainField.name])));
 const campaignDateUnique=Boolean(campaignGrainField&&dateGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])));
 const rowGrain:MarketingInterpretation['rowGrain']=conversionGrainField?{level:'CONVERSION',keyFields:[conversionGrainField.name],evidence:'A complete unique conversion/event identifier establishes conversion-level records.'}:campaignDateUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name],evidence:'Campaign and date form a complete unique key across prepared rows.'}:campaignDateChannelUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name,channelGrainField!.name],evidence:'Campaign, date and source channel form a complete unique key across prepared rows.'}:campaignGrainField?.unique?{level:'CAMPAIGN',keyFields:[campaignGrainField.name],evidence:'Campaign identifier is complete and unique across prepared rows.'}:schema.grainKeys[0]?{level:'RECORD',keyFields:schema.grainKeys[0].fields,evidence:schema.grainKeys[0].evidence}:{level:'UNKNOWN',keyFields:[],evidence:'No complete unique Marketing record key was established.'};
 const ambiguousFields=[...new Set([...schema.ambiguousFields,...fields.filter(field=>field.concept!=='UNKNOWN'&&!recognized.has(field.name)&&!overrides[field.name]).map(field=>field.name)])];
 if(ambiguousFields.length)warnings.push('Some candidate fields remain unconfirmed because their meaning, data type, or uniqueness is ambiguous.');
  if(revenueBasis.basis==='UNKNOWN'&&reportedField)warnings.push(revenueBasis.evidence);
  if(acquisitionPopulation.status!=='SAFE')warnings.push(acquisitionPopulation.evidence);
 return {version:1,fields,profiles:schema.profiles,confirmedMappings,ambiguousFields,dateCandidates:schema.dateCandidates,warnings:[...new Set(warnings)],relationships:schema.relationships,grainKeys:schema.grainKeys,
  sourceMetadata:{provider:sourceProvider,apiVersions:sourceApiVersions,timezone:sourceTimezone,evidence:[...(sourceMetadataEvidence.length?sourceMetadataEvidence:['No recognized Marketing connector API metadata was present in the prepared rows.']),...(sourceTimezone?['Reporting timezone inferred from source metadata: '+sourceTimezone+'.']:sourceTimezones.length>1?['Multiple source timezones were found; no single reporting timezone was assumed.']:[])]},
  attribution:{sourceReported,revenueField,conversionField,evidence:attributionEvidence.length?attributionEvidence:['No explicit source-attribution field was established; campaign/channel co-occurrence is not attribution evidence.']},
   revenueBasis,acquisitionPopulation,
  spendAggregation:{status:spendStatus,field:spendField,campaignField,dateField,channelField,conversionField:conversionIdField,deduplicatedGroups,evidence:spendEvidence},
  currency:{field:currencyField,values:currencyValues,mode:currencyMode,conflict:currencyConflict,evidence:currencyConflict?'Currency values in '+currencyField+' conflict with explicit currency codes embedded in monetary source-field names or include unrecognized currency values; incompatible monetary units are not combined.':rowCurrencyUnrecognized?'Some values in '+currencyField+' do not identify an unambiguous currency. Recognized currency groups remain separate; unidentified groups are withheld from monetary calculations.':currencyField&&rowCurrencyValues.length?'Currency values were normalized from '+currencyField+' and checked against explicit monetary-field currency codes; separate currency values remain separate groups.':currencyAmbiguous?'Currency field mapping is ambiguous; monetary measures are not combined across an unresolved currency field.':currencyValues.length?'Currency inferred from explicit currency codes in monetary field names.':'No reliable source currency field or explicit currency code was established; monetary values remain unlabelled.'},rowGrain};
}
)return 'NZD';
 if(raw==='HK
 if(/^EUROS?$/.test(compact)||raw==='€')return 'EUR';
 if(/^(BRITISH|UK)POUNDS?(STERLING)?$|^POUNDSTERLING$/.test(compact)||raw==='£')return 'GBP';
 if(/^JAPANESEYEN$/.test(compact)||raw==='¥'&&/JAPAN|JPY/i.test(value))return 'JPY';
 if(/^CANADIANDOLLARS?$/.test(compact))return 'CAD';
 if(/^AUSTRALIANDOLLARS?$/.test(compact))return 'AUD';
 if(/^NEWZEALANDDOLLARS?$/.test(compact))return 'NZD';
 if(/^SWISSFRANCS?$/.test(compact))return 'CHF';
 if(/^(CHINESEYUAN|RENMINBI)$/.test(compact))return 'CNY';
 if(/^INDIANRUPEES?$/.test(compact)||raw==='₹')return 'INR';
 if(/^SINGAPOREDOLLARS?$/.test(compact))return 'SGD';
 if(/^HONGKONGDOLLARS?$/.test(compact))return 'HKD';
 if(/^SOUTHKOREANWON$/.test(compact)||raw==='₩')return 'KRW';
 return null;
}

/** Domain-specific interpretation of the prepared Marketing version; it never changes Studio's data. */
export function interpretMarketing(data:DashboardPreparedData,overrides:Record<string,MarketingConcept>={}):MarketingInterpretation{
 const sourceApiVersions=[...new Set(data.rows.map(row=>typeof row.source_api_version==='string'?row.source_api_version.trim():'' ).filter(Boolean))];
 const hasGoogleAds=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^google-ads-/i.test(row.source_api_version));
 const hasGa4=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^analytics-data-/i.test(row.source_api_version));
 const sourceProvider:MarketingInterpretation['sourceMetadata']['provider']=hasGoogleAds&&!hasGa4?'GOOGLE_ADS':hasGa4&&!hasGoogleAds?'GOOGLE_ANALYTICS':'UNKNOWN';
 const sourceColumns=new Set(data.columns.map(column=>column.name));
 const sourceTimezones=[...new Set(data.rows.map(row=>typeof row.source_timezone==='string'?row.source_timezone.trim():'' ).filter(Boolean))];
 const validSourceTimezone=(zone:string)=>{try{new Intl.DateTimeFormat('en-US',{timeZone:zone}).format();return true;}catch{return false;}};
 const sourceTimezone=sourceTimezones.length===1&&validSourceTimezone(sourceTimezones[0])?sourceTimezones[0]:null;
 const sourceOverrides:Record<string,MarketingConcept>={};
 if(sourceProvider==='GOOGLE_ADS'){if(sourceColumns.has('marketing_spend_major'))sourceOverrides.marketing_spend_major='MARKETING_SPEND';if(sourceColumns.has('source_reported_conversions'))sourceOverrides.source_reported_conversions='MARKETING_CONVERSIONS';if(sourceColumns.has('source_reported_conversion_value_major'))sourceOverrides.source_reported_conversion_value_major='ATTRIBUTED_REVENUE';}
 if(sourceProvider==='GOOGLE_ANALYTICS'&&sourceColumns.has('campaign_id')&&sourceColumns.has('source_medium')){if(sourceColumns.has('ga4_total_revenue_major'))sourceOverrides.ga4_total_revenue_major='ATTRIBUTED_REVENUE';if(sourceColumns.has('source_reported_purchases'))sourceOverrides.source_reported_purchases='MARKETING_CONVERSIONS';}
 const effectiveOverrides={...sourceOverrides,...overrides};
 const recognizedFields=identifyMarketingFields(data,effectiveOverrides),schema=inferMarketingSchema(data,recognizedFields,effectiveOverrides),fields=schema.fields,warnings=[...schema.warnings];
 const byConcept=new Map<string,typeof fields>();
 for(const field of fields){const list=byConcept.get(field.concept)??[];list.push(field);byConcept.set(field.concept,list);}
 const confirmedMappings:MarketingInterpretation['confirmedMappings']=[];
 const explicitlyMappedConcepts=new Set(fields.filter(field=>Object.hasOwn(overrides,field.name)).map(field=>field.concept));
 for(const field of fields){
  const canonical=canonicalConcept(field.concept);
  if(!canonical||field.confidence<MARKETING_AUTO_MAPPING_CONFIDENCE||schema.ambiguousFields.includes(field.name))continue;
  if(Object.hasOwn(overrides,field.name)){
   confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
   continue;
  }
  if(explicitlyMappedConcepts.has(field.concept))continue;
  if(numericConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='number'&&Number.isFinite(row[field.name])))continue;
  if(dateConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(String(row[field.name]))&&!Number.isNaN(Date.parse(String(row[field.name])))))continue;
  if(['CUSTOMER','IDENTIFIER','ORDER','INVOICE','LINE_ITEM','PRODUCT','CHANNEL','CATEGORY','SUBCATEGORY','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','SALES_REPRESENTATIVE','SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED'].includes(field.concept)&&!field.complete)continue;
  if(field.concept==='IDENTIFIER'&&!field.unique)continue;
  const peers=byConcept.get(field.concept)??[];
  if(field.concept==='MARKETING_CONVERSIONS'){
   const attributed=(candidate:typeof field)=>/attribut|source[_\s-]*reported[_\s-]*(?:conversions|purchases)/i.test(candidate.name)||sourceProvider==='GOOGLE_ADS'&&candidate.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&candidate.name==='source_reported_purchases';
   if(peers.filter(candidate=>attributed(candidate)===attributed(field)).length!==1)continue;
  }else if(peers.length!==1)continue;
  confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
 }
 const recognized=new Set(confirmedMappings.map(mapping=>mapping.sourceField));
 const revenueField=fields.find(field=>field.concept==='ATTRIBUTED_REVENUE'&&recognized.has(field.name))?.name??null;
 const conversionField=fields.find(field=>field.concept==='MARKETING_CONVERSIONS'&&recognized.has(field.name)&&(/attribut|attribution/i.test(field.name)||sourceProvider==='GOOGLE_ADS'&&field.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&field.name==='source_reported_purchases'))?.name??null;
 const grossRevenueFields=fields.filter(field=>field.concept==='PRE_DISCOUNT_SALES'&&recognized.has(field.name));
 const netRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bnet\b/.test(marketingName(field.name)));
 const reportedRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name));
 const explicitlyGrossRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bgross\b/.test(marketingName(field.name)));
 const grossField=grossRevenueFields.length===1?grossRevenueFields[0].name:grossRevenueFields.length===0&&explicitlyGrossRevenueFields.length===1?explicitlyGrossRevenueFields[0].name:null;
 const netField=netRevenueFields.length===1?netRevenueFields[0].name:null;
 const reportedField=reportedRevenueFields.length===1?reportedRevenueFields[0].name:reportedRevenueFields.length===0&&grossField?grossField:null;
 const adjustmentFields=fields.filter(field=>['REFUND','DISCOUNT'].includes(field.concept)&&recognized.has(field.name)).map(field=>field.name);
 const rowNumber=(row:DashboardRow,field:string|null)=>field&&typeof row[field]==='number'&&Number.isFinite(row[field])?row[field] as number:null;
 const adjustmentFactors=new Map<string,number>();
 const adjustmentsComplete=adjustmentFields.length>0&&data.rows.length>0&&adjustmentFields.every(field=>{
  const values=data.rows.map(row=>rowNumber(row,field));
  const complete=values.every((value):value is number=>value!==null);
  if(complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0)))adjustmentFactors.set(field,values.every(value=>value<=0)?1:-1);
  return complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0));
 });
 const closeRevenue=(left:number,right:number)=>Math.abs(left-right)<=Math.max(0.01,Math.max(Math.abs(left),Math.abs(right))*0.000001);
 const matchesRevenue=(expected:(row:DashboardRow)=>number|null)=>Boolean(reportedField&&data.rows.length&&data.rows.every(row=>{const actual=rowNumber(row,reportedField),value=expected(row);return actual!==null&&value!==null&&closeRevenue(actual,value);}));
 const grossMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&matchesRevenue(row=>rowNumber(row,grossField)));
 const netMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&adjustmentsComplete&&matchesRevenue(row=>{
  const gross=rowNumber(row,grossField);if(gross===null)return null;
  return gross+adjustmentFields.reduce((total,field)=>total+(rowNumber(row,field)??0)*(adjustmentFactors.get(field)??0),0);
 }));
 const revenueBasis:MarketingInterpretation['revenueBasis']={
  reportedField,basis:netField&&reportedField===netField?'NET':grossField&&reportedField===grossField?'GROSS':netMatches?'NET':grossMatches?'GROSS':'UNKNOWN',
  grossField,netField,adjustmentFields,
  evidence:netField&&reportedField===netField?'The reported revenue field is explicitly named as net revenue/sales.':grossField&&reportedField===grossField?'The reported revenue field is explicitly identified as gross/pre-adjustment sales.':netMatches?'Reported revenue reconciles row by row to gross sales less the separately recorded refunds/discounts.':grossMatches?'Reported revenue reconciles row by row to the identified gross sales field.':'The reported revenue basis is not explicit or cannot be reconciled from complete row-level evidence. It remains reported revenue without assuming gross or net treatment.'
 };
  const acquisitionEntityCandidates=fields.filter(field=>field.concept==='CUSTOMER'&&field.complete);
  const acquisitionEntityMappings=acquisitionEntityCandidates.filter(field=>recognized.has(field.name));
  const acquisitionEntityField=acquisitionEntityMappings.length===1?acquisitionEntityMappings[0].name:null;
  const acquisitionCandidates=fields.filter(field=>field.concept==='MARKETING_ACQUISITIONS');
  const acquisitionFields=acquisitionCandidates.filter(field=>recognized.has(field.name));
  const acquisitionField=acquisitionFields.length===1?acquisitionFields[0].name:null;
  const acquisitionOverlapRows=acquisitionEntityField?data.rows.length-new Set(data.rows.map(row=>String(row[acquisitionEntityField]))).size:0;
  const acquisitionSourceAttributed=Boolean(acquisitionField&&/attribut|source reported/i.test(marketingName(acquisitionField)));
  const acquisitionPopulation:MarketingInterpretation['acquisitionPopulation']={entityField:acquisitionEntityField,acquisitionField,sourceAttributed:acquisitionSourceAttributed,status:acquisitionFields.length>1||acquisitionCandidates.length>1&&acquisitionFields.length===0||acquisitionEntityMappings.length>1||acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length===0||acquisitionOverlapRows>0||Boolean(acquisitionField&&!acquisitionSourceAttributed)?'AMBIGUOUS':!acquisitionField?'NO_ACQUISITION_FIELD':!acquisitionEntityField?'NO_ENTITY_ID':'SAFE',overlapRows:acquisitionOverlapRows,evidence:acquisitionCandidates.length>1&&acquisitionFields.length!==1?'Multiple acquisition-count fields compete; no unique acquisition measure is selected.':acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length!==1?'Multiple customer identity fields compete; no unique acquisition population is selected.':!acquisitionField?'No explicit new-customer/acquisition-count field was established; customer identity alone does not establish new acquisitions.':!acquisitionEntityField?'Acquisition field '+acquisitionField+' is present, but no single complete customer identifier establishes unique customers.':acquisitionOverlapRows?acquisitionOverlapRows+' rows share a customer identifier; acquisition values are not treated as unique new customers.':!acquisitionSourceAttributed?'An acquisition field and unique customer identifier were found, but source attribution is not explicit; no attributed-new-customer claim is made.':'A source-attributed acquisition field and a unique customer identifier were established.'};
  const sourceMetadataEvidence=sourceProvider==='GOOGLE_ADS'?['Google Ads source API metadata identifies its conversion and conversion-value fields as source-reported advertising outcomes.']:sourceProvider==='GOOGLE_ANALYTICS'?['GA4 source API metadata and session campaign/source-medium dimensions identify source-reported purchase and revenue measures.']:[];
 const attributionEvidence=[...(revenueField?['Source field '+revenueField+' is explicitly source-reported as attributed revenue.']:[]),...(conversionField?['Source field '+conversionField+' is explicitly source-reported as attributed conversions.']:[]),...sourceMetadataEvidence];
 const sourceReported=Boolean(revenueField||conversionField);
 const spendCandidates=fields.filter(field=>field.concept==='MARKETING_SPEND');
 const spendMappings=spendCandidates.filter(field=>recognized.has(field.name));
 const spendField=spendMappings.length===1?spendMappings[0].name:null;
 const campaignField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name))?.name??null;
 const dateField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name))?.name??null;
 const channelField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name))?.name??null;
 const conversionIdField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&recognized.has(field.name))?.name??null;
 let deduplicatedGroups=0,spendStatus:MarketingInterpretation['spendAggregation']['status']=spendMappings.length>1||spendCandidates.length>1&&spendMappings.length===0?'AMBIGUOUS':spendField?'SAFE':'NOT_PRESENT';
 const spendEvidence:string[]=spendCandidates.length>1&&spendMappings.length!==1?['Multiple source spend fields compete; no spend measure is selected automatically.']:spendCandidates.length===1&&!spendField?['A spend-like field was identified but did not meet the automatic evidence threshold; its aggregation is not assumed.']:[];
 if(spendField){
  const groups=new Map<string,{rows:{amount:number;conversionId:string|null}[] }>();
  const unkeyedSpend:number[]=[];
  if(campaignField&&dateField)for(const row of data.rows){
   const amount=row[spendField],campaign=row[campaignField],date=row[dateField];
   if(typeof amount!=='number'||!Number.isFinite(amount))continue;
   if(!present(campaign)||!present(date)||channelField&&!present(row[channelField])){unkeyedSpend.push(amount);continue;}
   const key=JSON.stringify([campaign,date,channelField?row[channelField]:null]),group=groups.get(key)??{rows:[]};
   group.rows.push({amount,conversionId:conversionIdField&&present(row[conversionIdField])?String(row[conversionIdField]):null});groups.set(key,group);
  }else for(const row of data.rows){const amount=row[spendField];if(typeof amount==='number'&&Number.isFinite(amount))unkeyedSpend.push(amount);}
  const repeated=[...groups.values()].flatMap(group=>{
   const buckets=new Map<number,{rows:{amount:number;conversionId:string|null}[]}>();
   for(const row of group.rows)buckets.set(row.amount,{rows:[...(buckets.get(row.amount)?.rows??[]),row]});
   return [...buckets.values()].filter(bucket=>bucket.rows.length>1);
  });
  const unkeyedCounts=new Map<number,number>();for(const value of unkeyedSpend)unkeyedCounts.set(value,(unkeyedCounts.get(value)??0)+1);
  const repeatedUnkeyed=[...unkeyedCounts.values()].some(count=>count>1);
  if(repeated.length||repeatedUnkeyed){
   const safe=!repeatedUnkeyed&&Boolean(conversionIdField)&&repeated.every(bucket=>bucket.rows.every(row=>row.conversionId!==null)&&new Set(bucket.rows.map(row=>row.conversionId)).size===bucket.rows.length);
   if(safe){spendStatus='DEDUPLICATED';deduplicatedGroups=repeated.length;spendEvidence.push('Repeated spend values were identified within campaign/date groups, including groups that also contain other spend amounts. Every repeated-value group has a distinct conversion/event identifier per row, supporting one spend record repeated across conversion rows.');}
   else{spendStatus='AMBIGUOUS';spendEvidence.push('Repeated spend values were found, but conversion/event identifiers do not establish which values represent one spend record. No rows are silently discarded.');}
  }
 }
 const currencyCandidates=fields.filter(field=>field.concept==='CURRENCY');
 const currencyField=currencyCandidates.length===1&&recognized.has(currencyCandidates[0].name)?currencyCandidates[0].name:null;
 const currencyAmbiguous=!currencyField&&currencyCandidates.length>0;
 const monetaryConcepts=['MARKETING_SPEND','ATTRIBUTED_REVENUE','REVENUE','COST'];
 const explicitCurrencyCodes=[...new Set(fields.filter(field=>monetaryConcepts.includes(field.concept)&&recognized.has(field.name)).flatMap(field=>[...field.name.toUpperCase().matchAll(/(?:^|[^A-Z])(USD|EUR|GBP|JPY|CAD|AUD|NZD|CHF|CNY|INR|SGD|HKD|KRW|SEK|NOK|DKK|PLN|BRL|MXN|ZAR|AED|SAR|TRY|THB|IDR|MYR|PHP|VND|ILS|TWD)(?=$|[^A-Z])/g)].map(match=>match[1])))];
 const rowCurrencyRawValues=currencyField?[...new Set(data.rows.map(row=>String(row[currencyField]??'').trim()).filter(Boolean))]:[];
 const rowCurrencyValues=[...new Set(rowCurrencyRawValues.map(normalizeMarketingCurrency).filter((value):value is string=>Boolean(value)))];
 const rowCurrencyUnrecognized=rowCurrencyRawValues.some(value=>!normalizeMarketingCurrency(value));
 const currencyConflict=Boolean(currencyField&&explicitCurrencyCodes.length&&(explicitCurrencyCodes.length!==1||rowCurrencyValues.some(value=>value!==explicitCurrencyCodes[0])));
 const currencyValues=currencyField?[...new Set([...rowCurrencyValues,...explicitCurrencyCodes])]:explicitCurrencyCodes;
 const currencyMode:MarketingInterpretation['currency']['mode']=currencyAmbiguous||currencyConflict||rowCurrencyUnrecognized||currencyValues.length>1?'MULTI':currencyValues.length===1?'SINGLE':'UNSPECIFIED';
 const conversionGrainField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&field.unique&&recognized.has(field.name));
 const campaignGrainField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name));
 const dateGrainField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name));
 const channelGrainField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name));
 const campaignDateChannelUnique=Boolean(campaignGrainField&&dateGrainField&&channelGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name],row[channelGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])&&present(row[channelGrainField.name])));
 const campaignDateUnique=Boolean(campaignGrainField&&dateGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])));
 const rowGrain:MarketingInterpretation['rowGrain']=conversionGrainField?{level:'CONVERSION',keyFields:[conversionGrainField.name],evidence:'A complete unique conversion/event identifier establishes conversion-level records.'}:campaignDateUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name],evidence:'Campaign and date form a complete unique key across prepared rows.'}:campaignDateChannelUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name,channelGrainField!.name],evidence:'Campaign, date and source channel form a complete unique key across prepared rows.'}:campaignGrainField?.unique?{level:'CAMPAIGN',keyFields:[campaignGrainField.name],evidence:'Campaign identifier is complete and unique across prepared rows.'}:schema.grainKeys[0]?{level:'RECORD',keyFields:schema.grainKeys[0].fields,evidence:schema.grainKeys[0].evidence}:{level:'UNKNOWN',keyFields:[],evidence:'No complete unique Marketing record key was established.'};
 const ambiguousFields=[...new Set([...schema.ambiguousFields,...fields.filter(field=>field.concept!=='UNKNOWN'&&!recognized.has(field.name)&&!overrides[field.name]).map(field=>field.name)])];
 if(ambiguousFields.length)warnings.push('Some candidate fields remain unconfirmed because their meaning, data type, or uniqueness is ambiguous.');
  if(revenueBasis.basis==='UNKNOWN'&&reportedField)warnings.push(revenueBasis.evidence);
  if(acquisitionPopulation.status!=='SAFE')warnings.push(acquisitionPopulation.evidence);
 return {version:1,fields,profiles:schema.profiles,confirmedMappings,ambiguousFields,dateCandidates:schema.dateCandidates,warnings:[...new Set(warnings)],relationships:schema.relationships,grainKeys:schema.grainKeys,
  sourceMetadata:{provider:sourceProvider,apiVersions:sourceApiVersions,timezone:sourceTimezone,evidence:[...(sourceMetadataEvidence.length?sourceMetadataEvidence:['No recognized Marketing connector API metadata was present in the prepared rows.']),...(sourceTimezone?['Reporting timezone inferred from source metadata: '+sourceTimezone+'.']:sourceTimezones.length>1?['Multiple source timezones were found; no single reporting timezone was assumed.']:[])]},
  attribution:{sourceReported,revenueField,conversionField,evidence:attributionEvidence.length?attributionEvidence:['No explicit source-attribution field was established; campaign/channel co-occurrence is not attribution evidence.']},
   revenueBasis,acquisitionPopulation,
  spendAggregation:{status:spendStatus,field:spendField,campaignField,dateField,channelField,conversionField:conversionIdField,deduplicatedGroups,evidence:spendEvidence},
  currency:{field:currencyField,values:currencyValues,mode:currencyMode,conflict:currencyConflict,evidence:currencyConflict?'Currency values in '+currencyField+' conflict with explicit currency codes embedded in monetary source-field names or include unrecognized currency values; incompatible monetary units are not combined.':rowCurrencyUnrecognized?'Some values in '+currencyField+' do not identify an unambiguous currency. Recognized currency groups remain separate; unidentified groups are withheld from monetary calculations.':currencyField&&rowCurrencyValues.length?'Currency values were normalized from '+currencyField+' and checked against explicit monetary-field currency codes; separate currency values remain separate groups.':currencyAmbiguous?'Currency field mapping is ambiguous; monetary measures are not combined across an unresolved currency field.':currencyValues.length?'Currency inferred from explicit currency codes in monetary field names.':'No reliable source currency field or explicit currency code was established; monetary values remain unlabelled.'},rowGrain};
}
)return 'HKD';
 if(raw==='S
 if(/^EUROS?$/.test(compact)||raw==='€')return 'EUR';
 if(/^(BRITISH|UK)POUNDS?(STERLING)?$|^POUNDSTERLING$/.test(compact)||raw==='£')return 'GBP';
 if(/^JAPANESEYEN$/.test(compact)||raw==='¥'&&/JAPAN|JPY/i.test(value))return 'JPY';
 if(/^CANADIANDOLLARS?$/.test(compact))return 'CAD';
 if(/^AUSTRALIANDOLLARS?$/.test(compact))return 'AUD';
 if(/^NEWZEALANDDOLLARS?$/.test(compact))return 'NZD';
 if(/^SWISSFRANCS?$/.test(compact))return 'CHF';
 if(/^(CHINESEYUAN|RENMINBI)$/.test(compact))return 'CNY';
 if(/^INDIANRUPEES?$/.test(compact)||raw==='₹')return 'INR';
 if(/^SINGAPOREDOLLARS?$/.test(compact))return 'SGD';
 if(/^HONGKONGDOLLARS?$/.test(compact))return 'HKD';
 if(/^SOUTHKOREANWON$/.test(compact)||raw==='₩')return 'KRW';
 return null;
}

/** Domain-specific interpretation of the prepared Marketing version; it never changes Studio's data. */
export function interpretMarketing(data:DashboardPreparedData,overrides:Record<string,MarketingConcept>={}):MarketingInterpretation{
 const sourceApiVersions=[...new Set(data.rows.map(row=>typeof row.source_api_version==='string'?row.source_api_version.trim():'' ).filter(Boolean))];
 const hasGoogleAds=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^google-ads-/i.test(row.source_api_version));
 const hasGa4=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^analytics-data-/i.test(row.source_api_version));
 const sourceProvider:MarketingInterpretation['sourceMetadata']['provider']=hasGoogleAds&&!hasGa4?'GOOGLE_ADS':hasGa4&&!hasGoogleAds?'GOOGLE_ANALYTICS':'UNKNOWN';
 const sourceColumns=new Set(data.columns.map(column=>column.name));
 const sourceTimezones=[...new Set(data.rows.map(row=>typeof row.source_timezone==='string'?row.source_timezone.trim():'' ).filter(Boolean))];
 const validSourceTimezone=(zone:string)=>{try{new Intl.DateTimeFormat('en-US',{timeZone:zone}).format();return true;}catch{return false;}};
 const sourceTimezone=sourceTimezones.length===1&&validSourceTimezone(sourceTimezones[0])?sourceTimezones[0]:null;
 const sourceOverrides:Record<string,MarketingConcept>={};
 if(sourceProvider==='GOOGLE_ADS'){if(sourceColumns.has('marketing_spend_major'))sourceOverrides.marketing_spend_major='MARKETING_SPEND';if(sourceColumns.has('source_reported_conversions'))sourceOverrides.source_reported_conversions='MARKETING_CONVERSIONS';if(sourceColumns.has('source_reported_conversion_value_major'))sourceOverrides.source_reported_conversion_value_major='ATTRIBUTED_REVENUE';}
 if(sourceProvider==='GOOGLE_ANALYTICS'&&sourceColumns.has('campaign_id')&&sourceColumns.has('source_medium')){if(sourceColumns.has('ga4_total_revenue_major'))sourceOverrides.ga4_total_revenue_major='ATTRIBUTED_REVENUE';if(sourceColumns.has('source_reported_purchases'))sourceOverrides.source_reported_purchases='MARKETING_CONVERSIONS';}
 const effectiveOverrides={...sourceOverrides,...overrides};
 const recognizedFields=identifyMarketingFields(data,effectiveOverrides),schema=inferMarketingSchema(data,recognizedFields,effectiveOverrides),fields=schema.fields,warnings=[...schema.warnings];
 const byConcept=new Map<string,typeof fields>();
 for(const field of fields){const list=byConcept.get(field.concept)??[];list.push(field);byConcept.set(field.concept,list);}
 const confirmedMappings:MarketingInterpretation['confirmedMappings']=[];
 const explicitlyMappedConcepts=new Set(fields.filter(field=>Object.hasOwn(overrides,field.name)).map(field=>field.concept));
 for(const field of fields){
  const canonical=canonicalConcept(field.concept);
  if(!canonical||field.confidence<MARKETING_AUTO_MAPPING_CONFIDENCE||schema.ambiguousFields.includes(field.name))continue;
  if(Object.hasOwn(overrides,field.name)){
   confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
   continue;
  }
  if(explicitlyMappedConcepts.has(field.concept))continue;
  if(numericConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='number'&&Number.isFinite(row[field.name])))continue;
  if(dateConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(String(row[field.name]))&&!Number.isNaN(Date.parse(String(row[field.name])))))continue;
  if(['CUSTOMER','IDENTIFIER','ORDER','INVOICE','LINE_ITEM','PRODUCT','CHANNEL','CATEGORY','SUBCATEGORY','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','SALES_REPRESENTATIVE','SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED'].includes(field.concept)&&!field.complete)continue;
  if(field.concept==='IDENTIFIER'&&!field.unique)continue;
  const peers=byConcept.get(field.concept)??[];
  if(field.concept==='MARKETING_CONVERSIONS'){
   const attributed=(candidate:typeof field)=>/attribut|source[_\s-]*reported[_\s-]*(?:conversions|purchases)/i.test(candidate.name)||sourceProvider==='GOOGLE_ADS'&&candidate.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&candidate.name==='source_reported_purchases';
   if(peers.filter(candidate=>attributed(candidate)===attributed(field)).length!==1)continue;
  }else if(peers.length!==1)continue;
  confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
 }
 const recognized=new Set(confirmedMappings.map(mapping=>mapping.sourceField));
 const revenueField=fields.find(field=>field.concept==='ATTRIBUTED_REVENUE'&&recognized.has(field.name))?.name??null;
 const conversionField=fields.find(field=>field.concept==='MARKETING_CONVERSIONS'&&recognized.has(field.name)&&(/attribut|attribution/i.test(field.name)||sourceProvider==='GOOGLE_ADS'&&field.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&field.name==='source_reported_purchases'))?.name??null;
 const grossRevenueFields=fields.filter(field=>field.concept==='PRE_DISCOUNT_SALES'&&recognized.has(field.name));
 const netRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bnet\b/.test(marketingName(field.name)));
 const reportedRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name));
 const explicitlyGrossRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bgross\b/.test(marketingName(field.name)));
 const grossField=grossRevenueFields.length===1?grossRevenueFields[0].name:grossRevenueFields.length===0&&explicitlyGrossRevenueFields.length===1?explicitlyGrossRevenueFields[0].name:null;
 const netField=netRevenueFields.length===1?netRevenueFields[0].name:null;
 const reportedField=reportedRevenueFields.length===1?reportedRevenueFields[0].name:reportedRevenueFields.length===0&&grossField?grossField:null;
 const adjustmentFields=fields.filter(field=>['REFUND','DISCOUNT'].includes(field.concept)&&recognized.has(field.name)).map(field=>field.name);
 const rowNumber=(row:DashboardRow,field:string|null)=>field&&typeof row[field]==='number'&&Number.isFinite(row[field])?row[field] as number:null;
 const adjustmentFactors=new Map<string,number>();
 const adjustmentsComplete=adjustmentFields.length>0&&data.rows.length>0&&adjustmentFields.every(field=>{
  const values=data.rows.map(row=>rowNumber(row,field));
  const complete=values.every((value):value is number=>value!==null);
  if(complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0)))adjustmentFactors.set(field,values.every(value=>value<=0)?1:-1);
  return complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0));
 });
 const closeRevenue=(left:number,right:number)=>Math.abs(left-right)<=Math.max(0.01,Math.max(Math.abs(left),Math.abs(right))*0.000001);
 const matchesRevenue=(expected:(row:DashboardRow)=>number|null)=>Boolean(reportedField&&data.rows.length&&data.rows.every(row=>{const actual=rowNumber(row,reportedField),value=expected(row);return actual!==null&&value!==null&&closeRevenue(actual,value);}));
 const grossMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&matchesRevenue(row=>rowNumber(row,grossField)));
 const netMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&adjustmentsComplete&&matchesRevenue(row=>{
  const gross=rowNumber(row,grossField);if(gross===null)return null;
  return gross+adjustmentFields.reduce((total,field)=>total+(rowNumber(row,field)??0)*(adjustmentFactors.get(field)??0),0);
 }));
 const revenueBasis:MarketingInterpretation['revenueBasis']={
  reportedField,basis:netField&&reportedField===netField?'NET':grossField&&reportedField===grossField?'GROSS':netMatches?'NET':grossMatches?'GROSS':'UNKNOWN',
  grossField,netField,adjustmentFields,
  evidence:netField&&reportedField===netField?'The reported revenue field is explicitly named as net revenue/sales.':grossField&&reportedField===grossField?'The reported revenue field is explicitly identified as gross/pre-adjustment sales.':netMatches?'Reported revenue reconciles row by row to gross sales less the separately recorded refunds/discounts.':grossMatches?'Reported revenue reconciles row by row to the identified gross sales field.':'The reported revenue basis is not explicit or cannot be reconciled from complete row-level evidence. It remains reported revenue without assuming gross or net treatment.'
 };
  const acquisitionEntityCandidates=fields.filter(field=>field.concept==='CUSTOMER'&&field.complete);
  const acquisitionEntityMappings=acquisitionEntityCandidates.filter(field=>recognized.has(field.name));
  const acquisitionEntityField=acquisitionEntityMappings.length===1?acquisitionEntityMappings[0].name:null;
  const acquisitionCandidates=fields.filter(field=>field.concept==='MARKETING_ACQUISITIONS');
  const acquisitionFields=acquisitionCandidates.filter(field=>recognized.has(field.name));
  const acquisitionField=acquisitionFields.length===1?acquisitionFields[0].name:null;
  const acquisitionOverlapRows=acquisitionEntityField?data.rows.length-new Set(data.rows.map(row=>String(row[acquisitionEntityField]))).size:0;
  const acquisitionSourceAttributed=Boolean(acquisitionField&&/attribut|source reported/i.test(marketingName(acquisitionField)));
  const acquisitionPopulation:MarketingInterpretation['acquisitionPopulation']={entityField:acquisitionEntityField,acquisitionField,sourceAttributed:acquisitionSourceAttributed,status:acquisitionFields.length>1||acquisitionCandidates.length>1&&acquisitionFields.length===0||acquisitionEntityMappings.length>1||acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length===0||acquisitionOverlapRows>0||Boolean(acquisitionField&&!acquisitionSourceAttributed)?'AMBIGUOUS':!acquisitionField?'NO_ACQUISITION_FIELD':!acquisitionEntityField?'NO_ENTITY_ID':'SAFE',overlapRows:acquisitionOverlapRows,evidence:acquisitionCandidates.length>1&&acquisitionFields.length!==1?'Multiple acquisition-count fields compete; no unique acquisition measure is selected.':acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length!==1?'Multiple customer identity fields compete; no unique acquisition population is selected.':!acquisitionField?'No explicit new-customer/acquisition-count field was established; customer identity alone does not establish new acquisitions.':!acquisitionEntityField?'Acquisition field '+acquisitionField+' is present, but no single complete customer identifier establishes unique customers.':acquisitionOverlapRows?acquisitionOverlapRows+' rows share a customer identifier; acquisition values are not treated as unique new customers.':!acquisitionSourceAttributed?'An acquisition field and unique customer identifier were found, but source attribution is not explicit; no attributed-new-customer claim is made.':'A source-attributed acquisition field and a unique customer identifier were established.'};
  const sourceMetadataEvidence=sourceProvider==='GOOGLE_ADS'?['Google Ads source API metadata identifies its conversion and conversion-value fields as source-reported advertising outcomes.']:sourceProvider==='GOOGLE_ANALYTICS'?['GA4 source API metadata and session campaign/source-medium dimensions identify source-reported purchase and revenue measures.']:[];
 const attributionEvidence=[...(revenueField?['Source field '+revenueField+' is explicitly source-reported as attributed revenue.']:[]),...(conversionField?['Source field '+conversionField+' is explicitly source-reported as attributed conversions.']:[]),...sourceMetadataEvidence];
 const sourceReported=Boolean(revenueField||conversionField);
 const spendCandidates=fields.filter(field=>field.concept==='MARKETING_SPEND');
 const spendMappings=spendCandidates.filter(field=>recognized.has(field.name));
 const spendField=spendMappings.length===1?spendMappings[0].name:null;
 const campaignField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name))?.name??null;
 const dateField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name))?.name??null;
 const channelField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name))?.name??null;
 const conversionIdField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&recognized.has(field.name))?.name??null;
 let deduplicatedGroups=0,spendStatus:MarketingInterpretation['spendAggregation']['status']=spendMappings.length>1||spendCandidates.length>1&&spendMappings.length===0?'AMBIGUOUS':spendField?'SAFE':'NOT_PRESENT';
 const spendEvidence:string[]=spendCandidates.length>1&&spendMappings.length!==1?['Multiple source spend fields compete; no spend measure is selected automatically.']:spendCandidates.length===1&&!spendField?['A spend-like field was identified but did not meet the automatic evidence threshold; its aggregation is not assumed.']:[];
 if(spendField){
  const groups=new Map<string,{rows:{amount:number;conversionId:string|null}[] }>();
  const unkeyedSpend:number[]=[];
  if(campaignField&&dateField)for(const row of data.rows){
   const amount=row[spendField],campaign=row[campaignField],date=row[dateField];
   if(typeof amount!=='number'||!Number.isFinite(amount))continue;
   if(!present(campaign)||!present(date)||channelField&&!present(row[channelField])){unkeyedSpend.push(amount);continue;}
   const key=JSON.stringify([campaign,date,channelField?row[channelField]:null]),group=groups.get(key)??{rows:[]};
   group.rows.push({amount,conversionId:conversionIdField&&present(row[conversionIdField])?String(row[conversionIdField]):null});groups.set(key,group);
  }else for(const row of data.rows){const amount=row[spendField];if(typeof amount==='number'&&Number.isFinite(amount))unkeyedSpend.push(amount);}
  const repeated=[...groups.values()].flatMap(group=>{
   const buckets=new Map<number,{rows:{amount:number;conversionId:string|null}[]}>();
   for(const row of group.rows)buckets.set(row.amount,{rows:[...(buckets.get(row.amount)?.rows??[]),row]});
   return [...buckets.values()].filter(bucket=>bucket.rows.length>1);
  });
  const unkeyedCounts=new Map<number,number>();for(const value of unkeyedSpend)unkeyedCounts.set(value,(unkeyedCounts.get(value)??0)+1);
  const repeatedUnkeyed=[...unkeyedCounts.values()].some(count=>count>1);
  if(repeated.length||repeatedUnkeyed){
   const safe=!repeatedUnkeyed&&Boolean(conversionIdField)&&repeated.every(bucket=>bucket.rows.every(row=>row.conversionId!==null)&&new Set(bucket.rows.map(row=>row.conversionId)).size===bucket.rows.length);
   if(safe){spendStatus='DEDUPLICATED';deduplicatedGroups=repeated.length;spendEvidence.push('Repeated spend values were identified within campaign/date groups, including groups that also contain other spend amounts. Every repeated-value group has a distinct conversion/event identifier per row, supporting one spend record repeated across conversion rows.');}
   else{spendStatus='AMBIGUOUS';spendEvidence.push('Repeated spend values were found, but conversion/event identifiers do not establish which values represent one spend record. No rows are silently discarded.');}
  }
 }
 const currencyCandidates=fields.filter(field=>field.concept==='CURRENCY');
 const currencyField=currencyCandidates.length===1&&recognized.has(currencyCandidates[0].name)?currencyCandidates[0].name:null;
 const currencyAmbiguous=!currencyField&&currencyCandidates.length>0;
 const monetaryConcepts=['MARKETING_SPEND','ATTRIBUTED_REVENUE','REVENUE','COST'];
 const explicitCurrencyCodes=[...new Set(fields.filter(field=>monetaryConcepts.includes(field.concept)&&recognized.has(field.name)).flatMap(field=>[...field.name.toUpperCase().matchAll(/(?:^|[^A-Z])(USD|EUR|GBP|JPY|CAD|AUD|NZD|CHF|CNY|INR|SGD|HKD|KRW|SEK|NOK|DKK|PLN|BRL|MXN|ZAR|AED|SAR|TRY|THB|IDR|MYR|PHP|VND|ILS|TWD)(?=$|[^A-Z])/g)].map(match=>match[1])))];
 const rowCurrencyRawValues=currencyField?[...new Set(data.rows.map(row=>String(row[currencyField]??'').trim()).filter(Boolean))]:[];
 const rowCurrencyValues=[...new Set(rowCurrencyRawValues.map(normalizeMarketingCurrency).filter((value):value is string=>Boolean(value)))];
 const rowCurrencyUnrecognized=rowCurrencyRawValues.some(value=>!normalizeMarketingCurrency(value));
 const currencyConflict=Boolean(currencyField&&explicitCurrencyCodes.length&&(explicitCurrencyCodes.length!==1||rowCurrencyValues.some(value=>value!==explicitCurrencyCodes[0])));
 const currencyValues=currencyField?[...new Set([...rowCurrencyValues,...explicitCurrencyCodes])]:explicitCurrencyCodes;
 const currencyMode:MarketingInterpretation['currency']['mode']=currencyAmbiguous||currencyConflict||rowCurrencyUnrecognized||currencyValues.length>1?'MULTI':currencyValues.length===1?'SINGLE':'UNSPECIFIED';
 const conversionGrainField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&field.unique&&recognized.has(field.name));
 const campaignGrainField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name));
 const dateGrainField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name));
 const channelGrainField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name));
 const campaignDateChannelUnique=Boolean(campaignGrainField&&dateGrainField&&channelGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name],row[channelGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])&&present(row[channelGrainField.name])));
 const campaignDateUnique=Boolean(campaignGrainField&&dateGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])));
 const rowGrain:MarketingInterpretation['rowGrain']=conversionGrainField?{level:'CONVERSION',keyFields:[conversionGrainField.name],evidence:'A complete unique conversion/event identifier establishes conversion-level records.'}:campaignDateUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name],evidence:'Campaign and date form a complete unique key across prepared rows.'}:campaignDateChannelUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name,channelGrainField!.name],evidence:'Campaign, date and source channel form a complete unique key across prepared rows.'}:campaignGrainField?.unique?{level:'CAMPAIGN',keyFields:[campaignGrainField.name],evidence:'Campaign identifier is complete and unique across prepared rows.'}:schema.grainKeys[0]?{level:'RECORD',keyFields:schema.grainKeys[0].fields,evidence:schema.grainKeys[0].evidence}:{level:'UNKNOWN',keyFields:[],evidence:'No complete unique Marketing record key was established.'};
 const ambiguousFields=[...new Set([...schema.ambiguousFields,...fields.filter(field=>field.concept!=='UNKNOWN'&&!recognized.has(field.name)&&!overrides[field.name]).map(field=>field.name)])];
 if(ambiguousFields.length)warnings.push('Some candidate fields remain unconfirmed because their meaning, data type, or uniqueness is ambiguous.');
  if(revenueBasis.basis==='UNKNOWN'&&reportedField)warnings.push(revenueBasis.evidence);
  if(acquisitionPopulation.status!=='SAFE')warnings.push(acquisitionPopulation.evidence);
 return {version:1,fields,profiles:schema.profiles,confirmedMappings,ambiguousFields,dateCandidates:schema.dateCandidates,warnings:[...new Set(warnings)],relationships:schema.relationships,grainKeys:schema.grainKeys,
  sourceMetadata:{provider:sourceProvider,apiVersions:sourceApiVersions,timezone:sourceTimezone,evidence:[...(sourceMetadataEvidence.length?sourceMetadataEvidence:['No recognized Marketing connector API metadata was present in the prepared rows.']),...(sourceTimezone?['Reporting timezone inferred from source metadata: '+sourceTimezone+'.']:sourceTimezones.length>1?['Multiple source timezones were found; no single reporting timezone was assumed.']:[])]},
  attribution:{sourceReported,revenueField,conversionField,evidence:attributionEvidence.length?attributionEvidence:['No explicit source-attribution field was established; campaign/channel co-occurrence is not attribution evidence.']},
   revenueBasis,acquisitionPopulation,
  spendAggregation:{status:spendStatus,field:spendField,campaignField,dateField,channelField,conversionField:conversionIdField,deduplicatedGroups,evidence:spendEvidence},
  currency:{field:currencyField,values:currencyValues,mode:currencyMode,conflict:currencyConflict,evidence:currencyConflict?'Currency values in '+currencyField+' conflict with explicit currency codes embedded in monetary source-field names or include unrecognized currency values; incompatible monetary units are not combined.':rowCurrencyUnrecognized?'Some values in '+currencyField+' do not identify an unambiguous currency. Recognized currency groups remain separate; unidentified groups are withheld from monetary calculations.':currencyField&&rowCurrencyValues.length?'Currency values were normalized from '+currencyField+' and checked against explicit monetary-field currency codes; separate currency values remain separate groups.':currencyAmbiguous?'Currency field mapping is ambiguous; monetary measures are not combined across an unresolved currency field.':currencyValues.length?'Currency inferred from explicit currency codes in monetary field names.':'No reliable source currency field or explicit currency code was established; monetary values remain unlabelled.'},rowGrain};
}
)return 'SGD';
 if(/^(US|UNITEDSTATES)DOLLARS?$/.test(compact))return 'USD';
 if(/^EUROS?$/.test(compact)||raw==='€')return 'EUR';
 if(/^(BRITISH|UK)POUNDS?(STERLING)?$|^POUNDSTERLING$/.test(compact)||raw==='£')return 'GBP';
 if(/^JAPANESEYEN$/.test(compact)||raw==='¥'&&/JAPAN|JPY/i.test(value))return 'JPY';
 if(/^CANADIANDOLLARS?$/.test(compact))return 'CAD';
 if(/^AUSTRALIANDOLLARS?$/.test(compact))return 'AUD';
 if(/^NEWZEALANDDOLLARS?$/.test(compact))return 'NZD';
 if(/^SWISSFRANCS?$/.test(compact))return 'CHF';
 if(/^(CHINESEYUAN|RENMINBI)$/.test(compact))return 'CNY';
 if(/^INDIANRUPEES?$/.test(compact)||raw==='₹')return 'INR';
 if(/^SINGAPOREDOLLARS?$/.test(compact))return 'SGD';
 if(/^HONGKONGDOLLARS?$/.test(compact))return 'HKD';
 if(/^SOUTHKOREANWON$/.test(compact)||raw==='₩')return 'KRW';
 return null;
}

/** Domain-specific interpretation of the prepared Marketing version; it never changes Studio's data. */
export function interpretMarketing(data:DashboardPreparedData,overrides:Record<string,MarketingConcept>={}):MarketingInterpretation{
 const sourceApiVersions=[...new Set(data.rows.map(row=>typeof row.source_api_version==='string'?row.source_api_version.trim():'' ).filter(Boolean))];
 const hasGoogleAds=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^google-ads-/i.test(row.source_api_version));
 const hasGa4=data.rows.length>0&&data.rows.every(row=>typeof row.source_api_version==='string'&&/^analytics-data-/i.test(row.source_api_version));
 const sourceProvider:MarketingInterpretation['sourceMetadata']['provider']=hasGoogleAds&&!hasGa4?'GOOGLE_ADS':hasGa4&&!hasGoogleAds?'GOOGLE_ANALYTICS':'UNKNOWN';
 const sourceColumns=new Set(data.columns.map(column=>column.name));
 const sourceTimezones=[...new Set(data.rows.map(row=>typeof row.source_timezone==='string'?row.source_timezone.trim():'' ).filter(Boolean))];
 const validSourceTimezone=(zone:string)=>{try{new Intl.DateTimeFormat('en-US',{timeZone:zone}).format();return true;}catch{return false;}};
 const sourceTimezone=sourceTimezones.length===1&&validSourceTimezone(sourceTimezones[0])?sourceTimezones[0]:null;
 const sourceOverrides:Record<string,MarketingConcept>={};
 if(sourceProvider==='GOOGLE_ADS'){if(sourceColumns.has('marketing_spend_major'))sourceOverrides.marketing_spend_major='MARKETING_SPEND';if(sourceColumns.has('source_reported_conversions'))sourceOverrides.source_reported_conversions='MARKETING_CONVERSIONS';if(sourceColumns.has('source_reported_conversion_value_major'))sourceOverrides.source_reported_conversion_value_major='ATTRIBUTED_REVENUE';}
 if(sourceProvider==='GOOGLE_ANALYTICS'&&sourceColumns.has('campaign_id')&&sourceColumns.has('source_medium')){if(sourceColumns.has('ga4_total_revenue_major'))sourceOverrides.ga4_total_revenue_major='ATTRIBUTED_REVENUE';if(sourceColumns.has('source_reported_purchases'))sourceOverrides.source_reported_purchases='MARKETING_CONVERSIONS';}
 const effectiveOverrides={...sourceOverrides,...overrides};
 const recognizedFields=identifyMarketingFields(data,effectiveOverrides),schema=inferMarketingSchema(data,recognizedFields,effectiveOverrides),fields=schema.fields,warnings=[...schema.warnings];
 const byConcept=new Map<string,typeof fields>();
 for(const field of fields){const list=byConcept.get(field.concept)??[];list.push(field);byConcept.set(field.concept,list);}
 const confirmedMappings:MarketingInterpretation['confirmedMappings']=[];
 const explicitlyMappedConcepts=new Set(fields.filter(field=>Object.hasOwn(overrides,field.name)).map(field=>field.concept));
 for(const field of fields){
  const canonical=canonicalConcept(field.concept);
  if(!canonical||field.confidence<MARKETING_AUTO_MAPPING_CONFIDENCE||schema.ambiguousFields.includes(field.name))continue;
  if(Object.hasOwn(overrides,field.name)){
   confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
   continue;
  }
  if(explicitlyMappedConcepts.has(field.concept))continue;
  if(numericConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='number'&&Number.isFinite(row[field.name])))continue;
  if(dateConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(String(row[field.name]))&&!Number.isNaN(Date.parse(String(row[field.name])))))continue;
  if(['CUSTOMER','IDENTIFIER','ORDER','INVOICE','LINE_ITEM','PRODUCT','CHANNEL','CATEGORY','SUBCATEGORY','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','SALES_REPRESENTATIVE','SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED'].includes(field.concept)&&!field.complete)continue;
  if(field.concept==='IDENTIFIER'&&!field.unique)continue;
  const peers=byConcept.get(field.concept)??[];
  if(field.concept==='MARKETING_CONVERSIONS'){
   const attributed=(candidate:typeof field)=>/attribut|source[_\s-]*reported[_\s-]*(?:conversions|purchases)/i.test(candidate.name)||sourceProvider==='GOOGLE_ADS'&&candidate.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&candidate.name==='source_reported_purchases';
   if(peers.filter(candidate=>attributed(candidate)===attributed(field)).length!==1)continue;
  }else if(peers.length!==1)continue;
  confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
 }
 const recognized=new Set(confirmedMappings.map(mapping=>mapping.sourceField));
 const revenueField=fields.find(field=>field.concept==='ATTRIBUTED_REVENUE'&&recognized.has(field.name))?.name??null;
 const conversionField=fields.find(field=>field.concept==='MARKETING_CONVERSIONS'&&recognized.has(field.name)&&(/attribut|attribution/i.test(field.name)||sourceProvider==='GOOGLE_ADS'&&field.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&field.name==='source_reported_purchases'))?.name??null;
 const grossRevenueFields=fields.filter(field=>field.concept==='PRE_DISCOUNT_SALES'&&recognized.has(field.name));
 const netRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bnet\b/.test(marketingName(field.name)));
 const reportedRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name));
 const explicitlyGrossRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bgross\b/.test(marketingName(field.name)));
 const grossField=grossRevenueFields.length===1?grossRevenueFields[0].name:grossRevenueFields.length===0&&explicitlyGrossRevenueFields.length===1?explicitlyGrossRevenueFields[0].name:null;
 const netField=netRevenueFields.length===1?netRevenueFields[0].name:null;
 const reportedField=reportedRevenueFields.length===1?reportedRevenueFields[0].name:reportedRevenueFields.length===0&&grossField?grossField:null;
 const adjustmentFields=fields.filter(field=>['REFUND','DISCOUNT'].includes(field.concept)&&recognized.has(field.name)).map(field=>field.name);
 const rowNumber=(row:DashboardRow,field:string|null)=>field&&typeof row[field]==='number'&&Number.isFinite(row[field])?row[field] as number:null;
 const adjustmentFactors=new Map<string,number>();
 const adjustmentsComplete=adjustmentFields.length>0&&data.rows.length>0&&adjustmentFields.every(field=>{
  const values=data.rows.map(row=>rowNumber(row,field));
  const complete=values.every((value):value is number=>value!==null);
  if(complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0)))adjustmentFactors.set(field,values.every(value=>value<=0)?1:-1);
  return complete&&(values.every(value=>value>=0)||values.every(value=>value<=0))&&(values.some(value=>value!==0));
 });
 const closeRevenue=(left:number,right:number)=>Math.abs(left-right)<=Math.max(0.01,Math.max(Math.abs(left),Math.abs(right))*0.000001);
 const matchesRevenue=(expected:(row:DashboardRow)=>number|null)=>Boolean(reportedField&&data.rows.length&&data.rows.every(row=>{const actual=rowNumber(row,reportedField),value=expected(row);return actual!==null&&value!==null&&closeRevenue(actual,value);}));
 const grossMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&matchesRevenue(row=>rowNumber(row,grossField)));
 const netMatches=Boolean(schema.grainKeys.some(key=>key.unique)&&grossField&&reportedField&&adjustmentsComplete&&matchesRevenue(row=>{
  const gross=rowNumber(row,grossField);if(gross===null)return null;
  return gross+adjustmentFields.reduce((total,field)=>total+(rowNumber(row,field)??0)*(adjustmentFactors.get(field)??0),0);
 }));
 const revenueBasis:MarketingInterpretation['revenueBasis']={
  reportedField,basis:netField&&reportedField===netField?'NET':grossField&&reportedField===grossField?'GROSS':netMatches?'NET':grossMatches?'GROSS':'UNKNOWN',
  grossField,netField,adjustmentFields,
  evidence:netField&&reportedField===netField?'The reported revenue field is explicitly named as net revenue/sales.':grossField&&reportedField===grossField?'The reported revenue field is explicitly identified as gross/pre-adjustment sales.':netMatches?'Reported revenue reconciles row by row to gross sales less the separately recorded refunds/discounts.':grossMatches?'Reported revenue reconciles row by row to the identified gross sales field.':'The reported revenue basis is not explicit or cannot be reconciled from complete row-level evidence. It remains reported revenue without assuming gross or net treatment.'
 };
  const acquisitionEntityCandidates=fields.filter(field=>field.concept==='CUSTOMER'&&field.complete);
  const acquisitionEntityMappings=acquisitionEntityCandidates.filter(field=>recognized.has(field.name));
  const acquisitionEntityField=acquisitionEntityMappings.length===1?acquisitionEntityMappings[0].name:null;
  const acquisitionCandidates=fields.filter(field=>field.concept==='MARKETING_ACQUISITIONS');
  const acquisitionFields=acquisitionCandidates.filter(field=>recognized.has(field.name));
  const acquisitionField=acquisitionFields.length===1?acquisitionFields[0].name:null;
  const acquisitionOverlapRows=acquisitionEntityField?data.rows.length-new Set(data.rows.map(row=>String(row[acquisitionEntityField]))).size:0;
  const acquisitionSourceAttributed=Boolean(acquisitionField&&/attribut|source reported/i.test(marketingName(acquisitionField)));
  const acquisitionPopulation:MarketingInterpretation['acquisitionPopulation']={entityField:acquisitionEntityField,acquisitionField,sourceAttributed:acquisitionSourceAttributed,status:acquisitionFields.length>1||acquisitionCandidates.length>1&&acquisitionFields.length===0||acquisitionEntityMappings.length>1||acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length===0||acquisitionOverlapRows>0||Boolean(acquisitionField&&!acquisitionSourceAttributed)?'AMBIGUOUS':!acquisitionField?'NO_ACQUISITION_FIELD':!acquisitionEntityField?'NO_ENTITY_ID':'SAFE',overlapRows:acquisitionOverlapRows,evidence:acquisitionCandidates.length>1&&acquisitionFields.length!==1?'Multiple acquisition-count fields compete; no unique acquisition measure is selected.':acquisitionEntityCandidates.length>1&&acquisitionEntityMappings.length!==1?'Multiple customer identity fields compete; no unique acquisition population is selected.':!acquisitionField?'No explicit new-customer/acquisition-count field was established; customer identity alone does not establish new acquisitions.':!acquisitionEntityField?'Acquisition field '+acquisitionField+' is present, but no single complete customer identifier establishes unique customers.':acquisitionOverlapRows?acquisitionOverlapRows+' rows share a customer identifier; acquisition values are not treated as unique new customers.':!acquisitionSourceAttributed?'An acquisition field and unique customer identifier were found, but source attribution is not explicit; no attributed-new-customer claim is made.':'A source-attributed acquisition field and a unique customer identifier were established.'};
  const sourceMetadataEvidence=sourceProvider==='GOOGLE_ADS'?['Google Ads source API metadata identifies its conversion and conversion-value fields as source-reported advertising outcomes.']:sourceProvider==='GOOGLE_ANALYTICS'?['GA4 source API metadata and session campaign/source-medium dimensions identify source-reported purchase and revenue measures.']:[];
 const attributionEvidence=[...(revenueField?['Source field '+revenueField+' is explicitly source-reported as attributed revenue.']:[]),...(conversionField?['Source field '+conversionField+' is explicitly source-reported as attributed conversions.']:[]),...sourceMetadataEvidence];
 const sourceReported=Boolean(revenueField||conversionField);
 const spendCandidates=fields.filter(field=>field.concept==='MARKETING_SPEND');
 const spendMappings=spendCandidates.filter(field=>recognized.has(field.name));
 const spendField=spendMappings.length===1?spendMappings[0].name:null;
 const campaignField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name))?.name??null;
 const dateField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name))?.name??null;
 const channelField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name))?.name??null;
 const conversionIdField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&recognized.has(field.name))?.name??null;
 let deduplicatedGroups=0,spendStatus:MarketingInterpretation['spendAggregation']['status']=spendMappings.length>1||spendCandidates.length>1&&spendMappings.length===0?'AMBIGUOUS':spendField?'SAFE':'NOT_PRESENT';
 const spendEvidence:string[]=spendCandidates.length>1&&spendMappings.length!==1?['Multiple source spend fields compete; no spend measure is selected automatically.']:spendCandidates.length===1&&!spendField?['A spend-like field was identified but did not meet the automatic evidence threshold; its aggregation is not assumed.']:[];
 if(spendField){
  const groups=new Map<string,{rows:{amount:number;conversionId:string|null}[] }>();
  const unkeyedSpend:number[]=[];
  if(campaignField&&dateField)for(const row of data.rows){
   const amount=row[spendField],campaign=row[campaignField],date=row[dateField];
   if(typeof amount!=='number'||!Number.isFinite(amount))continue;
   if(!present(campaign)||!present(date)||channelField&&!present(row[channelField])){unkeyedSpend.push(amount);continue;}
   const key=JSON.stringify([campaign,date,channelField?row[channelField]:null]),group=groups.get(key)??{rows:[]};
   group.rows.push({amount,conversionId:conversionIdField&&present(row[conversionIdField])?String(row[conversionIdField]):null});groups.set(key,group);
  }else for(const row of data.rows){const amount=row[spendField];if(typeof amount==='number'&&Number.isFinite(amount))unkeyedSpend.push(amount);}
  const repeated=[...groups.values()].flatMap(group=>{
   const buckets=new Map<number,{rows:{amount:number;conversionId:string|null}[]}>();
   for(const row of group.rows)buckets.set(row.amount,{rows:[...(buckets.get(row.amount)?.rows??[]),row]});
   return [...buckets.values()].filter(bucket=>bucket.rows.length>1);
  });
  const unkeyedCounts=new Map<number,number>();for(const value of unkeyedSpend)unkeyedCounts.set(value,(unkeyedCounts.get(value)??0)+1);
  const repeatedUnkeyed=[...unkeyedCounts.values()].some(count=>count>1);
  if(repeated.length||repeatedUnkeyed){
   const safe=!repeatedUnkeyed&&Boolean(conversionIdField)&&repeated.every(bucket=>bucket.rows.every(row=>row.conversionId!==null)&&new Set(bucket.rows.map(row=>row.conversionId)).size===bucket.rows.length);
   if(safe){spendStatus='DEDUPLICATED';deduplicatedGroups=repeated.length;spendEvidence.push('Repeated spend values were identified within campaign/date groups, including groups that also contain other spend amounts. Every repeated-value group has a distinct conversion/event identifier per row, supporting one spend record repeated across conversion rows.');}
   else{spendStatus='AMBIGUOUS';spendEvidence.push('Repeated spend values were found, but conversion/event identifiers do not establish which values represent one spend record. No rows are silently discarded.');}
  }
 }
 const currencyCandidates=fields.filter(field=>field.concept==='CURRENCY');
 const currencyField=currencyCandidates.length===1&&recognized.has(currencyCandidates[0].name)?currencyCandidates[0].name:null;
 const currencyAmbiguous=!currencyField&&currencyCandidates.length>0;
 const monetaryConcepts=['MARKETING_SPEND','ATTRIBUTED_REVENUE','REVENUE','COST'];
 const explicitCurrencyCodes=[...new Set(fields.filter(field=>monetaryConcepts.includes(field.concept)&&recognized.has(field.name)).flatMap(field=>[...field.name.toUpperCase().matchAll(/(?:^|[^A-Z])(USD|EUR|GBP|JPY|CAD|AUD|NZD|CHF|CNY|INR|SGD|HKD|KRW|SEK|NOK|DKK|PLN|BRL|MXN|ZAR|AED|SAR|TRY|THB|IDR|MYR|PHP|VND|ILS|TWD)(?=$|[^A-Z])/g)].map(match=>match[1])))];
 const rowCurrencyRawValues=currencyField?[...new Set(data.rows.map(row=>String(row[currencyField]??'').trim()).filter(Boolean))]:[];
 const rowCurrencyValues=[...new Set(rowCurrencyRawValues.map(normalizeMarketingCurrency).filter((value):value is string=>Boolean(value)))];
 const rowCurrencyUnrecognized=rowCurrencyRawValues.some(value=>!normalizeMarketingCurrency(value));
 const currencyConflict=Boolean(currencyField&&explicitCurrencyCodes.length&&(explicitCurrencyCodes.length!==1||rowCurrencyValues.some(value=>value!==explicitCurrencyCodes[0])));
 const currencyValues=currencyField?[...new Set([...rowCurrencyValues,...explicitCurrencyCodes])]:explicitCurrencyCodes;
 const currencyMode:MarketingInterpretation['currency']['mode']=currencyAmbiguous||currencyConflict||rowCurrencyUnrecognized||currencyValues.length>1?'MULTI':currencyValues.length===1?'SINGLE':'UNSPECIFIED';
 const conversionGrainField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&field.unique&&recognized.has(field.name));
 const campaignGrainField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name));
 const dateGrainField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name));
 const channelGrainField=fields.find(field=>field.concept==='CHANNEL'&&recognized.has(field.name));
 const campaignDateChannelUnique=Boolean(campaignGrainField&&dateGrainField&&channelGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name],row[channelGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])&&present(row[channelGrainField.name])));
 const campaignDateUnique=Boolean(campaignGrainField&&dateGrainField&&data.rows.length&&new Set(data.rows.map(row=>JSON.stringify([row[campaignGrainField.name],row[dateGrainField.name]]))).size===data.rows.length&&data.rows.every(row=>present(row[campaignGrainField.name])&&present(row[dateGrainField.name])));
 const rowGrain:MarketingInterpretation['rowGrain']=conversionGrainField?{level:'CONVERSION',keyFields:[conversionGrainField.name],evidence:'A complete unique conversion/event identifier establishes conversion-level records.'}:campaignDateUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name],evidence:'Campaign and date form a complete unique key across prepared rows.'}:campaignDateChannelUnique?{level:'CAMPAIGN_DAY',keyFields:[campaignGrainField!.name,dateGrainField!.name,channelGrainField!.name],evidence:'Campaign, date and source channel form a complete unique key across prepared rows.'}:campaignGrainField?.unique?{level:'CAMPAIGN',keyFields:[campaignGrainField.name],evidence:'Campaign identifier is complete and unique across prepared rows.'}:schema.grainKeys[0]?{level:'RECORD',keyFields:schema.grainKeys[0].fields,evidence:schema.grainKeys[0].evidence}:{level:'UNKNOWN',keyFields:[],evidence:'No complete unique Marketing record key was established.'};
 const ambiguousFields=[...new Set([...schema.ambiguousFields,...fields.filter(field=>field.concept!=='UNKNOWN'&&!recognized.has(field.name)&&!overrides[field.name]).map(field=>field.name)])];
 if(ambiguousFields.length)warnings.push('Some candidate fields remain unconfirmed because their meaning, data type, or uniqueness is ambiguous.');
  if(revenueBasis.basis==='UNKNOWN'&&reportedField)warnings.push(revenueBasis.evidence);
  if(acquisitionPopulation.status!=='SAFE')warnings.push(acquisitionPopulation.evidence);
 return {version:1,fields,profiles:schema.profiles,confirmedMappings,ambiguousFields,dateCandidates:schema.dateCandidates,warnings:[...new Set(warnings)],relationships:schema.relationships,grainKeys:schema.grainKeys,
  sourceMetadata:{provider:sourceProvider,apiVersions:sourceApiVersions,timezone:sourceTimezone,evidence:[...(sourceMetadataEvidence.length?sourceMetadataEvidence:['No recognized Marketing connector API metadata was present in the prepared rows.']),...(sourceTimezone?['Reporting timezone inferred from source metadata: '+sourceTimezone+'.']:sourceTimezones.length>1?['Multiple source timezones were found; no single reporting timezone was assumed.']:[])]},
  attribution:{sourceReported,revenueField,conversionField,evidence:attributionEvidence.length?attributionEvidence:['No explicit source-attribution field was established; campaign/channel co-occurrence is not attribution evidence.']},
   revenueBasis,acquisitionPopulation,
  spendAggregation:{status:spendStatus,field:spendField,campaignField,dateField,channelField,conversionField:conversionIdField,deduplicatedGroups,evidence:spendEvidence},
  currency:{field:currencyField,values:currencyValues,mode:currencyMode,conflict:currencyConflict,evidence:currencyConflict?'Currency values in '+currencyField+' conflict with explicit currency codes embedded in monetary source-field names or include unrecognized currency values; incompatible monetary units are not combined.':rowCurrencyUnrecognized?'Some values in '+currencyField+' do not identify an unambiguous currency. Recognized currency groups remain separate; unidentified groups are withheld from monetary calculations.':currencyField&&rowCurrencyValues.length?'Currency values were normalized from '+currencyField+' and checked against explicit monetary-field currency codes; separate currency values remain separate groups.':currencyAmbiguous?'Currency field mapping is ambiguous; monetary measures are not combined across an unresolved currency field.':currencyValues.length?'Currency inferred from explicit currency codes in monetary field names.':'No reliable source currency field or explicit currency code was established; monetary values remain unlabelled.'},rowGrain};
}
