import { PDFDocument,rgb,type PDFPage,type PDFImage } from "@cantoo/pdf-lib";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { BRAND } from "@/lib/brand";
import { createAnalystReportFonts,wrapAnalystReportText } from "./report-fonts";
import { formatAnalystValue as fmt,formatAnalystChange as pct } from "./report-format";
import type { loadAnalystBusinessSummary } from "./business-summary";

export async function renderAnalystBusinessReport(summary:Awaited<ReturnType<typeof loadAnalystBusinessSummary>>,preparedFor:string){
 const {cards,coverage,anomalies,forecasts}=summary;
 const blocks:Array<{text:string;heading?:boolean}>=[];
 const heading=(text:string)=>blocks.push({text,heading:true}),paragraph=(text:string)=>blocks.push({text});
 heading("Business Analytics Report");paragraph("Prepared for: "+preparedFor);paragraph("Generated: "+new Date().toISOString().replace("T"," ").slice(0,16)+" UTC");
 paragraph("Figures are calculated from approved datasets by Averidi's deterministic analytics engine. Forecasts are estimates and anomaly flags are statistical signals, not causal conclusions.");
 heading("Report coverage");paragraph(`Selected ${coverage.selectedMetrics} of ${coverage.totalMetrics} approved active metrics. PDF limit: ${coverage.limit} metrics, ordered by dataset name, metric name, then metric ID. ${coverage.omittedMetrics} metrics omitted by this limit; failed calculations: ${coverage.failedMetrics}; selected metrics with unavailable values: ${coverage.unavailableMetrics}. Export the verified CSV for all metrics and their status.`);paragraph("Signal sections show up to 20 current anomaly flags and 20 current forecasts, most recent first. Signals can cover metrics outside the selected KPI list.");
 heading("Executive summary");
 if(!cards.length)paragraph("No approved active metrics are available yet.");
 else{const movers=cards.filter(c=>c.change!==null).sort((a,b)=>Math.abs(b.change!)-Math.abs(a.change!)).slice(0,5);paragraph(`${cards.filter(c=>c.status==="READY").length} selected metrics have calculated values. Showing ${anomalies.length} current statistical anomaly flags and ${forecasts.length} current forecasts.`);if(movers.length)paragraph("Largest measured movements among selected metrics: "+movers.map(c=>c.name+" "+pct(c.change)).join("; ")+".");}
 heading("Key performance indicators");
 for(const c of cards){
  paragraph(c.datasetName+" · "+c.name+" - "+c.status);
  paragraph("Current: "+fmt(c.current,c.format)+(c.currentPeriod?" ("+c.currentPeriod+")":"")+"; previous: "+fmt(c.previous,c.format)+(c.previousPeriod?" ("+c.previousPeriod+")":"")+"; change: "+pct(c.change)+(c.goal?"; target: "+fmt(c.goal.target,c.format):""));
  if(c.sourceFile)paragraph("Source: "+c.sourceFile+"; version "+c.sourceVersionId);
  if(c.notes.length)paragraph("Notes: "+c.notes.join(" "));
 }
 heading("Items needing attention");if(!anomalies.length)paragraph("No current statistical anomaly is flagged. Stored signals from earlier versions are excluded.");
 for(const a of anomalies)paragraph(a.dataset.name+" · "+a.metric.name+": observed "+fmt(a.value,a.metric.format)+(a.expected===null?"":" versus historical center "+fmt(a.expected,a.metric.format))+". Review the evidence before drawing a business conclusion.");
 heading("Forecast outlook");if(!forecasts.length)paragraph("No eligible metric has a current stored forecast. Stored signals from earlier versions are excluded.");
 for(const f of forecasts){try{const r=JSON.parse(f.resultJson),values=Array.isArray(r.forecast)?r.forecast.slice(0,6).map((p:{step:number;value:number})=>"period "+p.step+" "+fmt(p.value,f.metric.format)).join(", "):"";paragraph(f.dataset.name+" · "+f.metric.name+": "+(values||"Forecast evidence is unavailable.")+".")}catch{paragraph(f.dataset.name+" · "+f.metric.name+": forecast evidence could not be read.")}}
 heading("Interpretation boundaries");paragraph("Measured associations, changes, contributions and statistical signals do not establish causation. Predictive performance is historical and can change as business conditions change. Open the source evidence before making material decisions.");
 const pdf=await PDFDocument.create(),fonts=await createAnalystReportFonts(pdf,blocks.map(b=>b.text).join(" ")+BRAND.name+BRAND.descriptor+"Page of Font coverage: Unsupported characters are shown by Unicode code point. ");
 if(fonts.unsupported.length){heading("Font coverage");paragraph("Unsupported characters are shown by Unicode code point: "+fonts.unsupported.join(", ")+". Original names remain available in the UTF-8 CSV export.");}
 const W=612,H=792,M=52,BLACK=rgb(.08,.08,.08),MUTED=rgb(.4,.4,.4),LINE=rgb(.84,.84,.84);let page:PDFPage,y=0,logo:PDFImage|undefined;
 try{logo=await pdf.embedPng(await readFile(path.join(process.cwd(),"public",BRAND.logoPath.replace(/^\//,""))))}catch{/* Text brand is the supported fallback. */}
 const newPage=()=>{page=pdf.addPage([W,H]);y=H-M;if(logo){const scale=Math.min(150/logo.width,40/logo.height);page.drawImage(logo,{x:M,y:y-32,width:logo.width*scale,height:logo.height*scale})}else fonts.draw(page,"AVERIDI",M,y-20,20,BLACK,true);y-=54;page.drawLine({start:{x:M,y},end:{x:W-M,y},thickness:.7,color:LINE});y-=22};
 newPage();
 for(const [index,block] of blocks.entries()){
  const size=block.heading?13:9,lineHeight=block.heading?18:13,lines=wrapAnalystReportText(block.text,t=>fonts.width(t,size,block.heading),W-M*2);
  // Keep short paragraphs together and headings with the following paragraph.
  const next=blocks[index+1],following=block.heading&&next?Math.min(4,wrapAnalystReportText(next.text,t=>fonts.width(t,next.heading?13:9,next.heading),W-M*2).length)*13+8:0;
  if((block.heading||lines.length<=4)&&y-lines.length*lineHeight-following<55)newPage();
  for(const [lineIndex,line] of lines.entries()){if(y-lineHeight<55||(lines.length>1&&(lineIndex===0||lineIndex===lines.length-2)&&y-lineHeight*2<55))newPage();fonts.draw(page!,line,M,y,size,BLACK,block.heading);y-=lineHeight}y-=block.heading?8:7;
 }
 const pages=pdf.getPages();for(const [index,p] of pages.entries()){p.drawLine({start:{x:M,y:38},end:{x:W-M,y:38},thickness:.6,color:LINE});fonts.draw(p,BRAND.name+" · "+BRAND.descriptor,M,24,7.5,MUTED);const mark="Page "+(index+1)+" of "+pages.length;fonts.draw(p,mark,W-M-fonts.width(mark,7.5),24,7.5,MUTED)}
 pdf.setTitle("Averidi Business Analytics Report");pdf.setAuthor(BRAND.name);return pdf.save();
}
