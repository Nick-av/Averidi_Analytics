import {confirmedConcepts} from "./metric-rules";
import type { DashboardPreparedData } from "../../engines/ingestion/ingest";
import { inferSemanticModel, inferBusinessOntology, inferPeriodMode, type BusinessConcept } from "../../engines/understanding/semantic-inference";

// Shared understanding is evidence collection only: it never confirms domain
// calculation assumptions or changes the prepared dataset.
const trackedConcepts:BusinessConcept[]=["TIME","REVENUE","COST","PROFIT","QUANTITY","PRICE","RATE","ORDER","INVOICE","LINE_ITEM","CUSTOMER","PRODUCT","GEOGRAPHY","CHANNEL","CATEGORY","STATUS","IDENTIFIER","MEASURE"];
export function understandPreparedDataset(prepared: DashboardPreparedData) {
  const input = { rows: prepared.rows, columns: prepared.columns, profile: prepared.profile, transformations: [] as [] };
  const fields = inferSemanticModel(input);
  const ontology = inferBusinessOntology(input, fields);
  const periodMode = inferPeriodMode(input, fields);
  // Coverage reports what the data shows; NOT_OBSERVED is not a request to add a field.
  const conceptCoverage=trackedConcepts.map(concept=>{
    const matches=fields.filter(field=>field.businessConcept===concept);
    return {concept,status:matches.length===0?"NOT_OBSERVED" as const:matches.length===1?"OBSERVED" as const:"MULTIPLE_CANDIDATES" as const,fields:matches.map(field=>field.sourceName)};
  });
  const prices=fields.filter(field=>field.businessConcept==="PRICE"&&field.dataType==="NUMBER");
  const quantities=fields.filter(field=>field.businessConcept==="QUANTITY"&&field.dataType==="NUMBER");
  const derivedMeasureCandidates=prices.length===1&&quantities.length===1&&prices[0].observed.missing===0&&quantities[0].observed.missing===0
    ? [{concept:"REVENUE" as const,operation:"PRICE_MULTIPLIED_BY_QUANTITY" as const,sourceFields:[prices[0].sourceName,quantities[0].sourceName],status:"CANDIDATE_REQUIRES_VALIDATION" as const,evidence:"Price and quantity are numeric and populated on every prepared row. Their row grain, units, discounts, returns and relationship to any reported revenue still need validation."}]
    : [];
  // Exact typed labels may be mapped without confirming financial calculation rules.
  const safeNames:Record<string,string>={"order id":"ORDER","customer id":"CUSTOMER","product id":"PRODUCT","order date":"TIME","quantity":"QUANTITY"};
  const normalized=(name:string)=>name.trim().toLowerCase().replace(/[_-]+/g," ").replace(/\s+/g," ");
  const confirmedMappings=fields.filter(field=>{
    const canonical=safeNames[normalized(field.sourceName)];
    if(!canonical||!confirmedConcepts.some(item=>item===canonical)||field.confidence<.93)return false;
    if(!(canonical==="TIME"?field.dataType==="DATE":canonical==="QUANTITY"?field.dataType==="NUMBER":field.dataType==="TEXT"))return false;
    return prepared.rows.every(row=>{
      const value=row[field.sourceName];
      if(canonical==="QUANTITY")return typeof value==="number"&&Number.isFinite(value);
      if(canonical==="TIME")return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(value)&&!Number.isNaN(Date.parse(value));
      return typeof value==="string"&&value.trim().length>0;
    });
  }).map(field=>({sourceField:field.sourceName,canonicalConcept:safeNames[normalized(field.sourceName)],status:"CONFIRMED" as const,role:"DIMENSION" as const}));
  return {fields,ontology,periodMode,confirmedMappings,conceptCoverage,derivedMeasureCandidates,confirmationRequired:true as const};
}

/** Safe defaults enable observed-record counts, never financial assumptions. */
export function safeObservedRecordRules(versionId:string,prepared:DashboardPreparedData,mappings:readonly {sourceField:string;canonicalConcept:string}[]){
 if(!mappings.length||prepared.duplicateCount>0)return null;
 return {
  versionId,grain:"RECORD" as const,currency:null,currencyMode:"UNSPECIFIED" as const,
  revenueBasis:"UNKNOWN" as const,costBasis:"UNKNOWN" as const,
  refundsIncluded:null,discountsIncluded:null,taxIncluded:null,shippingIncluded:null,
  cancellationTreatment:"UNKNOWN" as const,returnTreatment:"UNKNOWN" as const,
  rowAmountsConfirmed:false,
 };
}
