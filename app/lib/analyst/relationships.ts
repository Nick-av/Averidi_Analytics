import type { AnalystRow } from "./ingest";

export type RelationshipCandidate={
 fromField:string;toField:string;cardinality:"ONE_TO_ONE"|"ONE_TO_MANY"|"MANY_TO_ONE";
 confidence:number;matchedKeys:number;fromCoverage:number;toCoverage:number;fromUnique:boolean;toUnique:boolean;
};
function value(v:unknown){return String(v??"").trim().toLowerCase()}
function keyish(name:string,semanticKey?:string|null){
 const n=(semanticKey||name).toLowerCase().replace(/[^a-z0-9]/g,"");
 return /(id|code|key|sku|email|account|customer|client|product|order)$/.test(n)||/(customer|client|product|account|order|sku).*(id|code|key)/.test(n);
}
function nameScore(a:{sourceName:string;semanticKey?:string|null},b:{sourceName:string;semanticKey?:string|null}){
 const norm=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,"").replace(/^(customer|client|product|account|order)/,"").replace(/(id|code|key)$/,"");
 const as=(a.semanticKey||a.sourceName).toLowerCase().replace(/[^a-z0-9]/g,""),bs=(b.semanticKey||b.sourceName).toLowerCase().replace(/[^a-z0-9]/g,"");
 if(as===bs)return 1;
 const an=norm(as),bn=norm(bs);return an&&bn&&an===bn?.85:0;
}
export function evaluateRelationship(fromRows:AnalystRow[],toRows:AnalystRow[],from:{sourceName:string;semanticKey?:string|null;role:string},to:{sourceName:string;semanticKey?:string|null;role:string}):RelationshipCandidate|null{
 if(!keyish(from.sourceName,from.semanticKey)||!keyish(to.sourceName,to.semanticKey))return null;
 if(from.role==="METRIC"||to.role==="METRIC")return null;
 const a=fromRows.map(r=>value(r[from.sourceName])).filter(Boolean),b=toRows.map(r=>value(r[to.sourceName])).filter(Boolean);if(a.length<2||b.length<2)return null;
 const au=new Set(a),bu=new Set(b),matches=[...au].filter(x=>bu.has(x)),fromCoverage=matches.length/au.size,toCoverage=matches.length/bu.size,fromUnique=au.size===a.length,toUnique=bu.size===b.length;
 if(!matches.length||Math.max(fromCoverage,toCoverage)<.5||(!fromUnique&&!toUnique))return null;
 const names=nameScore(from,to),coverage=Math.max(fromCoverage,toCoverage),confidence=Math.min(.99,.55*coverage+.3*names+.15*(fromUnique||toUnique?1:0));
 if(confidence<.8)return null;
 return{fromField:from.sourceName,toField:to.sourceName,cardinality:fromUnique&&toUnique?"ONE_TO_ONE":fromUnique?"ONE_TO_MANY":"MANY_TO_ONE",confidence,matchedKeys:matches.length,fromCoverage,toCoverage,fromUnique,toUnique};
}
export function safeJoin(fromRows:AnalystRow[],toRows:AnalystRow[],relationship:RelationshipCandidate){
 const leftMany=!relationship.fromUnique,rightMany=!relationship.toUnique;if(leftMany&&rightMany)throw new Error("Many-to-many dataset relationships are not safe for autonomous analysis.");
 const prefix=(row:AnalystRow,p:string)=>Object.fromEntries(Object.entries(row).map(([k,v])=>[p+k,v]));
 const result:AnalystRow[]=[];
 if(relationship.toUnique){
  const index=new Map(toRows.filter(r=>value(r[relationship.toField])).map(r=>[value(r[relationship.toField]),r]));
  for(const row of fromRows){if(!value(row[relationship.fromField]))continue;const other=index.get(value(row[relationship.fromField]));if(other)result.push({...prefix(row,"a."),...prefix(other,"b.")})}
 }else{
  const index=new Map<string,AnalystRow[]>();for(const row of toRows){const k=value(row[relationship.toField]);if(!k)continue;const list=index.get(k)||[];list.push(row);index.set(k,list)}
  for(const row of fromRows.filter(r=>value(r[relationship.fromField])))for(const other of index.get(value(row[relationship.fromField]))||[])result.push({...prefix(row,"a."),...prefix(other,"b.")});
 }
 const maxExpected=relationship.cardinality==="ONE_TO_ONE"?Math.min(fromRows.length,toRows.length):relationship.toUnique?fromRows.length:toRows.length;
 if(result.length>maxExpected)throw new Error("The proposed relationship would unexpectedly multiply business records.");
 return result;
}

