import type {DashboardPreparedData,DashboardRow} from '../ingestion/ingest';
import type {MarketingField,MarketingFieldProfile,MarketingRelationship,MarketingGrainKey} from './contracts';

const present=(value:unknown)=>value!==null&&value!==undefined&&String(value).trim()!=='';
const nonAdditive=/\b(rate|ratio|percent|percentage|average|avg|mean|median|margin|roas|roi|cac|cpa|cpc|cpm|cpl|balance|running|cumulative|rolling|ytd|mtd|qtd|per)\b/i;
const countConcepts=new Set<MarketingField['concept']>(['MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','IMPRESSIONS','CLICKS']);
const measureConcepts=new Set<MarketingField['concept']>(['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','IMPRESSIONS','CLICKS']);

export function profileMarketingFields(data:DashboardPreparedData,fields:readonly MarketingField[]):MarketingFieldProfile[]{
 return fields.map(field=>{
  const values=data.rows.map(row=>row[field.name]),complete=values.length>0&&values.every(present),distinct=new Set(values.map(value=>JSON.stringify(value))).size;
  return {field:field.name,complete,distinct,unique:complete&&distinct===values.length,numeric:complete&&values.every(value=>typeof value==='number'&&Number.isFinite(value)),date:complete&&(field.dataType==='DATE'||values.every(value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)&&!Number.isNaN(Date.parse(value)))),nonAdditive:nonAdditive.test(field.name)};
 });
}
export function marketingDependency(rows:readonly DashboardRow[],determinant:readonly string[],dependent:string){
 if(!rows.length||!determinant.length)return false;
 const groups=new Map<string,string>();
 for(const row of rows){if(!present(row[dependent])||determinant.some(field=>!present(row[field])))return false;const key=JSON.stringify(determinant.map(field=>row[field])),value=JSON.stringify(row[dependent]);if(groups.has(key)&&groups.get(key)!==value)return false;groups.set(key,value);}
 return true;
}
/** Candidate keys describe observed row identity for this prepared version, not guaranteed business keys. */
export function discoverMarketingGrainKeys(data:DashboardPreparedData,fields:readonly MarketingField[]):MarketingGrainKey[]{
 const eligible=fields.filter(field=>['IDENTIFIER','ORDER','INVOICE','LINE_ITEM','CAMPAIGN','CUSTOMER','TIME'].includes(field.concept)).slice(0,10);
 const keys:MarketingGrainKey[]=[];
 const unique=(names:string[])=>data.rows.length>0&&data.rows.every(row=>names.every(field=>present(row[field])))&&new Set(data.rows.map(row=>JSON.stringify(names.map(field=>row[field])))).size===data.rows.length;
 for(const field of eligible){
  if(unique([field.name]))keys.push({fields:[field.name],unique:true,confidence:(field.concept==='IDENTIFIER'||field.concept==='ORDER'||field.concept==='INVOICE'||field.concept==='LINE_ITEM')?0.9:0.75,evidence:'Every row has a complete, distinct value for this field in the current prepared version; external business-key semantics are not guaranteed.'});
 }
 for(let i=0;i<eligible.length;i++)for(let j=i+1;j<eligible.length;j++){
  const pair=[eligible[i].name,eligible[j].name];
  if(keys.some(key=>key.fields.length===1&&key.fields[0]===pair[0])||keys.some(key=>key.fields.length===1&&key.fields[0]===pair[1]))continue;
  if(unique(pair)&&!keys.some(key=>key.fields.length===2&&key.fields.every(field=>pair.includes(field))))keys.push({fields:pair,unique:true,confidence:.7,evidence:'The field combination is complete and distinct across the current prepared rows; this is observed grain, not proof of a business key.'});
  if(keys.length>=20)return keys;
 }
 return keys;
}
/** Observed dependencies describe this prepared version only; they do not prove marketing attribution. */
export function inferMarketingRelationships(data:DashboardPreparedData,fields:readonly MarketingField[]):MarketingRelationship[]{
 const relationships:MarketingRelationship[]=[];
 const add=(from:string,relation:string,to:string,evidence:string,confidence:number)=>relationships.push({from,relation,to,evidence,confidence});
 const one=(concept:MarketingField['concept'])=>{const matches=fields.filter(field=>field.concept===concept);return matches.length===1?matches[0]:undefined;};
 const campaign=one('CAMPAIGN'),channel=one('CHANNEL'),spend=one('MARKETING_SPEND'),conversions=one('MARKETING_CONVERSIONS'),revenue=one('ATTRIBUTED_REVENUE'),customer=one('CUSTOMER'),date=one('TIME');
 if(campaign&&channel){
  if(marketingDependency(data.rows,[campaign.name],channel.name))add(campaign.name,'maps consistently to',channel.name,'Each observed campaign maps to one channel in this prepared version. This does not prove conversion or revenue attribution.',.9);
  else add(campaign.name,'co-occurs with',channel.name,'Campaign and channel fields coexist, but their mapping is not one-to-one in the observed rows.',.6);
 }
 if(campaign&&spend)add(campaign.name,'can group',spend.name,'Campaign and spend fields coexist; row grain and repeated spend still require validation.',.65);
 if(campaign&&conversions)add(campaign.name,'can group',conversions.name,'Campaign and conversion fields coexist; source attribution is not inferred.',.65);
 if(campaign&&revenue)add(campaign.name,'can group',revenue.name,'Campaign and revenue fields coexist; attribution must be supported by source semantics.',.6);
 if(channel&&spend)add(channel.name,'can group',spend.name,'Channel and spend fields coexist; repeated spend is not automatically deduplicated.',.65);
 if(channel&&conversions)add(channel.name,'can group',conversions.name,'Channel and conversion fields coexist; this alone does not prove attribution.',.65);
 if(customer&&conversions)add(customer.name,'can identify records for',conversions.name,'Customer and conversion fields coexist; unique acquisition status is not inferred.',.6);
 if(date&&(spend||conversions||revenue))add(date.name,'provides time context for',(spend??conversions??revenue)!.name,'A date field and a Marketing measure coexist; date meaning and period grain must still be validated.',.65);
 return relationships;
}
const exclusiveConcepts=new Set<MarketingField['concept']>(['TIME','REVENUE','COST','QUANTITY','MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','IMPRESSIONS','CLICKS','CAMPAIGN','CHANNEL','CUSTOMER','IDENTIFIER','ORDER','INVOICE','LINE_ITEM','PRODUCT','CATEGORY','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','CURRENCY']);
type AssignmentEdge={field:string;concept:MarketingField['concept'];score:number;evidence:string};
/** Maximum-weight one-to-one assignment. Dummy columns allow fields to remain unassigned. */
function solveMarketingAssignments(fields:MarketingField[],lockedNames:Set<string>,lockedConcepts:Set<MarketingField['concept']>,forbid?:AssignmentEdge){
 // Match Sales' global resolver: established role evidence participates as a strong
 // edge, while alternative candidates must meet the same 90-point evidence floor.
 // Marketing's confidence is a probability-like gate, not a user lock; only explicit
 // overrides are locked by resolveMarketingAssignments.
 const candidates:AssignmentEdge[]=fields.flatMap(field=>{
  if(lockedNames.has(field.name))return [];
  const edges:AssignmentEdge[]=[];
  if(exclusiveConcepts.has(field.concept)&&field.confidence>=0.9){
   const numeric=field.dataType==='NUMBER';
   edges.push({field:field.name,concept:field.concept,score:100+(numeric&&field.concept!=='TIME'?10:0),evidence:'Recognized Marketing role checked against the complete column; global assignment gives this established role priority.'});
  }
  for(const candidate of field.candidates){
   if(!exclusiveConcepts.has(candidate.concept)||candidate.score<90)continue;
   edges.push({field:field.name,concept:candidate.concept,score:candidate.score,evidence:candidate.evidence});
  }
  return edges.filter(edge=>!lockedConcepts.has(edge.concept)&&!(forbid?.field===edge.field&&forbid.concept===edge.concept));
 });
 const names=[...new Set(candidates.map(candidate=>candidate.field))],concepts=[...new Set(candidates.map(candidate=>candidate.concept))];
 if(!names.length||!concepts.length)return {score:0,edges:[] as AssignmentEdge[]};
 // Hungarian minimization on negative evidence weights; one dummy column per field
 // means a field can remain unmatched without forcing a weak or duplicate assignment.
 const n=names.length,m=concepts.length+n,weights=names.map(name=>Array.from({length:m},(_,j)=>{
  if(j>=concepts.length)return 0;
  const matching=candidates.filter(candidate=>candidate.field===name&&candidate.concept===concepts[j]);
  return matching.length?Math.max(...matching.map(candidate=>candidate.score)):-1000000;
 }));
 const u=Array(n+1).fill(0),v=Array(m+1).fill(0),p=Array(m+1).fill(0),way=Array(m+1).fill(0);
 for(let i=1;i<=n;i++){
  p[0]=i;let j0=0;const minv=Array(m+1).fill(Infinity),used=Array(m+1).fill(false);
  do{
   used[j0]=true;const i0=p[j0];let delta=Infinity,j1=0;
   for(let j=1;j<=m;j++)if(!used[j]){
    const cur=-weights[i0-1][j-1]-u[i0]-v[j];
    if(cur<minv[j]){minv[j]=cur;way[j]=j0;}
    if(minv[j]<delta){delta=minv[j];j1=j;}
   }
   for(let j=0;j<=m;j++){if(used[j]){u[p[j]]+=delta;v[j]-=delta;}else minv[j]-=delta;}
   j0=j1;
  }while(p[j0]!==0);
  do{const j1=way[j0];p[j0]=p[j1];j0=j1;}while(j0!==0);
 }
 const edges:AssignmentEdge[]=[];
 for(let j=1;j<=m;j++)if(p[j]>0&&j<=concepts.length&&weights[p[j]-1][j-1]>0){
  const name=names[p[j]-1],concept=concepts[j-1],edge=candidates.find(candidate=>candidate.field===name&&candidate.concept===concept);
  if(edge)edges.push(edge);
 }
 return {score:edges.reduce((total,edge)=>total+edge.score,0),edges};
}
/** Sales-aligned global assignment: select the maximum-weight mapping, then reject edges whose removal leaves a near-equal solution. */
function resolveMarketingAssignments(fields:MarketingField[],overrides:Record<string,MarketingField['concept']>={}){
 // Only explicit corrections are locks. An automatically recognized exact header can
 // also have confidence 1.0, so confidence alone must never establish a user lock.
 const locked=fields.filter(field=>Object.hasOwn(overrides,field.name)),lockedNames=new Set(locked.map(field=>field.name)),lockedConcepts=new Set(locked.map(field=>overrides[field.name]));
 const best=solveMarketingAssignments(fields,lockedNames,lockedConcepts),ambiguous=new Set<string>(),ambiguityMargins=new Map<string,number>(),selected:AssignmentEdge[]=[];
 for(const edge of best.edges){
  const alternative=solveMarketingAssignments(fields,lockedNames,lockedConcepts,edge);
  const margin=best.score-alternative.score;
  if(margin<8){ambiguous.add(edge.field);ambiguityMargins.set(edge.field,Math.max(0,margin));}
  else selected.push(edge);
 }
 const usedFields=new Set([...lockedNames,...selected.map(edge=>edge.field)]),usedConcepts=new Set<MarketingField['concept']>([...lockedConcepts,...selected.map(edge=>edge.concept)]);
 const resolved=fields.map(field=>{
  if(lockedNames.has(field.name))return field;
  if(ambiguous.has(field.name))return {...field,confidence:Math.min(field.confidence,.7),evidence:'Competing global field/concept assignments are too close for automatic selection: the best alternative is only '+(ambiguityMargins.get(field.name)??0)+' score point(s) below the best assignment, below the required 8-point margin. Review required. '+field.evidence};
  const edge=selected.find(item=>item.field===field.name);
  if(edge)return {...field,concept:edge.concept,confidence:edge.score/100,evidence:edge.evidence};
  if(exclusiveConcepts.has(field.concept)&&usedConcepts.has(field.concept)&&!usedFields.has(field.name))return {...field,concept:'UNKNOWN' as const,confidence:0,evidence:'Another column has stronger globally consistent evidence for this canonical concept; review this field as an alternative.'};
  return field;
 });
 return {fields:resolved,ambiguousFields:[...ambiguous]};
}
export function inferMarketingSchema(data:DashboardPreparedData,fields:MarketingField[],overrides:Record<string,MarketingField['concept']>={}){
 const assignment=resolveMarketingAssignments(fields,overrides),resolvedFields=assignment.fields;
 const profiles=profileMarketingFields(data,resolvedFields),grainKeys=discoverMarketingGrainKeys(data,resolvedFields),warnings:string[]=[],ambiguousFields:string[]=[...assignment.ambiguousFields];
 for(const concept of ['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','IMPRESSIONS','CLICKS'] as const){
  const matches=resolvedFields.filter(field=>field.concept===concept);
  if(matches.length>1){ambiguousFields.push(...matches.map(field=>field.name));warnings.push(`Multiple columns compete for ${concept}: ${matches.map(field=>field.name).join(', ')}.`);}
  if(matches.length===1){
   const field=matches[0],profile=profiles.find(item=>item.field===field.name)!;
   if(!profile.numeric)warnings.push(`${field.name} was recognized as ${concept} by its header but contains missing or non-numeric values.`);
   if(profile.nonAdditive)warnings.push(`${field.name} looks like a rate, average, cumulative value or per-unit measure and must not be summed as ${concept}.`);
   const values=data.rows.map(row=>row[field.name]).filter(value=>typeof value==='number'&&Number.isFinite(value)) as number[];
   if(countConcepts.has(concept)&&values.some(value=>!Number.isInteger(value)))warnings.push(`${field.name} contains fractional values although ${concept} is normally a count; verify the source definition before using it.`);
   if(concept==='MARKETING_SPEND'&&values.some(value=>value<0))warnings.push(`${field.name} contains negative spend values; confirm whether credits, reversals or adjustments are represented before aggregating.`);
  }
 }
 if(!oneField(resolvedFields,'TIME'))warnings.push('No unambiguous date field was identified; time-based marketing comparisons may be limited.');
 if(!oneField(resolvedFields,'CAMPAIGN')&&!oneField(resolvedFields,'CHANNEL'))warnings.push('No campaign or channel field was identified; campaign/channel breakdowns may be unavailable.');
 if(!oneField(resolvedFields,'ATTRIBUTED_REVENUE'))warnings.push('No unambiguous attributed-revenue field was identified. Generic revenue is not automatically treated as attributed revenue.');
 if(data.rows.length&&!grainKeys.length)warnings.push('No complete unique key was detected among recognized identity and grouping fields; duplicate rows and aggregation grain require review.');
 const relationships=inferMarketingRelationships(data,resolvedFields);
 return {fields:resolvedFields,profiles,grainKeys,ambiguousFields:[...new Set(ambiguousFields)],warnings,relationships};
}
function oneField(fields:readonly MarketingField[],concept:MarketingField['concept']){return fields.filter(field=>field.concept===concept).length===1;}
