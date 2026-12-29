import type {DashboardPreparedData,DashboardRow} from '../ingestion/ingest';
import type {MarketingField,MarketingFieldProfile,MarketingRelationship,MarketingGrainKey} from './contracts';

const present=(value:unknown)=>value!==null&&value!==undefined&&String(value).trim()!=='';
const nonAdditive=/\b(rate|ratio|percent|percentage|average|avg|mean|median|margin|roas|roi|cac|cpa|cpc|cpm|cpl|balance|running|cumulative|rolling|ytd|mtd|qtd|per)\b/i;
const countConcepts=new Set<MarketingField['concept']>(['MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','IMPRESSIONS','CLICKS','GROSS_SOLD_QUANTITY','RETURN_QUANTITY']);
const measureConcepts=new Set<MarketingField['concept']>(['MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','IMPRESSIONS','CLICKS','PRE_DISCOUNT_SALES','REFUND_ELIGIBLE_SALES','GROSS_SOLD_QUANTITY','REFUND','RETURN_QUANTITY','DISCOUNT','SALES_OPEN_PIPELINE_VALUE']);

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
 if(campaign&&spend){
  const date=one('TIME'),conversion=fields.find(field=>field.concept==='IDENTIFIER'&&/conversion|event/i.test(field.name));
  if(date&&conversion){
   const groups=new Map<string,{spend:Set<string>;conversions:Set<string>;rows:number}>();
   for(const row of data.rows){const amount=row[spend.name],campaignValue=row[campaign.name],dateValue=row[date.name];if(!present(amount)||!present(campaignValue)||!present(dateValue))continue;const key=JSON.stringify([campaignValue,dateValue]);const group=groups.get(key)??{spend:new Set<string>(),conversions:new Set<string>(),rows:0};group.spend.add(JSON.stringify(amount));group.conversions.add(String(row[conversion.name]));group.rows++;groups.set(key,group);}
   const repeated=[...groups.values()].filter(group=>group.rows>1&&group.spend.size===1);
   if(repeated.length&&repeated.every(group=>group.conversions.size===group.rows))add(campaign.name,'identifies repeated spend groups for',spend.name,'Campaign/date groups contain the same spend value on rows with distinct conversion/event identifiers; these repeated spend records can be counted once.',.95);
   else if(repeated.length)add(campaign.name,'has ambiguous repeated values for',spend.name,'Identical spend repeats, but conversion identifiers do not prove a one-spend-to-many-conversions relationship. No rows are deduplicated.',.5);
   else add(campaign.name,'can group',spend.name,'No identical spend repetition was observed within complete campaign/date groups.',.85);
  }else add(campaign.name,'can group',spend.name,'Campaign and spend coexist, but date and conversion identifiers are insufficient to prove safe repeated-spend deduplication.',.6);
 }
 if(campaign&&conversions)add(campaign.name,'can group',conversions.name,'Campaign and conversion fields coexist; source attribution is not inferred.',.65);
 if(campaign&&revenue)add(campaign.name,'can group',revenue.name,'Campaign and revenue fields coexist; attribution must be supported by source semantics.',.6);
 if(channel&&spend)add(channel.name,'can group',spend.name,'Channel and spend fields coexist; repeated spend is not automatically deduplicated.',.65);
 if(channel&&conversions)add(channel.name,'can group',conversions.name,'Channel and conversion fields coexist; this alone does not prove attribution.',.65);
 if(customer&&conversions)add(customer.name,'can identify records for',conversions.name,'Customer and conversion fields coexist; unique acquisition status is not inferred.',.6);
 if(date&&(spend||conversions||revenue))add(date.name,'provides time context for',(spend??conversions??revenue)!.name,'A date field and a Marketing measure coexist; date meaning and period grain must still be validated.',.65);
 return relationships;
}
const exclusiveConcepts=new Set<MarketingField['concept']>(['TIME','REVENUE','COST','QUANTITY','PRE_DISCOUNT_SALES','REFUND_ELIGIBLE_SALES','GROSS_SOLD_QUANTITY','REFUND','RETURN_QUANTITY','DISCOUNT','SALES_REPRESENTATIVE','SALES_OPPORTUNITY_ID','SALES_OPPORTUNITY_OPENED','SALES_OPPORTUNITY_CLOSED','SALES_OPPORTUNITY_STAGE','SALES_OPPORTUNITY_QUALIFIED','SALES_OPEN_PIPELINE_VALUE','SUBCATEGORY','MARKETING_SPEND','MARKETING_LEADS','MARKETING_CONVERSIONS','MARKETING_ACQUISITIONS','ATTRIBUTED_REVENUE','IMPRESSIONS','CLICKS','CAMPAIGN','CHANNEL','CUSTOMER','IDENTIFIER','ORDER','INVOICE','LINE_ITEM','PRODUCT','CATEGORY','CUSTOMER_SEGMENT','GEOGRAPHY','STATUS','CURRENCY']);
type AssignmentEdge={field:string;concept:MarketingField['concept'];score:number;evidence:string};
/** Maximum-weight bipartite assignment, generalized for Marketing's full concept vocabulary.
 * Each field and each exclusive concept can be assigned at most once. Dummy columns allow
 * fields to remain unassigned. Scores are evidence weights, not probabilities. */
function solveMarketingAssignments(candidates:AssignmentEdge[],forbid?:AssignmentEdge){
 const fields=[...new Set(candidates.map(c=>c.field))];
 const concepts=[...new Set(candidates.map(c=>c.concept))];
 if(!fields.length||!concepts.length)return {score:0,edges:[] as AssignmentEdge[]};
 const edgeByPair=new Map<string,AssignmentEdge>();
 for(const edge of candidates){
  const key=JSON.stringify([edge.field,edge.concept]);
  const current=edgeByPair.get(key);
  if(!current||edge.score>current.score)edgeByPair.set(key,edge);
 }
 const rowCount=fields.length,columnCount=concepts.length+fields.length;
 const maxScore=Math.max(0,...candidates.map(c=>c.score));
 const forbiddenWeight=-1_000_000;
 const weights=Array.from({length:rowCount},(_,i)=>Array.from({length:columnCount},(_,j)=>{
  if(j>=concepts.length)return 0;
  const edge=edgeByPair.get(JSON.stringify([fields[i],concepts[j]]));
  if(!edge||(forbid&&edge.field===forbid.field&&edge.concept===forbid.concept))return forbiddenWeight;
  return edge.score;
 }));
 // Hungarian algorithm for minimum-cost rectangular assignment (rows <= columns).
 // Negated weights turn the requested maximum-weight assignment into minimum cost.
 const costs=weights.map(row=>row.map(weight=>maxScore-weight));
 const u=Array(rowCount+1).fill(0),v=Array(columnCount+1).fill(0);
 const p=Array(columnCount+1).fill(0),way=Array(columnCount+1).fill(0);
 for(let i=1;i<=rowCount;i++){
  p[0]=i;
  let j0=0;
  const minv=Array(columnCount+1).fill(Infinity),used=Array(columnCount+1).fill(false);
  do{
   used[j0]=true;
   const i0=p[j0];
   let delta=Infinity,j1=0;
   for(let j=1;j<=columnCount;j++)if(!used[j]){
    const cur=costs[i0-1][j-1]-u[i0]-v[j];
    if(cur<minv[j]){minv[j]=cur;way[j]=j0;}
    if(minv[j]<delta){delta=minv[j];j1=j;}
   }
   for(let j=0;j<=columnCount;j++){
    if(used[j]){u[p[j]]+=delta;v[j]-=delta;}
    else minv[j]-=delta;
   }
   j0=j1;
  }while(p[j0]!==0);
  do{const j1=way[j0];p[j0]=p[j1];j0=j1;}while(j0!==0);
 }
 const edges:AssignmentEdge[]=[];
 for(let j=1;j<=columnCount;j++){
  if(!p[j]||j-1>=concepts.length)continue;
  const edge=edgeByPair.get(JSON.stringify([fields[p[j]-1],concepts[j-1]]));
  if(edge&&!(forbid&&edge.field===forbid.field&&edge.concept===forbid.concept))edges.push(edge);
 }
 return {score:edges.reduce((sum,edge)=>sum+edge.score,0),edges};
}
/** Resolve exclusive Marketing roles globally, then measure each selected edge's
 * importance by solving again with that exact field/concept pair forbidden. */
function resolveMarketingAssignments(data:DashboardPreparedData,fields:MarketingField[],overrides:Record<string,MarketingField['concept']>={}){
 const locked=Object.entries(overrides).filter(([,concept])=>exclusiveConcepts.has(concept));
 const lockedNames=new Set(Object.keys(overrides));
 const candidates:AssignmentEdge[]=[];
 for(const field of fields){
  if(lockedNames.has(field.name))continue;
  for(const candidate of field.candidates){
   if(exclusiveConcepts.has(candidate.concept)&&candidate.score>=90){
    candidates.push({field:field.name,concept:candidate.concept,score:candidate.score,evidence:candidate.evidence});
   }
  }
 }
 const allowed=candidates.filter(c=>!locked.some(([field,concept])=>field!==c.field&&concept===c.concept));
 const best=solveMarketingAssignments(allowed);
 const marginFor=(edge:AssignmentEdge)=>best.score-solveMarketingAssignments(allowed,edge).score;
 const chosen=best.edges.filter(edge=>edge.score>=90&&marginFor(edge)>=8);
 const lockedByConcept=new Map<MarketingField['concept'],string[]>();
 for(const [field,concept] of locked)lockedByConcept.set(concept,[...(lockedByConcept.get(concept)??[]),field]);
 const conflictingLocked=[...lockedByConcept.entries()].filter(([,names])=>names.length>1);
 const conflictFields=conflictingLocked.flatMap(([,names])=>names);
 const ambiguousFields=[...new Set([
  ...best.edges.filter(edge=>edge.score>=90&&marginFor(edge)<8).map(edge=>edge.field),
  ...[...new Set(allowed.filter(edge=>edge.score>=90).map(edge=>edge.concept))]
   .filter(concept=>!chosen.some(edge=>edge.concept===concept)&&!(concept==='TIME'&&Object.values(overrides).includes('TIME')))
   .flatMap(concept=>allowed.filter(edge=>edge.concept===concept&&edge.score>=90).map(edge=>edge.field)),
  ...conflictFields
 ])];
 const resolved=fields.map(field=>{
  if(Object.hasOwn(overrides,field.name))return field;
  const edge=chosen.find(candidate=>candidate.field===field.name);
  if(edge)return {...field,concept:edge.concept,confidence:Math.min(1,edge.score/100),evidence:edge.evidence};
  const selected=chosen.find(candidate=>candidate.concept===field.concept);
  return selected?{...field,concept:'UNKNOWN' as const,evidence:'Another column supplies this role with stronger validated evidence.'}:field;
 });
 const dateCandidates=allowed.filter(edge=>edge.concept==='TIME').map(edge=>edge.field);
 if(!chosen.some(edge=>edge.concept==='TIME')&&dateCandidates.length>1&&!Object.values(overrides).includes('TIME'))for(const field of resolved)if(dateCandidates.includes(field.name)&&!Object.hasOwn(overrides,field.name))field.concept='TIME';
 const warnings=conflictingLocked.map(([concept,names])=>'Conflicting explicit Marketing mappings assign '+concept+' to multiple fields: '+names.join(', ')+'. Resolve the user-selected conflict before using this role.');
 return {fields:resolved,ambiguousFields,warnings};
}
export function inferMarketingSchema(data:DashboardPreparedData,fields:MarketingField[],overrides:Record<string,MarketingField['concept']>={}){
 const assignment=resolveMarketingAssignments(data,fields,overrides),resolvedFields=assignment.fields;
 const profiles=profileMarketingFields(data,resolvedFields),grainKeys=discoverMarketingGrainKeys(data,resolvedFields),warnings:string[]=[...assignment.warnings],ambiguousFields:string[]=[...assignment.ambiguousFields];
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
 const dateCandidates=resolvedFields.filter(field=>field.concept==='TIME'||assignment.ambiguousFields.includes(field.name)&&field.candidates.some(candidate=>candidate.concept==='TIME')).map(field=>({field:field.name,score:field.confidence,evidence:field.evidence}));
 return {fields:resolvedFields,profiles,grainKeys,ambiguousFields:[...new Set(ambiguousFields)],dateCandidates,warnings,relationships};
}
function oneField(fields:readonly MarketingField[],concept:MarketingField['concept']){return fields.filter(field=>field.concept===concept).length===1;}
