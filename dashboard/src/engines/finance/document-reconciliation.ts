import type {DashboardRow} from '../ingestion/ingest';

const present=(value:unknown)=>value!==null&&value!==undefined&&String(value).trim()!=='';
const numeric=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value);

/**
 * Aggregates a measure by a verified document key without joining raw populations.
 * SINGLE_PER_DOCUMENT accepts exactly one populated amount per document.
 * SUM_DISTINCT_ROWS sums sparse adjustment entries when a complete unique row key proves distinct records, or when the caller explicitly permits a population with exactly one row per document.
 */
export function aggregateFinanceDocumentMeasure(
 rows:DashboardRow[],
 documentField:string,
 measureField:string,
 rowIdentityFields:string[],
 mode:'SINGLE_PER_DOCUMENT'|'SUM_DISTINCT_ROWS',
 requireEveryDocument=true,
 allowSingleRowPerDocument=false
):Map<string,number>|null{
 if(!rows.length||!documentField||!measureField||!rows.every(row=>present(row[documentField])))return null;
 const identityIsValid=mode==='SINGLE_PER_DOCUMENT'||(
  (rowIdentityFields.length>0&&
   rowIdentityFields.every(field=>rows.every(row=>present(row[field])))&&
   new Set(rows.map(row=>JSON.stringify(rowIdentityFields.map(field=>row[field])))).size===rows.length)||
  (allowSingleRowPerDocument&&new Set(rows.map(row=>String(row[documentField]))).size===rows.length)
 );
 if(!identityIsValid)return null;
 const grouped=new Map<string,number[]>();
 for(const row of rows){
  const document=String(row[documentField]),raw=row[measureField];
  if(!present(raw))continue;
  if(!numeric(raw))return null;
  grouped.set(document,[...(grouped.get(document)??[]),raw]);
 }
 if(!grouped.size)return null;
 const result=new Map<string,number>();
 const documents=new Set(rows.map(row=>String(row[documentField])));
 for(const document of documents){
  const values=grouped.get(document)??[];
  if(mode==='SINGLE_PER_DOCUMENT'&&values.length!==1)return null;
  if(mode==='SUM_DISTINCT_ROWS'&&values.length===0&&requireEveryDocument)return null;
  if(mode==='SUM_DISTINCT_ROWS'&&values.length===0)continue;
  const total=mode==='SINGLE_PER_DOCUMENT'?values[0]!:values.reduce((sum,value)=>sum+value,0);
  if(!Number.isFinite(total))return null;
  result.set(document,total);
 }
 return result;
}


/**
 * Collapses a repeated document-level total to one value per document.
 * Every source row must have the same complete document key and a numeric measure;
 * conflicting values within a document are rejected rather than summed.
 */
export function aggregateFinanceRepeatedDocumentTotal(
 rows:DashboardRow[],
 documentField:string,
 measureField:string
):Map<string,number>|null{
 if(!rows.length||!documentField||!measureField||!rows.every(row=>present(row[documentField])&&numeric(row[measureField])))return null;
 const grouped=new Map<string,number[]>();
 for(const row of rows){
  const key=String(row[documentField]),value=row[measureField] as number;
  grouped.set(key,[...(grouped.get(key)??[]),value]);
 }
 const result=new Map<string,number>();
 for(const [document,values] of grouped){
  if(!values.length||values.some(value=>value!==values[0]))return null;
  result.set(document,values[0]!);
 }
 return result.size?result:null;
}


export type FinanceRefundParentReference={field:string;documentRole:'ORDER'|'INVOICE'|'TRANSACTION'};

/** Detect an explicit reference from a refund record back to its original business document. */
export function identifyFinanceRefundParentReference(fields:readonly string[]):FinanceRefundParentReference|null{
 const candidates=fields.flatMap(field=>{
  const normalized=field.normalize('NFKC').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ').replace(/\s+/g,' ').trim();
  const match=normalized.match(/^(?:original|parent|source|related|refunded)\s+(order|invoice|transaction)\s+(?:id|number|no|reference)$/);
  return match?[{field,documentRole:match[1].toUpperCase() as FinanceRefundParentReference['documentRole']}]:[];
 });
 return candidates.length===1?candidates[0]:null;
}

export function isFinanceRefundSpecificIdentityField(field:string):boolean{
 const normalized=field.normalize('NFKC').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ').replace(/\s+/g,' ').trim();
 return /(?:refund|credit note|credit memo).*\b(?:id|number|no|reference|key)$/.test(normalized);
}

/** Prefer a unique refund-record identifier; otherwise use an established unique row key. */
export function financeRefundIdentityFields(rows:DashboardRow[],refundField:string,sourceFields:readonly string[],preferredFields:readonly string[]=[]):string[]|null{
 const refundRows=rows.filter(row=>present(row[refundField]));
 if(!refundRows.length)return null;
 const unique=(fields:readonly string[])=>fields.length>0&&fields.every(field=>refundRows.every(row=>present(row[field])))&&new Set(refundRows.map(row=>JSON.stringify(fields.map(field=>row[field])))).size===refundRows.length;
 const candidates=sourceFields.filter(isFinanceRefundSpecificIdentityField);
 const verified=candidates.find(field=>unique([field]));
 if(verified)return [verified];
 if(unique(preferredFields))return [...preferredFields];
 return null;
}

/**
 * Links sparse refund records to the original document population using an explicit
 * original-document reference. Multiple partial refunds are accepted only when each
 * refund row has a complete, unique record identity and every parent reference resolves.
 */
export function aggregateFinanceRefundsToOriginalDocument(
 rows:DashboardRow[],
 documentField:string,
 baseMeasureField:string,
 refundField:string,
 originalReferenceField:string,
 refundIdentityFields:string[]
):Map<string,number>|null{
 if(!rows.length||!documentField||!baseMeasureField||!refundField||!originalReferenceField||!refundIdentityFields.length)return null;
 const baseDocuments=new Set(rows.filter(row=>present(row[documentField])&&numeric(row[baseMeasureField])).map(row=>String(row[documentField])));
 if(!baseDocuments.size)return null;
 const refundRows=rows.filter(row=>present(row[refundField]));
 if(!refundRows.length||!refundRows.every(row=>numeric(row[refundField])&&present(row[originalReferenceField])))return null;
 if(!refundIdentityFields.every(field=>refundRows.every(row=>present(row[field])))||
  new Set(refundRows.map(row=>JSON.stringify(refundIdentityFields.map(field=>row[field])))).size!==refundRows.length)return null;
 const totals=new Map<string,number>();
 for(const row of refundRows){
  const originalDocument=String(row[originalReferenceField]);
  if(!baseDocuments.has(originalDocument))return null;
  const next=(totals.get(originalDocument)??0)+(row[refundField] as number);
  if(!Number.isFinite(next))return null;
  totals.set(originalDocument,next);
 }
 return totals.size?totals:null;
}

/** Detect an explicit reference from a return record back to its original business document. */
export function identifyFinanceReturnParentReference(fields:readonly string[]):FinanceRefundParentReference|null{
 const candidates=fields.flatMap(field=>{
  const normalized=field.normalize('NFKC').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ').replace(/\s+/g,' ').trim();
  const match=normalized.match(/^(?:original|parent|source|related|returned)\s+(order|invoice|transaction)\s+(?:id|number|no|reference)$/);
  return match?[{field,documentRole:match[1].toUpperCase() as FinanceRefundParentReference['documentRole']}]:[];
 });
 return candidates.length===1?candidates[0]:null;
}

export function isFinanceReturnSpecificIdentityField(field:string):boolean{
 const normalized=field.normalize('NFKC').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ').replace(/\s+/g,' ').trim();
 return /(?:return|rma|credit note|credit memo).*(?:\b(?:id|number|no|reference|key)|\bline\s+(?:id|number|no|key))$/.test(normalized);
}

/** Prefer a unique return-record identifier; otherwise use an established unique row key. */
export function financeReturnIdentityFields(rows:DashboardRow[],returnField:string,sourceFields:readonly string[],preferredFields:readonly string[]=[]):string[]|null{
 const returnRows=rows.filter(row=>present(row[returnField]));
 if(!returnRows.length)return null;
 const unique=(fields:readonly string[])=>fields.length>0&&fields.every(field=>returnRows.every(row=>present(row[field])))&&new Set(returnRows.map(row=>JSON.stringify(fields.map(field=>row[field])))).size===returnRows.length;
 const verified=sourceFields.filter(isFinanceReturnSpecificIdentityField).find(field=>unique([field]));
 if(verified)return [verified];
 return unique(preferredFields)?[...preferredFields]:null;
}

/** Links sparse return records to original documents using verified return identities. */
export function aggregateFinanceReturnsToOriginalDocument(
 rows:DashboardRow[],
 documentField:string,
 baseMeasureField:string|null,
 returnField:string,
 originalReferenceField:string,
 returnIdentityFields:string[]
):Map<string,number>|null{
 if(!rows.length||!documentField||!returnField||!originalReferenceField||!returnIdentityFields.length)return null;
 const baseDocuments=new Set(rows.filter(row=>present(row[documentField])&&(
  (baseMeasureField!==null&&numeric(row[baseMeasureField]))||!present(row[returnField])
 )).map(row=>String(row[documentField])));
 if(!baseDocuments.size)return null;
 const returnRows=rows.filter(row=>present(row[returnField]));
 if(!returnRows.length||!returnRows.every(row=>numeric(row[returnField])&&present(row[originalReferenceField])))return null;
 if(!returnIdentityFields.every(field=>returnRows.every(row=>present(row[field])))||
  new Set(returnRows.map(row=>JSON.stringify(returnIdentityFields.map(field=>row[field])))).size!==returnRows.length)return null;
 const totals=new Map<string,number>();
 for(const row of returnRows){
  const originalDocument=String(row[originalReferenceField]);
  if(!baseDocuments.has(originalDocument))return null;
  const next=(totals.get(originalDocument)??0)+(row[returnField] as number);
  if(!Number.isFinite(next))return null;
  totals.set(originalDocument,next);
 }
 return totals.size?totals:null;
}

export function isFinanceDiscountSpecificIdentityField(field:string):boolean{
 const normalized=field.normalize('NFKC').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ').replace(/\s+/g,' ').trim();
 return /(?:discount|coupon|promotion|promo).*\b(?:id|number|no|reference|key)$/.test(normalized);
}

/** Prefer a unique discount-record identifier; otherwise use an established unique row key. */
export function financeDiscountIdentityFields(rows:DashboardRow[],discountField:string,sourceFields:readonly string[],preferredFields:readonly string[]=[]):string[]|null{
 const discountRows=rows.filter(row=>present(row[discountField]));
 if(!discountRows.length)return null;
 const unique=(fields:readonly string[])=>fields.length>0&&fields.every(field=>discountRows.every(row=>present(row[field])))&&new Set(discountRows.map(row=>JSON.stringify(fields.map(field=>row[field])))).size===discountRows.length;
 const candidates=sourceFields.filter(isFinanceDiscountSpecificIdentityField);
 const verified=candidates.find(field=>unique([field]));
 if(verified)return [verified];
 if(unique(preferredFields))return [...preferredFields];
 return null;
}

/** Links sparse discount records to original documents and sums distinct partial discounts. */
export function aggregateFinanceDiscountsToOriginalDocument(
 rows:DashboardRow[],
 documentField:string,
 baseMeasureField:string,
 discountField:string,
 originalReferenceField:string,
 discountIdentityFields:string[]
):Map<string,number>|null{
 return aggregateFinanceRefundsToOriginalDocument(rows,documentField,baseMeasureField,discountField,originalReferenceField,discountIdentityFields);
}

export function identifyFinanceDiscountParentReference(fields:readonly string[]):FinanceRefundParentReference|null{
 const candidates=fields.flatMap(field=>{
  const normalized=field.normalize('NFKC').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_./-]+/g,' ').replace(/\s+/g,' ').trim();
  const match=normalized.match(/^(?:original|parent|source|related)\s+(order|invoice|transaction)\s+(?:id|number|no|reference)$/);
  return match?[{field,documentRole:match[1].toUpperCase() as FinanceRefundParentReference['documentRole']}]:[];
 });
 return candidates.length===1?candidates[0]:null;
}

export function financeDocumentMapsMatch(left:Map<string,number>|null,right:Map<string,number>|null,close:(a:number,b:number)=>boolean):boolean{
 if(!left||!right||left.size===0||left.size!==right.size)return false;
 for(const [key,value] of left){const other=right.get(key);if(other===undefined||!close(value,other))return false;}
 return true;
}
