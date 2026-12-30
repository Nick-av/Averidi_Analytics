import type {DashboardRow} from '../ingestion/ingest';

const present=(value:unknown)=>value!==null&&value!==undefined&&String(value).trim()!=='';
const numeric=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value);

/**
 * Aggregates a measure by a verified document key without joining raw populations.
 * SINGLE_PER_DOCUMENT accepts exactly one populated amount per document.
 * SUM_DISTINCT_ROWS sums sparse adjustment entries only when a complete unique row key proves each entry is a distinct record.
 */
export function aggregateFinanceDocumentMeasure(
 rows:DashboardRow[],
 documentField:string,
 measureField:string,
 rowIdentityFields:string[],
 mode:'SINGLE_PER_DOCUMENT'|'SUM_DISTINCT_ROWS',
 requireEveryDocument=true
):Map<string,number>|null{
 if(!rows.length||!documentField||!measureField||!rows.every(row=>present(row[documentField])))return null;
 const identityIsValid=mode==='SINGLE_PER_DOCUMENT'||(
  rowIdentityFields.length>0&&
  rowIdentityFields.every(field=>rows.every(row=>present(row[field])))&&
  new Set(rows.map(row=>JSON.stringify(rowIdentityFields.map(field=>row[field])))).size===rows.length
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

export function financeDocumentMapsMatch(left:Map<string,number>|null,right:Map<string,number>|null,close:(a:number,b:number)=>boolean):boolean{
 if(!left||!right||left.size===0||left.size!==right.size)return false;
 for(const [key,value] of left){const other=right.get(key);if(other===undefined||!close(value,other))return false;}
 return true;
}
