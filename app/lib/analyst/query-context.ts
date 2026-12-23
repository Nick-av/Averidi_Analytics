import type { AnalystRow } from "./ingest";
import type { DerivedMetric } from "./derived-metrics";
import type { FieldContext, MetricContext } from "./intelligence";
import type { AnalystPlan } from "./engine";

export function preparedDerivedMetrics(semanticJson: string | null | undefined, fields: Array<{sourceName:string}>): DerivedMetric[] {
  let definitions: unknown; try { definitions = JSON.parse(semanticJson || "{}").derivedMetrics; } catch { return []; }
  if (!Array.isArray(definitions)) return [];
  const approved = new Set(fields.map(field => field.sourceName));
  return definitions.filter((metric): metric is DerivedMetric => {
    if (!metric || typeof metric !== "object") return false;
    const item = metric as DerivedMetric;
    const arity = item.formula === "DISTINCT_COUNT" ? 1 : 2;
    return item.status === "VALIDATED" && typeof item.key === "string" && typeof item.name === "string" && ["RATIO_OF_SUMS", "SUM_DIFFERENCE", "DISTINCT_COUNT", "SUM_PER_DISTINCT"].includes(item.formula) && Array.isArray(item.inputs) && item.inputs.length === arity && item.inputs.every(input => approved.has(input));
  });
}
export function analystQueryContext<T extends FieldContext>(fields: T[], metrics: MetricContext[], rows: AnalystRow[], semanticJson?: string | null) {
  const physical = fields.map(field => ({ ...field, aggregation:metrics.find(metric=>metric.fieldName===field.sourceName)?.aggregation, observedValues: field.role === "DIMENSION" ? [...new Set(rows.map(row => row[field.sourceName]).filter(value => value !== null && value !== undefined).map(String))].slice(0, 200) : [] }));
  const derived = preparedDerivedMetrics(semanticJson, fields);
  return {
    fields: [...physical, ...derived.map(metric => ({ sourceName: "derived:" + metric.key, label: metric.name, semanticKey: metric.key, dataType: "NUMBER", role: "METRIC", approvedAt: new Date(), derivedMetric: metric, observedValues: [] }))],
    metrics: [...metrics, ...derived.map(metric => ({ key: metric.key, name: metric.name, fieldName: "derived:" + metric.key, aggregation: "sum", format: metric.format }))],
    derived,
  };
}
function escape(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
export function constrainQuestionPlan(question: string, plan: AnalystPlan, fields: FieldContext[]): AnalystPlan {
  if (!plan.canAnswer) return plan;
  const filters = [...(plan.filters || [])];
  const metric=fields.find(field=>field.sourceName===plan.metricField);
  if(metric?.aggregation&&!/\b(sum|total|average|avg|mean|count|how many|minimum|min|maximum|max)\b/i.test(question))plan={...plan,aggregation:metric.aggregation as AnalystPlan["aggregation"]};
  const ranking = question.match(/\b(top|bottom|lowest|highest)\s+(\d+)\b/i);
  if (ranking && plan.tool === "group_by") { plan = { ...plan, sortDirection: /bottom|lowest/i.test(ranking[1]) ? "asc" : "desc", limit: Math.min(20, Math.max(1, Number(ranking[2]))) }; }
  if(["aggregate","group_by"].includes(plan.tool)){
    let remaining=question.toLowerCase();const mentioned=new Set<string>();
    for(const field of fields.filter(field=>field.role==="METRIC").sort((a,b)=>b.label.length-a.label.length)){const phrase=new RegExp("\\b"+escape(field.label)+"\\b","ig");if(phrase.test(remaining)){mentioned.add(field.sourceName);remaining=remaining.replace(phrase,"");}}
    if(mentioned.size>1)return{...plan,canAnswer:false,reason:"This request names multiple measures. Please ask one measure at a time so each requested calculation is preserved."};
  }
  const dimensions = fields.filter(field => field.role === "DIMENSION");
  let grounded = false;
  for (const field of dimensions) {
    const names = [field.sourceName, field.label].map(escape).join("|");
    const matches = (field.observedValues || []).filter(value => new RegExp("\\b(?:in|for|from|within)\\s+" + escape(value) + "(?=$|[\\s?.!,])|\\b(?:" + names + ")\\s*(?:=|is|equals|:)\\s*" + escape(value) + "(?=$|[\\s?.!,])", "i").test(question));
    if(matches.length&&/\b(?:or|and)\b/i.test(question.slice(question.toLowerCase().indexOf(matches[0].toLowerCase())+matches[0].length))) return {...plan,canAnswer:false,reason:"Please select one segment value per question; combined segment conditions must not be guessed."};
    if (matches.length > 1) return { ...plan, canAnswer: false, reason: "Please select one value for " + field.label + "; this question contains multiple segment values." };
    if (matches.length) { grounded = true; if (!filters.some(filter => filter.field === field.sourceName && String(filter.value).toLowerCase() === matches[0].toLowerCase())) filters.push({ field: field.sourceName, operator: "eq", value: matches[0] }); }
  }
  const date = fields.filter(field => field.role === "DATE");
  const relative = /\b(last month|this month|last year|this year|ytd|year to date)\b/i.exec(question);
  if(relative&&!["compare_periods","drivers","variance"].includes(plan.tool)){
    if(date.length!==1)return{...plan,canAnswer:false,reason:"The requested time filter requires one approved date field."};
    const now=new Date(),year=now.getUTCFullYear(),month=now.getUTCMonth(),term=relative[1].toLowerCase();let start:Date,end:Date;
    if(term.includes("month")){const m=month-(term==="last month"?1:0);start=new Date(Date.UTC(year,m,1));end=term==="this month"?now:new Date(Date.UTC(year,m+1,0));}
    else{const y=year-(term==="last year"?1:0);start=new Date(Date.UTC(y,0,1));end=term==="last year"?new Date(Date.UTC(y,11,31)):now;}
    filters.push({field:date[0].sourceName,operator:"gte",value:start.toISOString().slice(0,10)},{field:date[0].sourceName,operator:"lte",value:end.toISOString().slice(0,10)});grounded=true;
  }
  const singleRange = question.match(/\bfrom\s+(\d{4}-\d{2}-\d{2})\s+(?:to|through)\s+(\d{4}-\d{2}-\d{2})\b/i);
  if (singleRange && !["compare_periods", "drivers", "variance"].includes(plan.tool)) {
    if (date.length !== 1 || singleRange[1] > singleRange[2]) return { ...plan, canAnswer: false, reason: "This date filter requires one approved date field and a valid ordered range." };
    filters.push({field:date[0].sourceName,operator:"gte",value:singleRange[1]}, {field:date[0].sourceName,operator:"lte",value:singleRange[2]}); grounded = true;
  }
  // A qualifier must never disappear into an overall total when it cannot be grounded.
  const scopeQuestion=question.replace(/\b(?:for me|for us|in (?:this|the) (?:data|dataset|file)|from (?:this|the|my) (?:data|dataset|file)|for (?:this|the|my|our) business|for patterns)\b/ig, "");
  const qualifier = /\b(?:in|for|from|within)\s+(?!each\b|every\b|all\b|the (?:dataset|data)\b|a model\b)([a-z0-9][a-z0-9 _-]*)(?:[?.!]|$)/i.exec(scopeQuestion);
  if (qualifier && !grounded && !filters.some(filter=>filter.operator==="eq"&&qualifier[1].toLowerCase().includes(String(filter.value).toLowerCase())) && !["compare_periods", "drivers", "variance"].includes(plan.tool)) return { ...plan, canAnswer: false, reason: "I could not ground the requested filter in the prepared data. Please name the field and one observed value or an explicit date range." };
  return { ...plan, filters:[...new Map(filters.map(filter=>[JSON.stringify(filter),filter])).values()] };
}
