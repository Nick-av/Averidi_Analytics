import type {MetricOutcome} from "../metrics/metric-engine";
import {generateDashboardConfig,type DashboardConfig} from "../generation/dashboard-templates";

/** Canonical Sales panels replace obsolete visual layouts while retaining saved extra widgets for exports/tools. */
export function salesPresentationConfig(stored:DashboardConfig,metrics:MetricOutcome[],dimensions:readonly {field:string;role:'DATE'|'DIMENSION';concept?:string}[]):DashboardConfig{
 if(stored.template!=='SALES')return stored;
 const canonical=generateDashboardConfig('SALES',metrics,stored.name,false,false,false,dimensions);
 const ids=new Set(canonical.widgets.map(widget=>widget.id));
 const extras=stored.widgets.filter(widget=>!ids.has(widget.id));
 return {...canonical,widgets:[...canonical.widgets,...extras].slice(0,30).map((widget,order)=>({...widget,order}))};
}
