import {inferRowGrain,type GrainSuggestion} from "./row-grain";
import {recognizeDashboardConcept} from "./concept-registry";
import type {DashboardRow,DashboardColumn} from "../ingestion/ingest";

export type DashboardSemanticDataset={rows:DashboardRow[];columns:DashboardColumn[];profile:Record<string,any>;transformations:[]};
type Role="DATE"|"METRIC"|"DIMENSION"|"IGNORE";
export type BusinessConcept="TIME"|"REVENUE"|"COST"|"PROFIT"|"QUANTITY"|"PRICE"|"RATE"|"ORDER"|"INVOICE"|"LINE_ITEM"|"CUSTOMER"|"PRODUCT"|"GEOGRAPHY"|"CHANNEL"|"CATEGORY"|"STATUS"|"IDENTIFIER"|"MEASURE"|"UNKNOWN";
export type SemanticEvidence={kind:"HEADER"|"TYPE"|"DISTRIBUTION"|"CARDINALITY"|"COMPLETENESS"|"RELATIONSHIP";detail:string;strength:"STRONG"|"SUPPORTING"|"WEAK"};
export type SemanticField={sourceName:string;label:string;dataType:string;role:Role;semanticKey:string|null;businessConcept:BusinessConcept;unit:string|null;entity:string|null;confidence:number;reason:string;evidence:SemanticEvidence[];observed:{rowCount:number;present:number;missing:number;unique:number;uniqueRate:number;min:number|null;max:number|null;integerRate:number|null;negativeCount:number|null;distinctSample:string[]}};
export type BusinessOntology={version:1;datasetGrain:GrainSuggestion;primaryDate:string|null;entities:Array<{concept:string;field:string;confidence:number}>;measures:Array<{concept:string;field:string;aggregation:"sum"|"average";unit:string|null;confidence:number}>;relationships:Array<{from:string;relation:string;to:string;evidence:string}>;warnings:string[]};

const words=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"");
function label(name:string){return name.replace(/[_\-.]+/g," ").replace(/\b\w/g,c=>c.toUpperCase()).trim()}
function semanticKey(name:string){
 const n=words(name);
 const rules:Array<[RegExp,string]>=[
 [/^(date|transaction_date|order_date|sale_date|sales_date|invoice_date|created_at|timestamp)$/,"transaction_date"],
 [/^(sales|total_sales)$/,"revenue"],[/(revenue|net_sales|sales_amount|sales_value|turnover)/,"revenue"],
 [/(cost|cogs|cost_of_goods|expense)/,"cost"],[/(profit|gross_profit|net_profit|earnings)/,"profit"],
 [/(quantity|qty|units|units_sold)/,"quantity"],[/^(?:(?:order|invoice)_(?:line(?:_item)?|item)|line(?:_item)?)_(?:id|number)$/,"line_id"],
 [/^invoice_(?:id|number)$/,"invoice_id"],[/^order_(?:id|number)$/,"order_id"],[/^(transaction|receipt)_(?:id|number)$/,"transaction_id"],
 [/(customer_id|client_id|account_id|buyer_id)/,"customer_id"],[/(product_id|product|sku|item)/,"product"],
 [/(region|state|country|market|territory|city)/,"geography"],[/(channel|sales_channel|source)/,"channel"],
 [/(price|unit_price|selling_price)/,"price"],[/(margin|rate|ratio|percent|percentage|conversion_rate)/,"rate"],
 [/(category|segment|department|brand)/,"category"],[/(status|stage|state_name)/,"status"]
 ];
 const direct=rules.find(([r])=>r.test(n))?.[1];
 if(direct)return direct;
 const registered=recognizeDashboardConcept(name);
 const canonical:Partial<Record<string,string>>={TIME:"transaction_date",REVENUE:"revenue",COST:"cost",PROFIT:"profit",QUANTITY:"quantity",PRICE:"price",RATE:"rate",ORDER:"order_id",INVOICE:"invoice_id",LINE_ITEM:"line_id",CUSTOMER:"customer_id",PRODUCT:"product",GEOGRAPHY:"geography",CHANNEL:"channel",CATEGORY:"category",STATUS:"status"};
 return registered?canonical[registered]??null:null;
}
function identifierLike(name:string,unique:number,rowCount:number){const n=words(name);return /(^id$|_id$|uuid|guid|email|phone|invoice_number|order_number|receipt_number|line_number|item_number)/.test(n)||(rowCount>=20&&unique/rowCount>.98&&/(code|number|key)$/.test(n))}
function concept(key:string|null,name:string,role:Role):BusinessConcept{
 if(role==="DATE")return"TIME";const n=key||words(name);
 if(n==="revenue")return"REVENUE";if(n==="cost")return"COST";if(n==="profit")return"PROFIT";if(n==="quantity")return"QUANTITY";if(n==="price")return"PRICE";if(n==="rate")return"RATE";
 if(n==="order_id")return"ORDER";if(n==="invoice_id")return"INVOICE";if(n==="line_id")return"LINE_ITEM";if(n==="transaction_id")return"IDENTIFIER";if(n==="customer_id")return"CUSTOMER";if(n==="product")return"PRODUCT";
 if(n==="geography")return"GEOGRAPHY";if(n==="channel")return"CHANNEL";if(n==="category")return"CATEGORY";if(n==="status")return"STATUS";
 if(role==="METRIC")return"MEASURE";if(/id|code|key|number/.test(words(name)))return"IDENTIFIER";return"UNKNOWN";
}
function unitFor(name:string,key:string|null,profile:any){
 const n=words(name);if(key==="rate"||/(percent|percentage|pct|rate|margin)/.test(n))return"PERCENT";
 if(/usd|dollar/.test(n))return"USD";if(/eur|euro/.test(n))return"EUR";if(/gbp|pound/.test(n))return"GBP";if(/jpy|yen/.test(n))return"JPY";if(/kes|shilling/.test(n))return"KES";
 if(key&&["revenue","cost","profit","price"].includes(key))return"CURRENCY";if(key==="quantity")return"COUNT";
 if(profile?.min>=0&&profile?.max<=1&&/(ratio|rate|margin)/.test(n))return"PERCENT";return null;
}
function entityFor(c:BusinessConcept){return c==="ORDER"?"ORDER":c==="INVOICE"?"INVOICE":c==="CUSTOMER"?"CUSTOMER":c==="PRODUCT"?"PRODUCT":c==="GEOGRAPHY"?"GEOGRAPHY":null}
function profileOf(data:DashboardSemanticDataset,name:string){
 const p=data.profile?.fields?.[name]??{},values=data.rows.map(r=>r[name]),present=values.filter(v=>v!==null&&v!==undefined&&!(typeof v==="string"&&!v.trim()));
 const nums=present.filter((v):v is number=>typeof v==="number"&&Number.isFinite(v));
 const unique=new Set(present.map(v=>String(v))).size;
 const integerRate=nums.length?nums.filter(Number.isInteger).length/nums.length:null;
 return {rowCount:values.length,present:present.length,missing:values.length-present.length,unique,uniqueRate:present.length?unique/present.length:0,min:nums.length?Math.min(...nums):typeof p.min==="number"?p.min:null,max:nums.length?Math.max(...nums):typeof p.max==="number"?p.max:null,integerRate,negativeCount:nums.length?nums.filter(v=>v<0).length:null,distinctSample:present.slice(0,Math.min(8,present.length)).map(v=>String(v).slice(0,80))};
}
function evidenceFor(col:DashboardColumn,key:string|null,p:ReturnType<typeof profileOf>,identifier:boolean):SemanticEvidence[]{
 const out:SemanticEvidence[]=[];
 if(key)out.push({kind:"HEADER",detail:"The column name matches a recognized business-field pattern.",strength:"STRONG"});
 out.push({kind:"TYPE",detail:"Prepared column type is "+col.dataType+".",strength:"SUPPORTING"});
 out.push({kind:"COMPLETENESS",detail:p.present+" of "+p.rowCount+" rows contain a value.",strength:p.present===p.rowCount?"STRONG":"SUPPORTING"});
 out.push({kind:"CARDINALITY",detail:p.unique+" distinct values among "+p.present+" populated rows.",strength:p.uniqueRate>.98?"SUPPORTING":"WEAK"});
 if(identifier)out.push({kind:"DISTRIBUTION",detail:"Identifier-like naming or near-unique values indicate a grouping key, not an arithmetic measure.",strength:"STRONG"});
 if(col.dataType==="NUMBER"&&p.integerRate!==null)out.push({kind:"DISTRIBUTION",detail:"Numeric distribution: "+Math.round(p.integerRate*100)+"% integer values; "+(p.negativeCount??0)+" negative values.",strength:"SUPPORTING"});
 return out;
}
export function inferSemanticModel(data:DashboardSemanticDataset):SemanticField[]{
 const dateColumns=data.columns.filter(c=>c.dataType==="DATE");
 const dateCandidates=dateColumns.map(column=>{const observed=profileOf(data,column.name);const nameScore=/transaction|order|sale|invoice/.test(words(column.name))?4:/date/.test(words(column.name))?2:1;return {name:column.name,score:nameScore,completeness:observed.rowCount?observed.present/observed.rowCount:0};}).filter(candidate=>candidate.completeness>0);
 dateCandidates.sort((a,b)=>b.score-a.score||b.completeness-a.completeness);
 const preferred=dateCandidates.length&&(dateCandidates.length===1||dateCandidates[0].score!==dateCandidates[1].score||dateCandidates[0].completeness!==dateCandidates[1].completeness)?dateCandidates[0].name:null;
 return data.columns.map(col=>{
  const p=profileOf(data,col.name),key=semanticKey(col.name),identifier=identifierLike(col.name,p.unique,data.rows.length);
  let role:Role="DIMENSION",confidence=.7,reason="Context field inferred from its prepared type and observed values.";
  const evidence=evidenceFor(col,key,p,identifier);
  if(col.dataType==="DATE"&&col.name===preferred){role="DATE";confidence=.97;reason="Primary time candidate supported by prepared date type, field name and observed date coverage."}
  else if(col.dataType==="NUMBER"){
   if(identifier){role="DIMENSION";confidence=.96;reason="Identifier-like values are retained for grouping and excluded from arithmetic."}
   else if(key&&["revenue","cost","profit","quantity","price","rate"].includes(key)){role="METRIC";confidence=.96;reason="Recognized measure name is supported by a numeric prepared column."}
   else if(p.present>0&&p.unique>1&&p.uniqueRate<.98&&!(p.unique<=20&&p.integerRate===1)){role="METRIC";confidence=.8;reason="Observed numeric variation supports a possible measure, but business meaning and aggregation remain unknown."}
   else {role="DIMENSION";confidence=.68;reason="Numeric values are constant, low-cardinality integer codes or nearly unique; arithmetic meaning is not established."}
  }else if(identifier){role="DIMENSION";confidence=.94;reason="Identifier-like field is retained for grouping and joins, not arithmetic."}
  else if(col.dataType==="BOOLEAN"){role="DIMENSION";confidence=.95;reason="Boolean values describe a category or flag, not a continuous measure."}
  else if(col.dataType==="DATE"){role="DIMENSION";confidence=.76;reason="Date field retained as context; it was not selected as the primary time candidate."}
  const businessConcept=concept(key,col.name,role),unit=unitFor(col.name,key,data.profile?.fields?.[col.name]),entity=entityFor(businessConcept);
  if(p.missing>0)evidence.push({kind:"COMPLETENESS",detail:p.missing+" rows have no usable value; calculations requiring complete coverage need a quality check.",strength:"SUPPORTING"});
  return{sourceName:col.name,label:label(col.name),dataType:col.dataType,role,semanticKey:key,businessConcept,unit,entity,confidence,reason,evidence,observed:p};
 });
}
export function inferPeriodMode(data:DashboardSemanticDataset,fields:SemanticField[]){
 const date=fields.find(f=>f.role==="DATE");if(!date)return"SOURCE_FILE";
 const months=new Set<string>();for(const row of data.rows){const t=Date.parse(String(row[date.sourceName]??""));if(Number.isNaN(t))continue;const d=new Date(t);months.add(d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0"));if(months.size>1)return"DATE_FIELD"}
 return"SOURCE_FILE";
}
function aggregation(field:SemanticField):"sum"|"average"{return field.businessConcept==="PRICE"||field.businessConcept==="RATE"?"average":"sum"}
function hasCompleteValues(data:DashboardSemanticDataset,field:SemanticField){return data.rows.length>0&&field.observed.missing===0}
export function inferBusinessOntology(data:DashboardSemanticDataset,fields:SemanticField[]):BusinessOntology{
 const warnings:string[]=[],primaryDate=fields.find(f=>f.role==="DATE")?.sourceName??null,datasetGrain=inferRowGrain(data.rows,fields);
 if(datasetGrain.kind==="UNDETERMINED")warnings.push("Row grain could not be determined safely; identity fields need review.");
 if(!primaryDate)warnings.push("No reliable primary date was inferred; time-based business reasoning is limited.");
 const entities=fields.filter(f=>f.entity).map(f=>({concept:f.entity!,field:f.sourceName,confidence:f.confidence}));
 const measures=fields.filter(f=>f.role==="METRIC").map(f=>({concept:f.businessConcept,field:f.sourceName,aggregation:aggregation(f),unit:f.unit,confidence:f.confidence}));
 const concepts=new Set(fields.map(f=>f.businessConcept)),relationships:BusinessOntology["relationships"]=[];
 const rel=(from:string,relation:string,to:string,e:string)=>relationships.push({from,relation,to,evidence:e});
 const byConcept=(c:BusinessConcept)=>fields.filter(f=>f.businessConcept===c);
 if(concepts.has("REVENUE")&&concepts.has("COST"))rel("REVENUE","is compared with","COST","Both recognized measures exist; their difference is a candidate profitability relationship, not an approved formula.");
 if(concepts.has("PROFIT")&&concepts.has("REVENUE"))rel("PROFIT","is evaluated relative to","REVENUE","Both measures exist; margin analysis still depends on compatible grain, period and calculation basis.");
 if(concepts.has("PRICE")&&concepts.has("QUANTITY")&&concepts.has("REVENUE"))rel("PRICE","interacts with QUANTITY in","REVENUE","All three measures are observed; test row-level compatibility before deriving revenue as price multiplied by quantity.");
 for(const entity of ["CUSTOMER","PRODUCT","ORDER","INVOICE"] as BusinessConcept[]){
  const measuresForEntity=byConcept("REVENUE");
  if(byConcept(entity).length&&measuresForEntity.length){
   const id=byConcept(entity)[0],rev=measuresForEntity[0];
   rel(entity,"can group","REVENUE",hasCompleteValues(data,id)&&hasCompleteValues(data,rev)?"Both fields are populated on every prepared row; this supports grouped analysis, subject to grain and repeated-total checks.":"Both fields exist, but missing values limit safe grouped analysis.");
  }
 }
 // Explicitly surface evidence gaps without inventing missing columns or business rules.
 if(!byConcept("REVENUE").length)warnings.push("No recognized revenue field is present; revenue-based metrics cannot be derived from the current evidence.");
 if(!byConcept("COST").length)warnings.push("No recognized cost field is present; cost-based metrics cannot be derived from the current evidence.");
 const incomplete=fields.filter(f=>f.observed.missing>0);
 if(incomplete.length)warnings.push("Some columns contain missing values; completeness must be considered before using affected measures or dimensions.");
 return{version:1,datasetGrain,primaryDate,entities,measures,relationships,warnings};
}
