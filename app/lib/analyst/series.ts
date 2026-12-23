import { AnalystInputError } from "./input-error";
import {assessMonthlyHistory} from "./period-quality";
import { db } from "@/lib/db/prisma";
import { executeAnalystPlan,loadDatasetRows,type AnalystPlan } from "./engine";
import type { AnalystRow } from "./ingest";

export type SeriesPoint={versionId:string;version:number;periodStart:Date;periodEnd:Date;value:number;sourceFile:string;periodLabel:string};
type Metric={id:string;fieldName:string;aggregation:string;name:string};
function metricPlan(metric:Metric):AnalystPlan{return {canAnswer:true,reason:"",tool:"aggregate",metricField:metric.fieldName,dimensionField:null,dateField:null,aggregation:metric.aggregation as AnalystPlan["aggregation"],periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10}}
function monthKey(value:unknown){const t=Date.parse(String(value??""));if(Number.isNaN(t))return null;const d=new Date(t);return d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")}
function monthBounds(key:string){const [y,m]=key.split("-").map(Number),start=new Date(Date.UTC(y,m-1,1)),end=new Date(Date.UTC(y,m,1)-1);return {start,end}}

export async function metricSeries(datasetId:string,metricId:string){
  const dataset=await db.analyticsDataset.findUnique({where:{id:datasetId},include:{fields:{where:{approvedAt:{not:null},role:{not:"IGNORE"}}},metrics:{where:{id:metricId,active:true,approvedAt:{not:null}}},versions:{where:{status:"APPROVED",approvedAt:{not:null}},orderBy:{version:"desc"},take:36}}});
  const metric=dataset?.metrics[0];if(!dataset||!metric)throw new AnalystInputError("Approved metric not found.");
  const points:SeriesPoint[]=[],dateFields=dataset.fields.filter(f=>f.role==="DATE");
  if(dataset.periodMode==="DATE_FIELD"){
    if(dateFields.length!==1)throw new AnalystInputError("Time-based analytics require one inferred primary date field.");
    const version=dataset.versions[0];if(!version)throw new AnalystInputError("Approved dataset version not found.");
    const rows=await loadDatasetRows(version.path),groups=new Map<string,AnalystRow[]>();
    for(const row of rows){const key=monthKey(row[dateFields[0].sourceName]);if(!key)continue;const bucket=groups.get(key)||[];bucket.push(row);groups.set(key,bucket)}
    for(const [key,bucket] of groups){try{const result=executeAnalystPlan(bucket,metricPlan(metric),dataset.fields).result as {value:number};if(Number.isFinite(Number(result.value))){const b=monthBounds(key);points.push({versionId:version.id,version:version.version,periodStart:b.start,periodEnd:b.end,value:Number(result.value),sourceFile:version.sourceFileName,periodLabel:key})}}catch{}}
  }else{
    const snapshots=new Map<string,SeriesPoint>();
    for(const version of [...dataset.versions].reverse()){
      const rows=await loadDatasetRows(version.path);
      try{
        const result=executeAnalystPlan(rows,metricPlan(metric),dataset.fields).result as {value:number};
        if(!Number.isFinite(Number(result.value)))continue;
        const observed=dateFields.length===1?[...new Set(rows.map(row=>monthKey(row[dateFields[0].sourceName])).filter((x):x is string=>!!x))]:[];
        const key=observed.length===1?observed[0]:null,b=key?monthBounds(key):{start:version.importedAt,end:version.importedAt};
        const point={versionId:version.id,version:version.version,periodStart:b.start,periodEnd:b.end,value:Number(result.value),sourceFile:version.sourceFileName,periodLabel:key??"Snapshot v"+version.version};snapshots.set(key??"version:"+version.id,point);
      }catch{}
    }
    points.push(...snapshots.values());
  }
  points.sort((a,b)=>a.periodStart.getTime()-b.periodStart.getTime()||a.version-b.version);
  return {dataset,metric,points,periodQuality:assessMonthlyHistory(points)};
}

