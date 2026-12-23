import { presentedServiceBySlug } from "../service-presentation";
import type { RequestedServiceSelection } from "../orders/selections";

export const finderNeeds = [
 {id:"clean",label:"Fix duplicate or inconsistent records",serviceSlug:"data-cleaning-exploration",serviceOption:"Data Cleaning"},
 {id:"prepare",label:"Restructure data for a defined analysis",serviceSlug:"data-cleaning-exploration",serviceOption:"Data Preparation"},
 {id:"consolidate",label:"Combine related files into one dataset",serviceSlug:"data-cleaning-exploration",serviceOption:"Data Consolidation"},
 {id:"explore",label:"Explore patterns in unfamiliar data",serviceSlug:"data-cleaning-exploration",serviceOption:"Data Exploration"},
 {id:"kpi",label:"Understand business KPIs",serviceSlug:"business-performance-analysis",serviceOption:"KPI Analysis"},
 {id:"sales",label:"Understand sales performance",serviceSlug:"business-performance-analysis",serviceOption:"Sales Analysis"},
 {id:"marketing",label:"Understand marketing performance",serviceSlug:"business-performance-analysis",serviceOption:"Marketing Analysis"},
 {id:"customers",label:"Understand customer behavior",serviceSlug:"business-performance-analysis",serviceOption:"Customer Analysis"},
 {id:"report",label:"Create a written business report",serviceSlug:"dashboards-reporting",serviceOption:"Business Report"},
 {id:"dashboard",label:"Create an interactive business dashboard",serviceSlug:"dashboards-reporting",serviceOption:"Business Dashboard"},
 {id:"automation",label:"Automate a recurring reporting workflow",serviceSlug:"reporting-automation"},
 {id:"forecast",label:"Forecast future sales, demand or another measure",serviceSlug:"forecasting-planning"},
 {id:"predict",label:"Predict a specific business outcome",serviceSlug:"predictive-modeling"},
 {id:"monthly",label:"Receive ongoing monthly analysis",serviceSlug:"monthly-analytics"},
 {id:"unsure",label:"I’m not sure what analysis I need",serviceSlug:"data-business-check"},
] as const;
export type FinderNeed = typeof finderNeeds[number]["id"];

// Only accept known homepage needs. Invalid or tampered links start at step one.
export function parseHomepageFinderNeeds(raw:string|null):FinderNeed[]{
 if(!raw||raw.length>200)return [];
 const ids=raw.split(",");
 if(!ids.length||ids.length>8||new Set(ids).size!==ids.length)return [];
 if(ids.some(id=>!finderNeeds.some(need=>need.id===id)))return [];
 if(ids.includes("unsure")&&ids.length>1)return [];
 return ids as FinderNeed[];
}

export type FinderAnswers = {needs:FinderNeed[];availability:""|"available"|"none"|"unsure";history:""|"yes"|"no"|"unsure";quality:""|"yes"|"no"|"unsure";outputs:""|"normal"|"clean"|"combine"|"both"};
export type FinderRecommendation = RequestedServiceSelection & {key:string;name:string;price:number;recurring:boolean;reason:string;supporting:boolean};
export const needsHistory=(needs:FinderNeed[])=>needs.some(n=>n==="forecast"||n==="predict");
export const needsSupportingQuestions=(needs:FinderNeed[])=>needs.some(n=>!["clean","prepare","consolidate","explore","unsure"].includes(n));
export function validateFinderAnswers(answers:FinderAnswers,stage:"needs"|"data"="data"){
 if(!answers.needs.length)return "Choose what you need help with, or select ‘I’m not sure’.";
 if(answers.needs.length>8)return "Choose up to eight needs for one project.";
 if(answers.needs.includes("unsure")&&answers.needs.length>1)return "Choose specific needs or ‘I’m not sure’, rather than both.";
 if(stage==="needs")return "";
 if(!answers.availability)return "Tell us whether business data is available.";
 if(answers.availability!=="available")return "";
 if(needsHistory(answers.needs)&&!answers.history)return "Tell us whether you have relevant historical records.";
 if(needsSupportingQuestions(answers.needs)&&(!answers.quality||!answers.outputs))return "Answer the data-quality and separate-dataset questions.";
 return "";
}
export function recommendFinderServices(answers:FinderAnswers){
 const error=validateFinderAnswers(answers);if(error)throw new Error(error);
 const recommendations:FinderRecommendation[]=[],notes:string[]=[];
 if(answers.availability!=="available")return {recommendations,notes:[answers.availability==="none"?"Gather the business data you want analyzed before ordering. File format alone does not determine the service you need.":"Check what business data is available before choosing a paid service. You can return to the finder when you know."]};
 function add(selection:RequestedServiceSelection,reason:string,supporting=false){
  const service=presentedServiceBySlug.get(selection.serviceSlug);if(!service)throw new Error("Unknown finder service.");
  const option=service.options?.find(o=>o.name===selection.serviceOption);if(service.options?.length&&!option)throw new Error("Unknown finder option.");
  const key=service.slug+"::"+(option?.name??"");const existing=recommendations.find(r=>r.key===key);
  if(existing){if(!existing.reason.includes(reason))existing.reason+=" "+reason;return;}
  recommendations.push({...selection,key,name:option?.name??service.name,price:option?.price??service.price,recurring:Boolean(service.recurring),reason,supporting});
 }
 for(const need of answers.needs){
  const match=finderNeeds.find(n=>n.id===need);if(!match)throw new Error("Unknown finder need.");
  if((need==="forecast"||need==="predict")&&answers.history!=="yes"){
   add({serviceSlug:"data-business-check"},"Your historical records are missing or uncertain. Assess what the available data can support before commissioning forecasting or predictive modeling.");continue;
  }
  add({serviceSlug:match.serviceSlug,...("serviceOption" in match?{serviceOption:match.serviceOption}:{})},need==="unsure"?"You have business data but need help identifying a useful analytical starting point.":"You asked to "+match.label.charAt(0).toLowerCase()+match.label.slice(1)+".");
 }
 if(needsSupportingQuestions(answers.needs)){
  if(answers.outputs==="clean"||answers.outputs==="both")add({serviceSlug:"data-cleaning-exploration",serviceOption:"Data Cleaning"},"You also requested a separate cleaned dataset as a deliverable.",true);
  if(answers.outputs==="combine"||answers.outputs==="both")add({serviceSlug:"data-cleaning-exploration",serviceOption:"Data Consolidation"},"You also requested a separate dataset combining related sources.",true);
  notes.push("Normal preparation and quality checks needed for the selected analysis or reporting work are included in its standard scope. Separate dataset deliverables are recommended only when requested.");
  if(answers.quality!=="no")notes.push("You reported possible data-quality issues. These do not automatically add another paid service; material limitations are assessed against the agreed scope.");
 }
 if(needsHistory(answers.needs)&&answers.history==="yes")notes.push("Forecasting needs suitable dated history; predictive modeling needs a measurable historical outcome and relevant inputs. Suitability is assessed from the supplied data.");
 return {recommendations,notes};
}
export function finderOrderHref(recommendations:RequestedServiceSelection[]){
 return "/order?services="+encodeURIComponent(JSON.stringify(recommendations.map(r=>({serviceSlug:r.serviceSlug,...(r.serviceOption?{serviceOption:r.serviceOption}:{})}))));
}
