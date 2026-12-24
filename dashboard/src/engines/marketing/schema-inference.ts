import type {DashboardPreparedData,DashboardRow} from '../ingestion/ingest';
import type {MarketingField,MarketingFieldProfile,MarketingRelationship} from './contracts';

const present=(value:unknown)=>value!==null&&value!==undefined&&String(value).trim()!=='';
const nonAdditive=/\b(rate|ratio|percent|percentage|average|avg|mean|median|margin|roas|roi|cac|cpa|cpc|cpm|cpl|balance|running|cumulative|per)\b/i;
export function profileMarketingFields(data:DashboardPreparedData,fields:readonly MarketingField[]):MarketingFieldProfile[]{
 return fields.map(field=>{
  const values=data.rows.map(row=>row[field.name]),complete=values.length>0&&values.every(present),distinct=new Set(values.map(value=>JSON.stringify(value))).size;
  return {field:field.name,complete,distinct,unique:complete&&distinct===values.length,numeric:complete&&values.every(value=>typeof value==='number'&&Number.isFinite(value)),date:complete&&(field.dataType==='DATE'||values.every(value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)&&!Number.isNaN(Date.parse(value)))),nonAdditive:nonAdditive.test(field.name)};
 });
}
export function marketingDependency(rows:readonly DashboardRow[],determinant:readonly string[],dependent:string){
 if(!rows.length||!determinant.length)return false;
 const groups=new Map<string,string>();
 for(const row of rows){if(!present(row[dependent])||determinant.some(field=>!present(row[field])))return false;const key=JSON.stringify(determinant.map(field=>row[field])),value=JSON.stringify(row[dependent]);if(groups.has(key)&&groups.get(key)!==value)return false;groups.set(key,value);}
 return true;
}
/** Observed dependencies describe this prepared version only; they do not prove marketing attribution. */
export function inferMarketingRelationships(data:DashboardPreparedData,fields:readonly MarketingField[]):MarketingRelationship[]{
 const relationships:MarketingRelationship[]=[];
 const add=(from:string,relation:string,to:string,evidence:string,confidence:number)=>relationships.push({from,relation,to,evidence,confidence});
 const one=(concept:MarketingField['concept'])=>{const matches=fields.filter(field=>field.concept===concept);return matches.length===1?matches[0]:undefined;};
 const campaign=one('CAMPAIGN'),channel=one('CHANNEL'),spend=one('MARKETING_SPEND'),conversions=one('MARKETING_CONVERSIONS'),revenue=one('ATTRIBUTED_REVENUE'),customer=one('CUSTOMER'),date=one('TIME');
 if(campaign&&channel){
  if(marketingDependency(data.rows,[campaign.name],channel.name))add(campaign.name,'maps consistently to',channel.name,'Each observed campaign maps to one channel in this prepared version. This does not prove conversion or revenue attribution.',.9);
  else add(campaign.name,'co-occurs with',channel.name,'Campaign and channel fields coexist, but their mapping is not one-to-one.',.65);
 }
 if(campaign&&spend)add(campaign.name,'can group',spend.name,'Campaign and spend fields are both identified; row grain and repeated spend still require validation.',.7);
 if(campaign&&conversions)add(campaign.name,'can group',conversions.name,'Campaign and conversion fields are both identified; source attribution is not inferred.',.7);
 if(campaign&&revenue)add(campaign.name,'can group',revenue.name,'Campaign and revenue fields coexist; attribution must be supported by source semantics.',.7);
 if(channel&&spend)add(channel.name,'can group',spend.name,'Channel and spend fields are both identified; repeated spend is not automatically deduplicated.',.7);
 if(channel&&conversions)add(channel.name,'can group',conversions.name,'Channel and conversion fields are both identified; this alone does not prove attribution.',.7);
 if(customer&&conversions)add(customer.name,'can identify records for',conversions.name,'Customer and conversion fields coexist; unique acquisition status is not inferred.',.65);
 if(date&&(spend||conversions||revenue))add(date.name,'provides time context for',spend?.name??conversions?.name??revenue!.name,'A date field and a Marketing measure coexist; date meaning and period grain must still be validated.',.7);
 return relationships;
}
export function inferMarketingSchema(data:DashboardPreparedData,fields:MarketingField[]){
 const profiles=profileMarketingFields(data,fields),warnings:string[]=[],ambiguousFields:string[]=[];
 for(const concept of ['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE'] as const){
  const matches=fields.filter(field=>field.concept===concept);
  if(matches.length>1){ambiguousFields.push(...matches.map(field=>field.name));warnings.push(`Multiple columns compete for ${concept}: ${matches.map(field=>field.name).join(', ')}.`);}
  if(matches.length===1){const field=matches[0],profile=profiles.find(item=>item.field===field.name)!;
   if(['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE'].includes(concept)&&!profile.numeric)warnings.push(`${field.name} was recognized as ${concept} by its header but contains missing or non-numeric values.`);
   if(profile.nonAdditive&&['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE'].includes(concept))warnings.push(`${field.name} looks like a rate, average, cumulative value or per-unit measure and must not be summed as ${concept}.`);
  }
 }
 const relationships=inferMarketingRelationships(data,fields);
 if(!oneField(fields,'TIME'))warnings.push('No unambiguous date field was identified; time-based marketing comparisons may be limited.');
 if(!oneField(fields,'CAMPAIGN')&&!oneField(fields,'CHANNEL'))warnings.push('No campaign or channel field was identified; campaign/channel breakdowns may be unavailable.');
 if(!oneField(fields,'ATTRIBUTED_REVENUE'))warnings.push('No unambiguous attributed-revenue field was identified. Generic revenue is not automatically treated as attributed revenue.');
 return {profiles,ambiguousFields:[...new Set(ambiguousFields)],warnings,relationships};
}
function oneField(fields:readonly MarketingField[],concept:MarketingField['concept']){return fields.filter(field=>field.concept===concept).length===1;}
