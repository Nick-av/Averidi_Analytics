import type { OrderQuestion } from "./orders/questionnaire";

const q = (
  id: string,
  label: string,
  type: OrderQuestion["type"] = "text",
  required = true,
  options: string[] = [],
  placeholder?: string,
  maxLength = type === "textarea" ? 1500 : 300,
): OrderQuestion => ({ id, label, type, required, options, placeholder, maxLength });

export const canonicalServiceQuestionnaires: Record<string, OrderQuestion[]> = {
  "data-business-check": [
    q("business_question", "What would you most like to understand from your data?", "textarea", true, [], "Describe the decision, problem or question you want the data to help with."),
    q("data_context", "What data should this check cover, and what does it represent?", "textarea", true, [], "Describe the relevant files, business area and what the records represent."),
  ],
  "data-cleaning-exploration": [
    q("data_problem", "What is wrong with the data, or what needs to be prepared?", "textarea", true, [], "Describe known quality, structure, preparation or consolidation needs."),
    q("scope_context", "Which data should this service cover?", "textarea", true, [], "Describe the coherent dataset or directly related sources that belong to this work."),
    q("intended_use", "What will the processed data be used for?", "textarea", false, [], "For example: reporting, analysis, dashboarding or modeling."),
  ],
  "business-performance-analysis": [
    q("business_question", "What business question should the analysis help answer?", "textarea", true, [], "Describe the change, performance issue or decision you want to understand."),
    q("analysis_scope", "Which part of the business and data should the analysis cover?", "textarea", true, [], "For example: a sales area, customer group, marketing activity, KPI set or relevant period."),
    q("comparison", "Is there a period, segment or benchmark you want compared?", "text", false, [], "For example: this quarter vs last quarter, product groups or channels."),
  ],
  "dashboards-reporting": [
    q("audience", "Who will use the report or dashboard?", "text", true, [], "For example: owner, management team, sales team or client."),
    q("metrics", "Which related questions or KPIs should the output cover?", "textarea", true, [], "List the measures, trends or business questions that belong in this reporting purpose."),
    q("reporting_purpose", "What decision or recurring review should this output support?", "textarea", true, [], "Describe how the report or dashboard will be used."),
    q("update_frequency", "How often will the output be used or updated?", "select", false, ["One time", "Weekly", "Monthly", "Quarterly", "Other"]),
  ],
  "reporting-automation": [
    q("current_process", "How is the report produced today?", "textarea", true, [], "Describe the files, steps, calculations and tools currently used."),
    q("frequency", "How often is the reporting process repeated?", "select", true, ["Daily", "Weekly", "Monthly", "Quarterly", "Other"]),
    q("desired_output", "What one recurring output should the workflow produce?", "textarea", true, [], "Describe the report, file or dashboard output this workflow should produce."),
    q("source_tools", "Which data sources and tools are involved?", "textarea", true, [], "List the recurring exports, systems, spreadsheets or tools used in the current process."),
  ],
  "forecasting-planning": [
    q("forecast_target", "What one primary measure do you want to forecast?", "text", true, [], "For example: total sales, product demand, revenue or order volume."),
    q("forecast_horizon", "How far ahead should the forecast look?", "text", true, [], "For example: 12 weeks, 6 months or 4 quarters."),
    q("planning_context", "What decision or planning process will use the forecast?", "textarea", true, [], "For example: inventory, staffing, budgeting or sales planning."),
  ],
  "predictive-modeling": [
    q("target_outcome", "What one specific measurable outcome do you want to predict?", "textarea", true, [], "Define the target clearly, such as churn, conversion or another measurable outcome."),
    q("historical_outcome", "Does your historical data contain the outcome you want to predict?", "select", true, ["Yes", "No", "Not sure"]),
    q("business_use", "How would the prediction be used?", "textarea", true, [], "Describe the decision or action the model would support."),
  ],
  "monthly-analytics": [
    q("monthly_focus", "What one recurring business-performance scope should the monthly analytics cover?", "textarea", true, [], "Describe the related KPIs, business area and recurring questions you want reviewed each month."),
    q("monthly_output", "What recurring monthly output do you need?", "select", true, ["Monthly analytics report", "Update to an agreed existing report or dashboard", "Not sure yet"]),
    q("monthly_data", "What data will you provide each month?", "textarea", true, [], "Describe the recurring files, exports or sources and whether their structure is reasonably consistent."),
  ],
};

export function canonicalQuestionnaireForService(slug: string) {
  return canonicalServiceQuestionnaires[slug] ?? null;
}
