import type {DashboardPreparedData} from '../ingestion/ingest';
import {MARKETING_AUTO_MAPPING_CONFIDENCE,MARKETING_BASE_FIELD_CONCEPTS,MARKETING_FIELD_CONCEPTS,type MarketingConcept,type MarketingInterpretation} from './contracts';
import {identifyMarketingFields} from './recognition';
import {inferMarketingSchema} from './schema-inference';

const supported=new Set<string>([...MARKETING_BASE_FIELD_CONCEPTS,...MARKETING_FIELD_CONCEPTS,'CAMPAIGN','CURRENCY','IMPRESSIONS','CLICKS','CLICKS_RATE','RATE']);
const numericConcepts=new Set<MarketingConcept>(['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','REVENUE','COST','QUANTITY','IMPRESSIONS','CLICKS','PRE_DISCOUNT_SALES','REFUND_ELIGIBLE_SALES','GROSS_SOLD_QUANTITY','REFUND','RETURN_QUANTITY','DISCOUNT','SALES_OPEN_PIPELINE_VALUE']);
const dateConcepts=new Set<MarketingConcept>(['TIME','SALES_OPPORTUNITY_OPENED','SALES_OPPORTUNITY_CLOSED']);
const canonicalConcept=(concept:MarketingConcept):MarketingConcept|null=>supported.has(concept)?concept:null;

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
 for(const field of fields){
  const canonical=canonicalConcept(field.concept);
  if(!canonical||field.confidence<MARKETING_AUTO_MAPPING_CONFIDENCE||schema.ambiguousFields.includes(field.name))continue;
  if(numericConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='number'&&Number.isFinite(row[field.name])))continue;
  if(dateConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(String(row[field.name]))&&!Number.isNaN(Date.parse(String(row[field.name])))))continue;
  if(['CUSTOMER','IDENTIFIER','ORDER','INVOICE','LINE_ITEM','PRODUCT','CHANNEL','CATEGORY','SUBCATEGORY','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','SALES_REPRESENTATIVE','SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED'].includes(field.concept)&&!field.complete)continue;
  if(field.concept==='IDENTIFIER'&&!field.unique)continue;
  if((byConcept.get(field.concept)?.length??0)!==1)continue;
  confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
 }
 const recognized=new Set(confirmedMappings.map(mapping=>mapping.sourceField));
 const revenueField=fields.find(field=>field.concept==='ATTRIBUTED_REVENUE'&&recognized.has(field.name))?.name??null;
 const conversionField=fields.find(field=>field.concept==='MARKETING_CONVERSIONS'&&recognized.has(field.name)&&(/attribut|attribution/i.test(field.name)||sourceProvider==='GOOGLE_ADS'&&field.name==='source_reported_conversions'||sourceProvider==='GOOGLE_ANALYTICS'&&field.name==='source_reported_purchases'))?.name??null;
 const grossRevenueFields=fields.filter(field=>field.concept==='PRE_DISCOUNT_SALES'&&recognized.has(field.name));
 const netRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name)&&/\bnet\b/.test(marketingName(field.name)));
 const reportedRevenueFields=fields.filter(field=>field.concept==='REVENUE'&&recognized.has(field.name));
 const grossField=grossRevenueFields.length===1?grossRevenueFields[0].name:null;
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
 const grossMatches=Boolean(grossField&&reportedField&&matchesRevenue(row=>rowNumber(row,grossField)));
 const netMatches=Boolean(grossField&&reportedField&&adjustmentsComplete&&matchesRevenue(row=>{
  const gross=rowNumber(row,grossField);if(gross===null)return null;
  return gross+adjustmentFields.reduce((total,field)=>total+(rowNumber(row,field)??0)*(adjustmentFactors.get(field)??0),0);
 }));
 const revenueBasis:MarketingInterpretation['revenueBasis']={
  reportedField,basis:netField&&reportedField===netField?'NET':grossField&&reportedField===grossField?'GROSS':netMatches?'NET':grossMatches?'GROSS':'UNKNOWN',
  grossField,netField,adjustmentFields,
  evidence:netField&&reportedField===netField?'The reported revenue field is explicitly named as net revenue/sales.':grossField&&reportedField===grossField?'The reported revenue field is explicitly identified as gross/pre-adjustment sales.':netMatches?'Reported revenue reconciles row by row to gross sales less the separately recorded refunds/discounts.':grossMatches?'Reported revenue reconciles row by row to the identified gross sales field.':'The reported revenue basis is not explicit or cannot be reconciled from complete row-level evidence. It remains reported revenue without assuming gross or net treatment.'
 };
  const acquisitionEntityCandidates=fields.filter(field=>field.concept==='CUSTOMER'&&recognized.has(field.name)&&field.complete);
  const acquisitionEntityField=acquisitionEntityCandidates.length===1?acquisitionEntityCandidates[0].name:null;
  const acquisitionOverlapRows=acquisitionEntityField?data.rows.length-new Set(data.rows.map(row=>String(row[acquisitionEntityField]))).size:0;
  const acquisitionPopulation:MarketingInterpretation['acquisitionPopulation']={entityField:acquisitionEntityField,status:acquisitionEntityCandidates.length>1?'AMBIGUOUS':!acquisitionEntityField?'NO_ENTITY_ID':acquisitionOverlapRows?'AMBIGUOUS':'SAFE',overlapRows:acquisitionOverlapRows,evidence:acquisitionEntityCandidates.length>1?'Multiple complete customer identity fields compete; acquisition overlap cannot be established safely.':!acquisitionEntityField?'No single complete customer identifier was established. Acquisition values remain source-reported counts; unique customer reach is not inferred.':acquisitionOverlapRows?acquisitionOverlapRows+' rows share an existing customer identifier. Acquisition values are not assumed to represent distinct acquired customers.':'A single complete customer identifier is unique across prepared rows; no repeated-customer overlap was detected.'};
  const sourceMetadataEvidence=sourceProvider==='GOOGLE_ADS'?['Google Ads source API metadata identifies its conversion and conversion-value fields as source-reported advertising outcomes.']:sourceProvider==='GOOGLE_ANALYTICS'?['GA4 source API metadata and session campaign/source-medium dimensions identify source-reported purchase and revenue measures.']:[];
 const attributionEvidence=[...(revenueField?['Source field '+revenueField+' is explicitly source-reported as attributed revenue.']:[]),...(conversionField?['Source field '+conversionField+' is explicitly source-reported as attributed conversions.']:[]),...sourceMetadataEvidence];
 const sourceReported=Boolean(revenueField||conversionField);
 const spendField=fields.find(field=>field.concept==='MARKETING_SPEND'&&recognized.has(field.name))?.name??null;
 const campaignField=fields.find(field=>field.concept==='CAMPAIGN'&&recognized.has(field.name))?.name??null;
 const dateField=fields.find(field=>field.concept==='TIME'&&recognized.has(field.name))?.name??null;
 const conversionIdField=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name)&&recognized.has(field.name))?.name??null;
 let deduplicatedGroups=0,spendStatus:MarketingInterpretation['spendAggregation']['status']=spendField?'SAFE':'NOT_PRESENT';
 const spendEvidence:string[]=[];
 if(spendField){
  const groups=new Map<string,{values:number[];conversionIds:Set<string>;rows:number}>();
  const unkeyedSpend:number[]=[];
  if(campaignField&&dateField)for(const row of data.rows){const amount=row[spendField],campaign=row[campaignField],date=row[dateField];if(typeof amount!=='number'||!Number.isFinite(amount))continue;if(!present(campaign)||!present(date)){unkeyedSpend.push(amount);continue;}const key=JSON.stringify([campaign,date]);const group=groups.get(key)??{values:[],conversionIds:new Set<string>(),rows:0};group.values.push(amount);group.rows++;if(conversionIdField&&present(row[conversionIdField]))group.conversionIds.add(String(row[conversionIdField]));groups.set(key,group);}
  else for(const row of data.rows){const amount=row[spendField];if(typeof amount==='number'&&Number.isFinite(amount))unkeyedSpend.push(amount);}
  const repeated=[...groups.values()].filter(group=>group.rows>1&&group.values.every(value=>value===group.values[0]));
  const unkeyedCounts=new Map<number,number>();for(const value of unkeyedSpend)unkeyedCounts.set(value,(unkeyedCounts.get(value)??0)+1);
  const repeatedUnkeyed=[...unkeyedCounts.values()].some(count=>count>1);
  if(repeated.length||repeatedUnkeyed){const safe=!repeatedUnkeyed&&Boolean(conversionIdField)&&repeated.every(group=>group.conversionIds.size===group.rows);if(safe){spendStatus='DEDUPLICATED';deduplicatedGroups=repeated.length;spendEvidence.push('Identical spend repeats within campaign/date groups with a distinct conversion identifier on every row; each proven spend record is counted once.');}else{spendStatus='AMBIGUOUS';spendEvidence.push('Repeated spend values were found, but campaign/date/conversion evidence does not prove every repeated value represents the same spend record. No rows are silently discarded.');}}
  else spendEvidence.push(campaignField&&dateField?'No identical spend repetition was found within complete campaign/date groups; source spend rows are retained.':'No repeated spend values were found; source spend rows are retained. Campaign/date keys were not both available.');
 }
 const currencyCandidates=fields.filter(field=>field.concept==='CURRENCY');
 const currencyField=currencyCandidates.length===1&&recognized.has(currencyCandidates[0].name)?currencyCandidates[0].name:null;
 const currencyAmbiguous=!currencyField&&currencyCandidates.length>0;
 const currencyValues=currencyField?[...new Set(data.rows.map(row=>String(row[currencyField]??'').trim().toUpperCase()).filter(Boolean))]:[...new Set(fields.filter(field=>['MARKETING_SPEND','ATTRIBUTED_REVENUE','REVENUE','COST'].includes(field.concept)).flatMap(field=>[...field.name.toUpperCase().matchAll(/(?:^|[_\s-])(USD|EUR|GBP|JPY|CAD|AUD|NZD|CHF|CNY|INR|SGD|HKD)(?=$|[_\s-])/g)].map(match=>match[1])))];
 const currencyMode:MarketingInterpretation['currency']['mode']=currencyAmbiguous||currencyValues.length>1?'MULTI':currencyValues.length===1&&/^[A-Z]{3}$/.test(currencyValues[0])?'SINGLE':'UNSPECIFIED';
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
  spendAggregation:{status:spendStatus,field:spendField,campaignField,dateField,conversionField:conversionIdField,deduplicatedGroups,evidence:spendEvidence},
  currency:{field:currencyField,values:currencyValues,mode:currencyMode,evidence:currencyField?'Currency inferred from source field '+currencyField+'.':currencyAmbiguous?'Currency field mapping is ambiguous; monetary measures are not combined across an unresolved currency field.':currencyValues.length?'Currency inferred from explicit currency codes in monetary field names.':'No reliable source currency field or explicit currency code was established; monetary values remain unlabelled.'},rowGrain};
}
