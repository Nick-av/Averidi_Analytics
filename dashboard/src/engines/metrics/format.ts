export type DashboardMetricDisplayFormat="CURRENCY"|"COUNT"|"PERCENT"|"MULTIPLE";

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
   :format==="MULTIPLE"
    ?{minimumFractionDigits:1,maximumFractionDigits:2}
    :{maximumFractionDigits:4};
 return new Intl.NumberFormat(locale,options).format(value)+(format==="MULTIPLE"?"x":"");
}
