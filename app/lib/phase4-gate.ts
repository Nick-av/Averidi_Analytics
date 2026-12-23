export const PHASE4_REQUIRED_CHECKS=[
  "repository.pr_draft_unmerged","repository.main_unchanged","build.lockfile_reproducible","build.prisma_validate","build.prisma_generate","build.typecheck","build.tests","build.production_build","security.dependency_review","legal.production_terms_reviewed",
  "infra.production_preflight","infra.migration_status","infra.backup_created","infra.restore_tested","infra.health_ready","infra.cron_authorized","infra.cron_unauthorized_rejected",
  "external.stripe_canonical_webhook","external.stripe_analyst_subscription","external.analyst_intelligence","external.transactional_email",
  "regression.professional_customer_journey","regression.monthly_analytics_journey",
  "analyst.standalone_subscription","analyst.csv_xlsx_autonomous_prep","analyst.evidence_backed_question","analyst.proactive_alert_summary","analyst.forecast_scenario_anomaly","analyst.predictive_model_queue","analyst.live_source","analyst.concurrent_allowances","analyst.past_due_suspension","analyst.cancellation_retention",
  "public.https_canonical_headers","public.seo_private_noindex","public.mobile_keyboard_accessibility"
] as const;
export type Phase4CheckId=typeof PHASE4_REQUIRED_CHECKS[number];
export type Phase4Check={status:"PASS"|"FAIL"|"BLOCKED";evidence:string;verifiedAt:string};
export type Phase4Evidence={version:1;candidateCommit:string;productionUrl:string;environment:"production-candidate";checks:Record<string,Phase4Check>};

export function validatePhase4Evidence(value:unknown,now=new Date()){
  const errors:string[]=[];const data=value as Partial<Phase4Evidence>|null;
  if(!data||typeof data!=="object")return{ok:false,errors:["Evidence must be a JSON object."]};
  if(data.version!==1)errors.push("Evidence version must be 1.");
  if(!/^[0-9a-f]{40}$/.test(String(data.candidateCommit??"")))errors.push("candidateCommit must be the exact 40-character Git commit SHA.");
  try{const url=new URL(String(data.productionUrl??""));if(url.protocol!=="https:")errors.push("productionUrl must use HTTPS.");}catch{errors.push("productionUrl must be a valid URL.");}
  if(data.environment!=="production-candidate")errors.push("environment must be production-candidate.");
  const checks=data.checks??{};
  for(const id of PHASE4_REQUIRED_CHECKS){
    const check=checks[id];
    if(!check){errors.push(id+": missing.");continue}
    if(check.status!=="PASS")errors.push(id+": "+check.status+".");
    if(typeof check.evidence!=="string"||check.evidence.trim().length<8)errors.push(id+": evidence is missing or too vague.");
    const verified=Date.parse(check.verifiedAt);
    if(Number.isNaN(verified))errors.push(id+": verifiedAt is invalid.");
    else if(verified>now.getTime()+5*60*1000)errors.push(id+": verifiedAt is in the future.");
    else if(now.getTime()-verified>7*24*60*60*1000)errors.push(id+": evidence is older than 7 days.");
  }
  return{ok:errors.length===0,errors};
}
