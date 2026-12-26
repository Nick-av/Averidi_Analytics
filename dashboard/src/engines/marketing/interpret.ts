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
 const recognizedFields=identifyMarketingFields(data,overrides),schema=inferMarketingSchema(data,recognizedFields,overrides),fields=schema.fields,warnings=[...schema.warnings];
 const byConcept=new Map<string,typeof fields>();
 for(const field of fields){const list=byConcept.get(field.concept)??[];list.push(field);byConcept.set(field.concept,list);}
 const confirmedMappings:MarketingInterpretation['confirmedMappings']=[];
 for(const field of fields){
  const canonical=canonicalConcept(field.concept);
  if(!canonical||field.confidence<MARKETING_AUTO_MAPPING_CONFIDENCE||schema.ambiguousFields.includes(field.name))continue;
  if(numericConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='number'&&Number.isFinite(row[field.name])))continue;
  if(dateConcepts.has(field.concept)&&!data.rows.every(row=>typeof row[field.name]==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(String(row[field.name]))&&!Number.isNaN(Date.parse(String(row[field.name])))))continue;
  if(['CUSTOMER','IDENTIFIER','ORDER','INVOICE','LINE_ITEM','PRODUCT','CHANNEL','CATEGORY','SUBCATEGORY','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','CURRENCY','SALES_REPRESENTATIVE','SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED'].includes(field.concept)&&!field.complete)continue;
  if(field.concept==='IDENTIFIER'&&!field.unique)continue;
  if((byConcept.get(field.concept)?.length??0)!==1)continue;
  confirmedMappings.push({sourceField:field.name,canonicalConcept:field.concept,confidence:field.confidence,evidence:field.evidence});
 }
 const recognized=new Set(confirmedMappings.map(mapping=>mapping.sourceField));
 const ambiguousFields=[...new Set([...schema.ambiguousFields,...fields.filter(field=>field.concept!=='UNKNOWN'&&!recognized.has(field.name)&&!overrides[field.name]).map(field=>field.name)])];
 if(ambiguousFields.length)warnings.push('Some candidate fields remain unconfirmed because their meaning, data type, or uniqueness is ambiguous.');
 return {version:1,fields,profiles:schema.profiles,confirmedMappings,ambiguousFields,dateCandidates:schema.dateCandidates,warnings:[...new Set(warnings)],relationships:schema.relationships,grainKeys:schema.grainKeys};
}
