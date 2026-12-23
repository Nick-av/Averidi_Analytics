import type { EvidenceNeed } from "./question-understanding";
import type { ExecutedInvestigationStep,InvestigationHypothesis } from "./reasoning-loop";

export type EvidenceSufficiencyStatus="SUFFICIENT"|"PARTIAL"|"CONFLICTED"|"INSUFFICIENT";
export type EvidenceSufficiency={status:EvidenceSufficiencyStatus;requiredEvidence:EvidenceNeed[];coveredEvidence:EvidenceNeed[];missingEvidence:EvidenceNeed[];supportedHypotheses:number;contradictedHypotheses:number;reason:string};

const TOOL_EVIDENCE:Record<string,EvidenceNeed[]>={
 summary:["SUMMARY"],aggregate:["AGGREGATE"],group_by:["BREAKDOWN"],mix:["BREAKDOWN"],concentration:["BREAKDOWN"],pareto:["BREAKDOWN"],
 compare_periods:["PERIOD_COMPARISON"],variance:["PERIOD_COMPARISON","DRIVERS"],trend:["PERIOD_COMPARISON"],
 distribution:["DISTRIBUTION"],correlation:["CORRELATION"],drivers:["DRIVERS"],change_points:["ANOMALY"],seasonality:["DISTRIBUTION"]
};
export function evidenceForTool(tool:string):EvidenceNeed[]{return TOOL_EVIDENCE[tool]??[]}
export function assessEvidenceSufficiency(required:EvidenceNeed[],steps:ExecutedInvestigationStep[],hypotheses:InvestigationHypothesis[]=[]):EvidenceSufficiency{
 const wanted=[...new Set(required)],covered=[...new Set(steps.filter(x=>x.status==="COMPLETED").flatMap(x=>evidenceForTool(x.tool)))].filter(x=>wanted.includes(x));
 const missing=wanted.filter(x=>!covered.includes(x)),supported=hypotheses.filter(x=>x.status==="SUPPORTED").length,contradicted=hypotheses.filter(x=>x.status==="CONTRADICTED").length,conflicted=hypotheses.some(a=>a.status==="SUPPORTED"&&hypotheses.some(b=>b.status==="CONTRADICTED"&&a.kind===b.kind&&a.statement===b.statement));
 const status:EvidenceSufficiencyStatus=conflicted?"CONFLICTED":!wanted.length||!missing.length?"SUFFICIENT":covered.length?"PARTIAL":"INSUFFICIENT";
 const reason=status==="SUFFICIENT"?"All required evidence families available to the bounded investigation are covered.":status==="CONFLICTED"?"Required evidence contains both supporting and contradicting measured hypotheses.":status==="PARTIAL"?"Some required evidence families are covered, but additional planned evidence is still needed.":"No required evidence family has been covered by a completed governed step.";
 return{status,requiredEvidence:wanted,coveredEvidence:covered,missingEvidence:missing,supportedHypotheses:supported,contradictedHypotheses:contradicted,reason};
}
export function remainingPlanCanCover(missing:EvidenceNeed[],tools:string[]){const available=new Set(tools.flatMap(evidenceForTool));return missing.some(x=>available.has(x))}

