import type { EvidenceLedger } from "./evidence";
import type { AnalystSynthesis } from "./synthesis";
import type { RecommendationOutcome } from "./recommendations";

export type MemoryStatus="ACTIVE"|"SUPERSEDED"|"UNRESOLVED";
export type AnalystMemoryItem={id:string;kind:"SUPPORTED_FINDING"|"CONFLICT"|"RECOMMENDATION"|"LIMITATION";statement:string;status:MemoryStatus;confidence:number|null;evidenceIds:string[];datasetVersionId:string|null;sourceRunId:string|null};
export type AnalystWorkingMemory={version:1;items:AnalystMemoryItem[];limitations:string[]};

export function memoryFromRun(input:{ledger:EvidenceLedger;synthesis:AnalystSynthesis;recommendations:RecommendationOutcome;datasetVersionId?:string|null;runId?:string|null}):AnalystWorkingMemory{
 const items:AnalystMemoryItem[]=[];
 for(const x of input.ledger.items.filter(x=>x.status==="SUPPORTED").slice(0,6))items.push({id:"finding:"+x.id,kind:"SUPPORTED_FINDING",statement:x.claim,status:"ACTIVE",confidence:x.confidence,evidenceIds:[x.id,...x.sourceIds],datasetVersionId:input.datasetVersionId??null,sourceRunId:input.runId??null});
 for(const x of input.ledger.items.filter(x=>x.status==="CONFLICTING"||x.status==="CONTRADICTED").slice(0,4))items.push({id:"conflict:"+x.id,kind:"CONFLICT",statement:x.claim,status:"UNRESOLVED",confidence:x.confidence,evidenceIds:[x.id,...x.sourceIds],datasetVersionId:input.datasetVersionId??null,sourceRunId:input.runId??null});
 for(const x of input.recommendations.recommendations.slice(0,3))items.push({id:"recommendation:"+x.id,kind:"RECOMMENDATION",statement:x.action,status:"ACTIVE",confidence:x.confidence==="HIGH"?.9:x.confidence==="MODERATE"?.7:.45,evidenceIds:x.evidenceIds,datasetVersionId:input.datasetVersionId??null,sourceRunId:input.runId??null});
 for(const x of input.synthesis.whatRemainsUnknown.slice(0,3))items.push({id:"unknown:"+items.length,kind:"LIMITATION",statement:x,status:"UNRESOLVED",confidence:null,evidenceIds:[],datasetVersionId:input.datasetVersionId??null,sourceRunId:input.runId??null});
 return{version:1,items,limitations:["Working memory stores governed analytical artifacts, not assistant prose as truth.","Memory from an older dataset version is context only and must be revalidated before being treated as current evidence."]};
}
export function mergeWorkingMemory(memories:AnalystWorkingMemory[],currentDatasetVersionId:string,maxItems=12):AnalystWorkingMemory{
 const all=memories.flatMap(x=>x.items),out:AnalystMemoryItem[]=[];
 for(const item of all){const sameVersion=!item.datasetVersionId||item.datasetVersionId===currentDatasetVersionId,key=item.kind+":"+item.statement.toLowerCase();const existing=out.find(x=>x.kind+":"+x.statement.toLowerCase()===key);
  const normalized={...item,status:!sameVersion&&item.status==="ACTIVE"?"SUPERSEDED" as const:item.status};
  if(!existing)out.push(normalized);else Object.assign(existing,normalized);
 }
 return{version:1,items:out.slice(-maxItems),limitations:["Only structured evidence-derived memory is carried forward.","Superseded-version findings cannot be used as current numerical evidence without re-analysis."]};
}
export function memoryForContext(memory:AnalystWorkingMemory){return memory.items.map(x=>({kind:x.kind,statement:x.statement,status:x.status,confidence:x.confidence,evidenceIds:x.evidenceIds,datasetVersionId:x.datasetVersionId})).slice(-12)}

export function rollWorkingMemory(prior:AnalystWorkingMemory[],fresh:AnalystWorkingMemory|null,currentDatasetVersionId:string,maxItems=12):AnalystWorkingMemory{
 const chain=fresh?[...prior,fresh]:prior;
 return mergeWorkingMemory(chain,currentDatasetVersionId,maxItems);
}
