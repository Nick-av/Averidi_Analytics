import { AnalystInputError } from "./input-error";
import { db } from "@/lib/db/prisma";
import { loadDatasetRows,executeAnalystPlan,type AnalystPlan } from "./engine";
import { evaluateRelationship,safeJoin } from "./relationships";

export async function discoverWorkspaceRelationships(workspaceId:string){
 await db.analystDatasetRelationship.updateMany({where:{workspaceId},data:{status:"STALE"}});
 const datasets=await db.analyticsDataset.findMany({where:{workspaceId,active:true},include:{fields:{where:{approvedAt:{not:null},role:{not:"IGNORE"}}},versions:{where:{status:"APPROVED",approvedAt:{not:null}},orderBy:{version:"desc"},take:1}}});
 let verified=0;
 for(let i=0;i<datasets.length;i++)for(let j=i+1;j<datasets.length;j++){
  const a=datasets[i],b=datasets[j],av=a.versions[0],bv=b.versions[0];if(!av||!bv)continue;
  const [ar,br]=await Promise.all([loadDatasetRows(av.path),loadDatasetRows(bv.path)]);let best:any=null;
  for(const af of a.fields)for(const bf of b.fields){const candidate=evaluateRelationship(ar,br,af,bf);if(candidate&&(!best||candidate.confidence>best.confidence))best=candidate}
  if(!best)continue;
  await db.analystDatasetRelationship.upsert({where:{fromDatasetId_toDatasetId_fromField_toField:{fromDatasetId:a.id,toDatasetId:b.id,fromField:best.fromField,toField:best.toField}},create:{workspaceId,fromDatasetId:a.id,toDatasetId:b.id,fromField:best.fromField,toField:best.toField,cardinality:best.cardinality,confidence:best.confidence,status:"VERIFIED",evidenceJson:JSON.stringify(best)},update:{cardinality:best.cardinality,confidence:best.confidence,status:"VERIFIED",evidenceJson:JSON.stringify(best)}});
  verified++;
 }
 return{verified};
}
export async function executeCrossDatasetPlan(workspaceId:string,metricDatasetId:string,dimensionDatasetId:string,plan:AnalystPlan){
 const relation=await db.analystDatasetRelationship.findFirst({where:{workspaceId,status:"VERIFIED",OR:[{fromDatasetId:metricDatasetId,toDatasetId:dimensionDatasetId},{fromDatasetId:dimensionDatasetId,toDatasetId:metricDatasetId}]},orderBy:{confidence:"desc"}});
 if(!relation||relation.confidence<.8)throw new AnalystInputError("Analyst could not verify a safe relationship between these datasets.");
 const datasets=await db.analyticsDataset.findMany({where:{id:{in:[metricDatasetId,dimensionDatasetId]},workspaceId,active:true},include:{fields:{where:{approvedAt:{not:null},role:{not:"IGNORE"}}},versions:{where:{status:"APPROVED",approvedAt:{not:null}},orderBy:{version:"desc"},take:1}}});
 const metricDs=datasets.find(d=>d.id===metricDatasetId),dimDs=datasets.find(d=>d.id===dimensionDatasetId);if(!metricDs?.versions[0]||!dimDs?.versions[0])throw new AnalystInputError("Both datasets need approved prepared versions.");
 const [mr,dr]=await Promise.all([loadDatasetRows(metricDs.versions[0].path),loadDatasetRows(dimDs.versions[0].path)]);
 const forward=relation.fromDatasetId===metricDatasetId;
 const rel={fromField:forward?relation.fromField:relation.toField,toField:forward?relation.toField:relation.fromField,cardinality:(forward?relation.cardinality:relation.cardinality==="ONE_TO_MANY"?"MANY_TO_ONE":relation.cardinality==="MANY_TO_ONE"?"ONE_TO_MANY":"ONE_TO_ONE") as any,confidence:relation.confidence,matchedKeys:0,fromCoverage:0,toCoverage:0,fromUnique:forward?["ONE_TO_ONE","ONE_TO_MANY"].includes(relation.cardinality):["ONE_TO_ONE","MANY_TO_ONE"].includes(relation.cardinality),toUnique:forward?["ONE_TO_ONE","MANY_TO_ONE"].includes(relation.cardinality):["ONE_TO_ONE","ONE_TO_MANY"].includes(relation.cardinality)};
 if(!rel.toUnique)throw new AnalystInputError("This relationship would duplicate the selected metric dataset. Choose a metric from the many-side dataset or use separate analysis.");
 const fromField=metricDs.fields.find(f=>f.sourceName===rel.fromField),toField=dimDs.fields.find(f=>f.sourceName===rel.toField);
 if(!fromField||!toField)throw new AnalystInputError("The relationship fields are no longer approved. Prepare both datasets again.");
 const currentRelation=evaluateRelationship(mr,dr,fromField,toField);
 if(!currentRelation||!currentRelation.toUnique)throw new AnalystInputError("The current dataset versions no longer support the previously verified relationship.");
 const joined=safeJoin(mr,dr,currentRelation),fields=[...metricDs.fields.map(f=>({...f,sourceName:"a."+f.sourceName,label:metricDs.name+" · "+f.label})),...dimDs.fields.map(f=>({...f,sourceName:"b."+f.sourceName,label:dimDs.name+" · "+f.label}))];
 const mapped={...plan,filters:(plan.filters||[]).map(filter=>({...filter,field:(metricDs.fields.some(f=>f.sourceName===filter.field)?"a.":"b.")+filter.field})),metricField:plan.metricField?"a."+plan.metricField:null,dimensionField:plan.dimensionField?"b."+plan.dimensionField:null,dateField:plan.dateField?"a."+plan.dateField:null};
 const executed=executeAnalystPlan(joined,mapped,fields as any);executed.limitations.push("Cross-dataset analysis used a verified "+relation.cardinality.toLowerCase().replaceAll("_"," ")+" relationship with "+Math.round(relation.confidence*100)+"% relationship confidence. The selected metric remained anchored to its native dataset.");
 const unmatchedRows=mr.length-joined.length;
 executed.limitations.push("Join coverage: "+joined.length+" of "+mr.length+" primary records matched; "+unmatchedRows+" primary records were excluded. Results describe matched records only.");
 return{...executed,reconciliation:{primaryRows:mr.length,matchedRows:joined.length,unmatchedRows,matchRate:mr.length?joined.length/mr.length:0,primaryVersionId:metricDs.versions[0].id,secondaryVersionId:dimDs.versions[0].id},relationship:{id:relation.id,confidence:relation.confidence,cardinality:relation.cardinality,fromDatasetId:relation.fromDatasetId,toDatasetId:relation.toDatasetId,fromField:relation.fromField,toField:relation.toField},rowsJoined:joined.length};
}

