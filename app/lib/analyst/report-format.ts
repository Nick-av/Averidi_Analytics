export const ANALYST_PDF_METRIC_LIMIT=30;
export const ANALYST_OVERVIEW_METRIC_LIMIT=20;
export function formatAnalystValue(value:number|null,format="NUMBER"){
 if(value===null||!Number.isFinite(value))return "Unavailable";
 const displayed=format==="PERCENT"?value*100:value;if(!Number.isFinite(displayed))return "Unavailable";
 return displayed.toLocaleString("en-US",{maximumFractionDigits:2})+(format==="PERCENT"?"%":"");
}
export function formatAnalystChange(value:number|null){return value===null||!Number.isFinite(value)?"Not comparable":(value>=0?"+":"")+value.toFixed(1)+"%"}
export function analystCsvCell(value:unknown){
 let text=String(value??"");
 // Quoting alone does not stop spreadsheet formula execution. Preserve numeric negatives.
 if(typeof value==="string"&&(/^[\t\r\n]/.test(text)||/^[\s\uFEFF]*[=+\-@]/.test(text)))text="'"+text;
 return /[",\n\r]/.test(text)?'"'+text.replaceAll('"','""')+'"':text;
}
