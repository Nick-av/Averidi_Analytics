import {MARKETING_METRIC_DEFINITIONS} from "./metric-definitions";
import type {DashboardRow} from "../ingestion/ingest";
import {dashboardDomainMetricGovernanceVersion} from "../metrics/metric-governance";
import {eligibleMetricMappings,type MetricContext,type MetricOutcome} from "../metrics/metric-engine";
import {projectDashboardBusinessRows} from "../metrics/canonical-metric-rows";
import {marketingMetricRulesSchema,type MarketingMetricRules,type MarketingInterpretation,type MarketingCalculationContract,type MarketingCalculationResult} from "./contracts";
import {normalizeMarketingCurrency} from './interpret';

/** Attribution is used only when source metadata, explicit field semantics or an explicit field correction establishes it.
 * ROI here is revenue-based return on marketing spend, NOT net-profit ROI.
 * Do not mix currencies or infer credit from campaign/channel co-occurrence. */

export type MarketingPolicy=Omit<MarketingMetricRules,'versionId'>;
function calculateMarketingCurrencyGroup(ctx:MetricContext,policy:MarketingPolicy,interpretation:MarketingInterpretation):MetricOutcome[]{
 const projected=projectDashboardBusinessRows(ctx.rows,ctx.mappings);
 // Apply deduplication only with the exact, uniquely confirmed keys used by interpretation.
 const campaignField=interpretation.spendAggregation.campaignField;
 const dateField=interpretation.spendAggregation.dateField;
 const channelField=interpretation.spendAggregation.channelField;
 const spendField=interpretation.spendAggregation.field;
 const spendRows=interpretation.spendAggregation.status==='DEDUPLICATED'&&spendField&&campaignField&&dateField
  ?projected.filter((row,index)=>{if(row[campaignField]===null||row[campaignField]===undefined||row[dateField]===null||row[dateField]===undefined)return true;const key=JSON.stringify([row[campaignField],row[dateField],channelField?row[channelField]:null,row[spendField]]);return projected.findIndex(candidate=>JSON.stringify([candidate[campaignField],candidate[dateField],channelField?candidate[channelField]:null,candidate[spendField]])===key)===index;})
  :projected;
 return MARKETING_METRIC_DEFINITIONS.map(definition=>{
  const concepts=definition.requires.map(concept=>definition.key==='MARKETING_REPORTED_REVENUE'&&concept==='REVENUE'&&eligibleMetricMappings(ctx.mappings,'REVENUE').length===0&&eligibleMetricMappings(ctx.mappings,'PRE_DISCOUNT_SALES').length===1?'PRE_DISCOUNT_SALES':concept);
  const mappings=concepts.map(concept=>{
   const candidates=eligibleMetricMappings(ctx.mappings,concept);
   if(concept!=='MARKETING_CONVERSIONS')return candidates;
   if(definition.key==='ATTRIBUTED_CONVERSIONS')return candidates.filter(mapping=>mapping.sourceField===interpretation.attribution.conversionField);
   const nonAttributed=candidates.filter(mapping=>mapping.sourceField!==interpretation.attribution.conversionField);
   return nonAttributed.length?nonAttributed:candidates.filter(mapping=>mapping.sourceField===interpretation.attribution.conversionField);
  });
  const fields=mappings.flatMap(list=>list.map(item=>item.sourceField));
  const evidenceFields=[...(interpretation.currency.field?[interpretation.currency.field]:[]),...(definition.requires.includes('MARKETING_SPEND')&&interpretation.spendAggregation.status==='DEDUPLICATED'?[campaignField,dateField,channelField,interpretation.spendAggregation.conversionField]:[])].filter((field):field is string=>Boolean(field));
  const lineage={datasetVersionId:ctx.versionId,fields:[...new Set([...fields,...evidenceFields])],rowCount:ctx.rows.length,period:null,currency:ctx.currency,definitionVersion:dashboardDomainMetricGovernanceVersion(definition,"marketing",policy)+"-marketing-v2-"+(interpretation.attribution.revenueField??'no-attributed-revenue')+"-"+(interpretation.attribution.conversionField??'no-attributed-conversions')+"-"+interpretation.revenueBasis.basis+"-"+interpretation.attributedRevenueBasis.basis+"-"+String(interpretation.spendAggregation.status)+"-"+String(interpretation.spendAggregation.deduplicatedGroups),filters:ctx.appliedFilters??[]};
  const fail=(reason:string,status:"UNAVAILABLE"|"NEEDS_CONFIRMATION"="NEEDS_CONFIRMATION"):MetricOutcome=>({key:definition.key,definition,status,value:null,reason,lineage});
  // Metric-specific field validation below isolates invalid or incomplete inputs; unrelated quality issues do not suppress this measure.
  if(!ctx.rows.length)return fail("No records available.","UNAVAILABLE");
  if(mappings.some(list=>list.length===0))return fail("The source does not contain every field required for this measure; the measure is unavailable.","UNAVAILABLE");
  if(mappings.some(list=>list.length>1))return fail("Multiple source fields compete for a required Marketing concept; only this affected measure needs field review.","NEEDS_CONFIRMATION");
  const affectedFields=new Set(ctx.duplicateAffectedFields??[]);
  if(fields.some(field=>affectedFields.has(field)))return fail('Unresolved duplicate source rows affect a field required by this measure. Independent Marketing measures remain available.','UNAVAILABLE');
  if(definition.requires.some(field=>field==="MARKETING_SPEND")&&interpretation.spendAggregation.status==='AMBIGUOUS')
   return fail("Repeated campaign spend was detected, but the available campaign/date/conversion relationships do not prove which rows share one spend record. No repeated values were silently removed.","UNAVAILABLE");
  const monetaryMetric=['MARKETING_SPEND','MARKETING_REPORTED_REVENUE','ATTRIBUTED_REVENUE','MARKETING_ROAS','MARKETING_ROI','MARKETING_CAC'].includes(definition.key);
  if(monetaryMetric&&(interpretation.currency.conflict||interpretation.currency.mode==='MULTI'&&!interpretation.currency.field||ctx.currencyMode==='MULTI'&&!interpretation.currency.field||interpretation.currency.values.length===1&&Boolean(ctx.currency)&&ctx.currency!==interpretation.currency.values[0]||Boolean(interpretation.currency.field)&&(!ctx.currency||ctx.currencyMode!=='SINGLE')))return fail('Currency for these rows is missing, ambiguous or conflicts with source currency evidence. Monetary values are withheld for this currency group; independent non-monetary metrics remain available.','UNAVAILABLE');
  if(definition.key==='ATTRIBUTED_REVENUE'&&!interpretation.attribution.revenueField)return fail("Source-reported attributed revenue was not established. Generic revenue and campaign/channel co-occurrence are not treated as attribution.","UNAVAILABLE");
  if(['MARKETING_ROAS','MARKETING_ROI'].includes(definition.key)&&interpretation.attributedRevenueBasis.basis==='UNKNOWN')return fail(interpretation.attributedRevenueBasis.evidence+' Revenue-based return calculations are withheld; independently supported revenue totals, spend, count and CAC measures remain available.','UNAVAILABLE');
  if(definition.key==='ATTRIBUTED_CONVERSIONS'&&!interpretation.attribution.conversionField)return fail("Source-reported attributed conversions were not established. Generic conversions remain available as a separate measure.","UNAVAILABLE");
  if(definition.key==='MARKETING_CAC'){
   const population=interpretation.acquisitionPopulation;
   if(population.status!=='SAFE'||!population.sourceAttributed||!population.acquisitionField||!population.entityField)return fail(population.evidence||'Source-attributed unique new-customer evidence is not established. CAC is unavailable; other Marketing metrics remain available.','UNAVAILABLE');
   if(interpretation.spendAggregation.status==='AMBIGUOUS'||interpretation.spendAggregation.status==='NOT_PRESENT')return fail('Marketing spend is missing or its repeated-row relationship is ambiguous. CAC is unavailable without a supported spend total.','UNAVAILABLE');
   const campaignGrainSpend=interpretation.rowGrain.level==='CAMPAIGN'&&Boolean(interpretation.spendAggregation.campaignField)&&interpretation.rowGrain.keyFields.includes(interpretation.spendAggregation.campaignField!);
   if(!interpretation.spendAggregation.campaignField||!interpretation.spendAggregation.dateField&&!campaignGrainSpend)return fail('Campaign/date scope does not establish a compatible spend population for the source-attributed new-customer count. CAC is unavailable.','UNAVAILABLE');
   const spendSource=interpretation.spendAggregation.field;
   const campaignSource=interpretation.spendAggregation.campaignField!;
   const dateSource=interpretation.spendAggregation.dateField;
   const channelSource=interpretation.spendAggregation.channelField;
   const populationKey=(row:DashboardRow)=>JSON.stringify([row[campaignSource],dateSource?row[dateSource]:'CAMPAIGN_GRAIN',channelSource?row[channelSource]:null]);
   const acquisitionRows=projected.filter(row=>{const value=row[population.acquisitionField!];return typeof value==='boolean'?value:typeof value==='number'&&Number.isFinite(value)&&value>0;});
   const spendPopulationRows=projected.filter(row=>typeof row[spendSource!]==='number'&&Number.isFinite(row[spendSource!] as number));
   const completePopulationKeys=(rows:DashboardRow[])=>rows.every(row=>row[campaignSource]!==null&&row[campaignSource]!==undefined&&row[campaignSource]!==''&&(!dateSource||row[dateSource]!==null&&row[dateSource]!==undefined&&row[dateSource]!=='')&&(!channelSource||row[channelSource]!==null&&row[channelSource]!==undefined&&row[channelSource]!=='' ));
   const acquisitionKeys=new Set(acquisitionRows.map(populationKey));
   const spendKeys=new Set(spendPopulationRows.map(populationKey));
   if(!acquisitionRows.length||!spendPopulationRows.length||!completePopulationKeys(acquisitionRows)||!completePopulationKeys(spendPopulationRows)||[...acquisitionKeys].some(key=>!spendKeys.has(key)))return fail('Every source-attributed new-customer population must map to a complete campaign/date/channel spend population. Spend-only campaign periods remain included in total acquisition cost; unrelated acquisition populations are not combined.','UNAVAILABLE');
   const acquisitionMapping=eligibleMetricMappings(ctx.mappings,'MARKETING_ACQUISITIONS');
   const customerMapping=eligibleMetricMappings(ctx.mappings,'CUSTOMER');
   if(acquisitionMapping.length!==1||acquisitionMapping[0].sourceField!==population.acquisitionField||customerMapping.length!==1||customerMapping[0].sourceField!==population.entityField)return fail('The source-attributed acquisition count and unique customer identity do not match the independently inferred Marketing population. CAC is unavailable.','UNAVAILABLE');
  }
  const totals=new Map<string,number>();
  for(const [index,concept] of concepts.entries()){
   let sum=0;
   const selectedConversionField=mappings[index]?.[0]?.sourceField;
   const fractionalConversionsSupported=concept==='MARKETING_CONVERSIONS'&&interpretation.sourceMetadata.provider==='GOOGLE_ADS'&&selectedConversionField===interpretation.attribution.conversionField;
   for(const row of concept==='MARKETING_SPEND'?spendRows:projected){
    const raw=row[concept];
    const n=definition.key==='MARKETING_CAC'&&concept==='MARKETING_ACQUISITIONS'&&typeof raw==='boolean'?(raw?1:0):raw;
    if(typeof n!=="number"||!Number.isFinite(n)||n<0||(["MARKETING_LEADS","MARKETING_ACQUISITIONS"].includes(concept)&&!Number.isSafeInteger(n))||(definition.key==='MARKETING_CAC'&&concept==='MARKETING_ACQUISITIONS'&&n!==0&&n!==1)||(concept==='MARKETING_CONVERSIONS'&&!Number.isSafeInteger(n)&&!fractionalConversionsSupported))
     return fail("Marketing figures must be complete, nonnegative and finite; counts must be whole numbers unless the source-reported Google Ads conversion measure supports fractional attribution.","UNAVAILABLE");
    sum+=n;
    if(concept==='MARKETING_ACQUISITIONS'&&!Number.isSafeInteger(sum))return fail('Acquisition count exceeds supported whole-number precision.','UNAVAILABLE');
    if(!Number.isFinite(sum))return fail("Marketing total exceeds supported numeric precision.","UNAVAILABLE");
   }
   totals.set(definition.requires[index],sum);
  }
  const spend=totals.get("MARKETING_SPEND")??0;
  const revenue=totals.get("ATTRIBUTED_REVENUE")??0;
  const reportedRevenue=totals.get("REVENUE")??0;
  const conversions=totals.get("MARKETING_CONVERSIONS")??0;
  const leads=totals.get("MARKETING_LEADS")??0;
  const acquisitions=totals.get("MARKETING_ACQUISITIONS")??0;
  if(definition.key==="MARKETING_CONVERSION_RATE"&&conversions>leads)return fail("Conversions exceed leads; check source scope and row relationships.","UNAVAILABLE");
  let value:number|null=null;
  switch(definition.key){
   case "MARKETING_SPEND":value=spend;break;
   case "MARKETING_CONVERSIONS":value=conversions;break;
   case "ATTRIBUTED_CONVERSIONS":value=conversions;break;
   case "MARKETING_REPORTED_REVENUE":value=reportedRevenue;break;
   case "ATTRIBUTED_REVENUE":value=revenue;break;
   case "MARKETING_CONVERSION_RATE":value=leads>0?conversions/leads:null;break;
   case "MARKETING_ROAS":value=spend>0?revenue/spend:null;break;
   case "MARKETING_ROI":value=spend>0?(revenue-spend)/spend:null;break;
   case "MARKETING_CAC":value=acquisitions>0?spend/acquisitions:null;break;
  }
  if(value===null||!Number.isFinite(value))return fail("Metric cannot be calculated with a zero denominator or invalid inputs.","UNAVAILABLE");
  return {key:definition.key,definition,status:"READY",value,reason:null,lineage};
 });
}

/** Calculate every currency partition independently; missing currency remains unlabelled. */
export function calculateDashboardMarketingMetrics(ctx:MetricContext,policy:MarketingPolicy,interpretation:MarketingInterpretation):MetricOutcome[]{
 const currencyField=interpretation.currency.field;
 if(!currencyField){const inferredCurrency=interpretation.currency.mode==='SINGLE'&&interpretation.currency.values.length===1?interpretation.currency.values[0]:null;const currency=ctx.currency&&/^[A-Z]{3}$/.test(ctx.currency)?ctx.currency:inferredCurrency;return calculateMarketingCurrencyGroup({...ctx,currency,currencyMode:interpretation.currency.mode==='MULTI'||ctx.currencyMode==='MULTI'?'MULTI':currency?'SINGLE':'UNSPECIFIED'},policy,interpretation);}
 const groups=new Map<string,DashboardRow[]>();
 const rawCurrencies=new Set<string>();
 for(const row of ctx.rows){const raw=row[currencyField],value=normalizeMarketingCurrency(raw);const rawValue=raw===null||raw===undefined?'':String(raw).trim();if(rawValue)rawCurrencies.add(value??'__UNRECOGNIZED__');const key=!rawValue?'__MISSING__':value??'__UNRECOGNIZED__';groups.set(key,[...(groups.get(key)??[]),row]);}
 if(!groups.size)return calculateMarketingCurrencyGroup({...ctx,currency:null,currencyMode:'UNSPECIFIED'},policy,interpretation);
 const multipleRawCurrencies=rawCurrencies.size>1;
 return [...groups.entries()].flatMap(([key,rows])=>{const validCurrency=/^[A-Z]{3}$/.test(key);return calculateMarketingCurrencyGroup({...ctx,rows,currency:validCurrency?key:null,currencyMode:validCurrency?'SINGLE':multipleRawCurrencies?'MULTI':'UNSPECIFIED'},policy,interpretation);});
}

/** Domain entry point that accepts only Marketing-owned policy and its metric context. */
export function calculateMarketingFromContract(contract:MarketingCalculationContract):MarketingCalculationResult{
 if(contract.versionId!==contract.context.versionId)throw Error("INVALID_MARKETING_CONTRACT");
 const parsed=marketingMetricRulesSchema.safeParse(contract.policy);
 if(!parsed.success||parsed.data.versionId!==contract.versionId)throw Error("INVALID_MARKETING_CONTRACT");
 const {versionId:_versionId,...policy}=parsed.data;
 return calculateDashboardMarketingMetrics(contract.context,policy,contract.interpretation);
}
