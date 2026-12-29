export type ExportableDashboardDefinition = {
  name:string;
  template:string;
  widgets:ReadonlyArray<{title:string;metricKey:string;kind:string;visible:boolean;order:number}>;
  datasetNotes?:ReadonlyArray<string>;
};

function csvCell(value: string): string {
  // Prevent spreadsheet-formula execution when CSV is opened in Excel.
  const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"','""') + '"';
}

export function exportDashboardDefinitionCsv(config: ExportableDashboardDefinition): string {
  const header=["Dashboard","Template","Widget","Metric","Chart","Visible","Position","Record type","Dataset note"];
  const lines=[header.map(csvCell).join(",")];
  for(const widget of [...config.widgets].sort((a,b)=>a.order-b.order)){
    const row=[config.name,config.template,widget.title,widget.metricKey,widget.kind,String(widget.visible),String(widget.order+1),"Widget",""];
    lines.push(row.map(csvCell).join(","));
  }
  for(const note of config.datasetNotes??[])lines.push(["","","","","","","","Dataset note",note].map(csvCell).join(","));
  return "\uFEFF"+lines.join("\r\n")+"\r\n";
}
