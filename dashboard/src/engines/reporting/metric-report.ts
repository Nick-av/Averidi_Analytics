import type {DashboardWidgetData} from '../visualization/widgets';
function cell(value:unknown){const text=value===null||value===undefined?'':String(value);return '"'+(/^[\s]*[=+@-]/.test(text)?"'"+text:text).replaceAll('"','""')+'"';}
export function exportDashboardMetricReport(data:DashboardWidgetData&{analysisId:string;versionId:string;sourceChecksum:string;customMeasures?:ReadonlyArray<{id:string;name:string;field:string;aggregation:string;format:string;value:number|null;status:'READY'|'UNAVAILABLE';reason:string|null;rows:number}>},pages:ReadonlyArray<{id:string;name:string;widgets:ReadonlyArray<{widgetId:string;x:number;y:number;width:number;height:number}>}> = []){
 const placementByWidget=new Map(pages.flatMap(page=>page.widgets.map(placement=>[placement.widgetId,{page:page.name,pageId:page.id,...placement}] as const)));
 const rows:unknown[][]=[['Widget','Metric','Group','Value','Status','Reason','Currency','Source version','Source checksum','Source fields','Rows','Formula','Definition version','Filters','Analysis','Comparison mode','Current from','Current through','Comparison from','Comparison through','Partial period aligned','Source processed at','Metrics calculated at','Previous value','Absolute change','Relative change','Missing group','Measurement unit','Visual domain','Visual section','Chart role','Chart dimension','Date grouping','Missing-dimension policy','Breakdown ordering','Chart group limit','Layout page','Layout page id','Grid column','Grid row','Grid width','Grid height','Record type','Dataset note']];
 for(const w of data.widgets){
  const placement=placementByWidget.get(w.id);
  const visualization=data.visualization;
  const visualSection=visualization?.sections.kpis.includes(w.id)?'KPI':visualization?.sections.trends.includes(w.id)?'TREND':visualization?.sections.breakdowns.includes(w.id)?'BREAKDOWN':'';
  const chart='chart' in w ? w.chart : undefined;
  const chartPolicy=visualization?.chartPolicy;
  const values=w.kind==='KPI'?[{label:'',value:w.outcome.value,status:w.outcome.status,reason:w.outcome.reason,rowCount:w.outcome.lineage.rowCount,comparison:data.analysis.comparison?.[w.metricKey],missing:false}]:w.series;
  const periods=data.analysis.comparisonPeriods;
  for(const p of values)rows.push([w.title,w.metricKey,p.label,p.value,p.status,p.reason,w.outcome.lineage.currency,data.versionId,data.sourceChecksum,w.outcome.lineage.fields.join('; '),p.rowCount,w.outcome.definition.formula,w.outcome.lineage.definitionVersion,JSON.stringify(w.outcome.lineage.filters),data.analysisId,periods?.mode,periods?.current.start,periods?.current.end,periods?.previous.start,periods?.previous.end,periods?String(periods.partial):'',w.outcome.lineage.refreshedAt,w.outcome.lineage.calculatedAt,p.comparison?.previous,p.comparison?.absolute,p.comparison?.percentage,w.kind==='KPI'?'':String(p.missing),w.outcome.lineage.unit,visualization?.domain,visualSection,chart?.role,chart?.dimension.field,chartPolicy?.dateGrouping,chartPolicy?.missingDimension,chartPolicy?.breakdownOrdering,chartPolicy?.maxGroups,placement?.page,placement?.pageId,placement?placement.x+1:'',placement?placement.y+1:'',placement?.width,placement?.height,'Metric','']);
 }
 for(const measure of data.customMeasures??[]){
  const row=Array(rows[0].length).fill('');
  row[0]='Additional Sales measure';row[1]=measure.name;row[3]=measure.value;
  row[4]=measure.status;row[5]=measure.reason;row[7]=data.versionId;
  row[8]=data.sourceChecksum;row[9]=measure.field;row[10]=measure.rows;
  row[11]=`${measure.aggregation}(${measure.field})`;row[27]=measure.format;
  row[42]='Additional Sales measure';rows.push(row);
 }
 for(const note of data.analysis.notes??[])rows.push([...Array(rows[0].length-2).fill(''),'Dataset note',note]);
 return '\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}
