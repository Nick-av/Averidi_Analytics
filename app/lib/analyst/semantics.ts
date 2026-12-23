import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db/prisma";
import type { IngestedDataset } from "./ingest";
import { inferValidatedDerivedMetrics } from "./derived-metrics";
type Role="DATE"|"METRIC"|"DIMENSION"|"IGNORE";
export type BusinessConcept="TIME"|"REVENUE"|"COST"|"PROFIT"|"QUANTITY"|"PRICE"|"RATE"|"ORDER"|"CUSTOMER"|"PRODUCT"|"GEOGRAPHY"|"CHANNEL"|"CATEGORY"|"STATUS"|"IDENTIFIER"|"MEASURE"|"UNKNOWN";
export type SemanticField={sourceName:string;label:string;dataType:string;role:Role;semanticKey:string|null;businessConcept:BusinessConcept;unit:string|null;entity:string|null;confidence:number;reason:string};
export type BusinessOntology={version:1;datasetGrain:{kind:"TRANSACTION"|"ORDER"|"CUSTOMER"|"PRODUCT"|"PERIOD"|"RECORD";confidence:number;evidence:string[]};primaryDate:string|null;entities:Array<{concept:string;field:string;confidence:number}>;measures:Array<{concept:string;field:string;aggregation:"sum"|"average";unit:string|null;confidence:number}>;relationships:Array<{from:string;relation:string;to:string;evidence:string}>;warnings:string[]};

const words=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"");
function label(name:string){return name.replace(/[_\-.]+/g," ").replace(/\b\w/g,c=>c.toUpperCase()).trim()}
function semanticKey(name:string){const n=words(name);const rules:Array<[RegExp,string]>=[
 [/^(date|transaction_date|order_date|sale_date|sales_date|invoice_date|created_at|timestamp)$/,"transaction_date"],
 [/(revenue|net_sales|sales_amount|sales_value|turnover|amount_sold)/,"revenue"],
 [/(cost|cogs|cost_of_goods|expense)/,"cost"],[/(profit|gross_profit|net_profit|earnings)/,"profit"],
 [/(quantity|qty|units|units_sold)/,"quantity"],[/(order_id|invoice_id|transaction_id|receipt_id)/,"order_id"],
 [/(customer_id|client_id|account_id|buyer_id)/,"customer_id"],[/(product_id|product|sku|item)/,"product"],
 [/(region|state|country|market|territory|city)/,"geography"],[/(channel|sales_channel|source)/,"channel"],
 [/(price|unit_price|selling_price)/,"price"],[/(margin|rate|ratio|percent|percentage|conversion_rate)/,"rate"],
 [/(category|segment|department|brand)/,"category"],[/(status|stage|state_name)/,"status"]
 ];return rules.find(([r])=>r.test(n))?.[1]??null}
function identifierLike(name:string,unique:number,rowCount:number){const n=words(name);return /(^id$|_id$|uuid|guid|email|phone|invoice_number|order_number|receipt_number)/.test(n)||(rowCount>=20&&unique/rowCount>.98&&/(code|number|key)$/.test(n))}
function concept(key:string|null,name:string,role:Role):BusinessConcept{if(role==="DATE")return"TIME";const n=key||words(name);if(n==="revenue")return"REVENUE";if(n==="cost")return"COST";if(n==="profit")return"PROFIT";if(n==="quantity")return"QUANTITY";if(n==="price")return"PRICE";if(n==="rate")return"RATE";if(n==="order_id")return"ORDER";if(n==="customer_id")return"CUSTOMER";if(n==="product")return"PRODUCT";if(n==="geography")return"GEOGRAPHY";if(n==="channel")return"CHANNEL";if(n==="category")return"CATEGORY";if(n==="status")return"STATUS";if(role==="METRIC")return"MEASURE";if(/id|code|key|number/.test(words(name)))return"IDENTIFIER";return"UNKNOWN"}
function unitFor(name:string,key:string|null,profile:any){const n=words(name);if(key==="rate"||/(percent|percentage|pct|rate|margin)/.test(n))return"PERCENT";if(/usd|dollar/.test(n))return"USD";if(/eur|euro/.test(n))return"EUR";if(/gbp|pound/.test(n))return"GBP";if(/jpy|yen/.test(n))return"JPY";if(/kes|shilling/.test(n))return"KES";if(key&&["revenue","cost","profit","price"].includes(key))return"CURRENCY";if(key==="quantity")return"COUNT";if(profile?.min>=0&&profile?.max<=1&&/(ratio|rate|margin)/.test(n))return"PERCENT";return null}
function entityFor(c:BusinessConcept){return c==="ORDER"?"ORDER":c==="CUSTOMER"?"CUSTOMER":c==="PRODUCT"?"PRODUCT":c==="GEOGRAPHY"?"GEOGRAPHY":null}

export function inferSemanticModel(data:IngestedDataset):SemanticField[]{
 const profile=(data.profile.fields||{}) as Record<string,any>,dateColumns=data.columns.filter(c=>c.dataType==="DATE");
 const preferred=dateColumns.slice().sort((a,b)=>{const score=(n:string)=>/transaction|order|sale|invoice/.test(words(n))?4:/date/.test(words(n))?2:1;return score(b.name)-score(a.name)})[0]?.name;
 return data.columns.map(col=>{const p=profile[col.name]||{},key=semanticKey(col.name);let role:Role="DIMENSION",confidence=.78,reason="Context field inferred from type, name and observed values.";
  if(col.dataType==="DATE"&&col.name===preferred){role="DATE";confidence=.97;reason="Primary time field inferred from data type, field name and date coverage."}
  else if(col.dataType==="NUMBER"){if(identifierLike(col.name,p.unique||0,data.rows.length)){role="DIMENSION";confidence=.93;reason="Numeric identifier-like field; excluded from arithmetic metrics."}else{role="METRIC";confidence=key&&/revenue|cost|profit|quantity|price|rate/.test(key)?.97:.87;reason="Numeric measure supported by observed numeric values and non-identifier cardinality."}}
  else if(identifierLike(col.name,p.unique||0,data.rows.length)){role="DIMENSION";confidence=.94;reason="Identifier/context field retained for grouping and joins, not arithmetic."}
  const businessConcept=concept(key,col.name,role),unit=unitFor(col.name,key,p),entity=entityFor(businessConcept);
  return{sourceName:col.name,label:label(col.name),dataType:col.dataType,role,semanticKey:key,businessConcept,unit,entity,confidence,reason}
 })}
export function inferPeriodMode(data:IngestedDataset,fields:SemanticField[]){const date=fields.find(f=>f.role==="DATE");if(!date)return"SOURCE_FILE";const months=new Set<string>();for(const row of data.rows){const t=Date.parse(String(row[date.sourceName]??""));if(Number.isNaN(t))continue;const d=new Date(t);months.add(d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0"));if(months.size>1)return"DATE_FIELD"}return"SOURCE_FILE"}
function aggregation(field:SemanticField):"sum"|"average"{return field.businessConcept==="PRICE"||field.businessConcept==="RATE"?"average":"sum"}

export function inferBusinessOntology(data:IngestedDataset,fields:SemanticField[]):BusinessOntology{
 const profile=(data.profile.fields||{}) as Record<string,any>,evidence:string[]=[],warnings:string[]=[];
 const by=(c:BusinessConcept)=>fields.filter(f=>f.businessConcept===c),primaryDate=fields.find(f=>f.role==="DATE")?.sourceName??null;
 let kind:BusinessOntology["datasetGrain"]["kind"]="RECORD",grainConfidence=.6;
 const order=by("ORDER")[0],customer=by("CUSTOMER")[0],product=by("PRODUCT")[0];
 const uniqueRatio=(f:SemanticField|undefined)=>f?Number(profile[f.sourceName]?.unique||0)/Math.max(1,data.rows.length):0;
 if(order&&uniqueRatio(order)>.9){kind="ORDER";grainConfidence=.9;evidence.push(order.sourceName+" is nearly unique per row.")}
 else if(customer&&uniqueRatio(customer)>.9){kind="CUSTOMER";grainConfidence=.86;evidence.push(customer.sourceName+" is nearly unique per row.")}
 else if(product&&uniqueRatio(product)>.9){kind="PRODUCT";grainConfidence=.84;evidence.push(product.sourceName+" is nearly unique per row.")}
 else if(order){kind="TRANSACTION";grainConfidence=.82;evidence.push("Repeated "+order.sourceName+" values indicate multiple records can belong to an order.")}
 else if(primaryDate&&fields.filter(f=>f.role==="METRIC").length){kind="PERIOD";grainConfidence=.68;evidence.push("Time field and measures are present without a strong business-record identifier.")}
 if(!primaryDate)warnings.push("No reliable primary date was inferred; time-based business reasoning is limited.");
 const entities=fields.filter(f=>f.entity).map(f=>({concept:f.entity!,field:f.sourceName,confidence:f.confidence}));
 const measures=fields.filter(f=>f.role==="METRIC").map(f=>({concept:f.businessConcept,field:f.sourceName,aggregation:aggregation(f),unit:f.unit,confidence:f.confidence}));
 const concepts=new Set(fields.map(f=>f.businessConcept)),relationships:BusinessOntology["relationships"]=[];
 const rel=(from:string,relation:string,to:string,e:string)=>relationships.push({from,relation,to,evidence:e});
 if(concepts.has("REVENUE")&&concepts.has("COST"))rel("REVENUE","is compared with","COST","Both governed measures are present; their difference may be relevant to profitability but no formula is assumed.");
 if(concepts.has("PROFIT")&&concepts.has("REVENUE"))rel("PROFIT","is evaluated relative to","REVENUE","Both profit and revenue measures are present; margin-like reasoning may be possible after formula validation.");
 if(concepts.has("PRICE")&&concepts.has("QUANTITY")&&concepts.has("REVENUE"))rel("PRICE","interacts with QUANTITY in","REVENUE","Price, quantity and revenue are all observed; decomposition can be tested without assuming revenue equals price × quantity.");
 if(concepts.has("CUSTOMER")&&concepts.has("REVENUE"))rel("CUSTOMER","contributes to","REVENUE","Customer identity and revenue are both present, enabling governed customer contribution analysis.");
 if(concepts.has("PRODUCT")&&concepts.has("REVENUE"))rel("PRODUCT","contributes to","REVENUE","Product identity and revenue are both present, enabling governed product contribution analysis.");
 return{version:1,datasetGrain:{kind,confidence:grainConfidence,evidence},primaryDate,entities,measures,relationships,warnings}
}

export async function applyAutonomousSemanticModel(workspaceId:string,datasetId:string,versionId:string,data:IngestedDataset,transaction?:Prisma.TransactionClient){
 const fields=inferSemanticModel(data),ontology=inferBusinessOntology(data,fields),derivedMetrics=inferValidatedDerivedMetrics(data,fields),now=new Date(),present=new Set(fields.map(f=>f.sourceName));
 const apply=async(tx:Prisma.TransactionClient)=>{await tx.analyticsField.updateMany({where:{datasetId,sourceName:{notIn:[...present]}},data:{approvedAt:null,role:"IGNORE"}});await tx.analystMetric.updateMany({where:{datasetId},data:{active:false,approvedAt:null}});
 for(const field of fields){await tx.analyticsField.upsert({where:{datasetId_sourceName:{datasetId,sourceName:field.sourceName}},create:{datasetId,sourceName:field.sourceName,label:field.label,dataType:field.dataType,role:field.role,semanticKey:field.semanticKey,approvedAt:now},update:{label:field.label,dataType:field.dataType,role:field.role,semanticKey:field.semanticKey,approvedAt:now}});if(field.role==="METRIC"){const repeatedConcept=fields.filter(f=>f.role==="METRIC"&&f.semanticKey===field.semanticKey).length>1;const key=words(repeatedConcept?field.sourceName:field.semanticKey||field.sourceName);await tx.analystMetric.upsert({where:{datasetId_key:{datasetId,key}},create:{workspaceId,datasetId,key,name:field.label,fieldName:field.sourceName,aggregation:aggregation(field),format:field.unit==="PERCENT"?"PERCENT":"NUMBER",active:true,approvedAt:now},update:{name:field.label,fieldName:field.sourceName,aggregation:aggregation(field),format:field.unit==="PERCENT"?"PERCENT":"NUMBER",active:true,approvedAt:now}})}}
 await tx.analyticsDatasetVersion.update({where:{id:versionId},data:{status:"APPROVED",approvedAt:now,semanticJson:JSON.stringify({mode:"AUTONOMOUS",fields,ontology,derivedMetrics,generatedAt:now.toISOString()})}});
 await tx.auditLog.create({data:{actorRole:"SYSTEM",action:"ANALYST_AUTONOMOUS_SEMANTIC_MODEL_APPLIED",metadata:JSON.stringify({workspaceId,datasetId,versionId,fieldCount:fields.length,metricCount:fields.filter(f=>f.role==="METRIC").length,grain:ontology.datasetGrain.kind,ontologyRelationships:ontology.relationships.length,derivedMetricCount:derivedMetrics.length})}})};
 if(transaction)await apply(transaction);else await db.$transaction(apply);return fields
}

