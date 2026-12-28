export type DashboardMetricDisplayFormat="CURRENCY"|"COUNT"|"PERCENT"|"MULTIPLE"|"HOURS"|"COMPLETED_PER_HOUR"|"HOURS_PER_COMPLETION";

/** Format governed metric values without conflating ratios, percentages and counts. */
export function formatDashboardMetricValue(
 value:number|null,
 format:DashboardMetricDisplayFormat,
 locale="en-US",
 currency:string|null=null
):string{
 if(value===null||!Number.isFinite(value))return "Unavailable";
 const options:Intl.NumberFormatOptions=format==="CURRENCY"&&currency
  ?{style:"currency",currency}
  :format==="PERCENT"
   ?{style:"percent",maximumFractionDigits:2}
   :format==="MULTIPLE"||format==="COMPLETED_PER_HOUR"||format==="HOURS_PER_COMPLETION"
    ?{minimumFractionDigits:1,maximumFractionDigits:2}
    :{maximumFractionDigits:4};
 const formatted=new Intl.NumberFormat(locale,options).format(value);
 if(format==="MULTIPLE")return formatted+"x";
 if(format==="HOURS")return formatted+" h";
 if(format==="COMPLETED_PER_HOUR")return formatted+" completions/h";
 if(format==="HOURS_PER_COMPLETION")return formatted+" h/completion";
 return formatted;
}
