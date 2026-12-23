import test from "node:test";
import assert from "node:assert/strict";
import { canonicalQuestionnaireForService } from "../lib/service-questionnaires";
import { validateQuestionnaireAnswers } from "../lib/orders/questionnaire";

test("defines questionnaires for all eight core services", () => {
  const slugs = [
    "data-business-check",
    "data-cleaning-exploration",
    "business-performance-analysis",
    "dashboards-reporting",
    "reporting-automation",
    "forecasting-planning",
    "predictive-modeling",
    "monthly-analytics",
  ];
  for (const slug of slugs) assert.ok((canonicalQuestionnaireForService(slug) ?? []).length > 0, slug);
});

test("business performance questionnaire captures both the question and its scope", () => {
  const questions = canonicalQuestionnaireForService("business-performance-analysis")!;
  assert.equal(questions.some((question) => question.id === "analysis_focus"), false);
  assert.throws(
    () => validateQuestionnaireAnswers(questions, { business_question: "Why did sales change?" }),
    /Which part of the business and data/,
  );
  const clean = validateQuestionnaireAnswers(questions, {
    business_question: "Why did sales change?",
    analysis_scope: "Online sales for the last two quarters.",
  });
  assert.equal(clean.business_question, "Why did sales change?");
  assert.equal(clean.analysis_scope, "Online sales for the last two quarters.");
});

test("data processing questionnaire requires the coherent data scope", () => {
  const questions = canonicalQuestionnaireForService("data-cleaning-exploration")!;
  assert.throws(
    () => validateQuestionnaireAnswers(questions, { data_problem: "Duplicate customer rows." }),
    /Which data should this service cover/,
  );
});

test("reporting automation captures sources and tools as part of feasibility", () => {
  const questions = canonicalQuestionnaireForService("reporting-automation")!;
  assert.ok(questions.some((question) => question.id === "source_tools" && question.required));
});

test("forecasting requires target, horizon and planning use", () => {
  const questions = canonicalQuestionnaireForService("forecasting-planning")!;
  assert.throws(
    () => validateQuestionnaireAnswers(questions, {
      forecast_target: "Monthly sales",
      forecast_horizon: "6 months",
    }),
    /planning process/,
  );
});

test("predictive modeling requires a defined target and data-suitability answer", () => {
  const questions = canonicalQuestionnaireForService("predictive-modeling")!;
  assert.throws(
    () => validateQuestionnaireAnswers(questions, { target_outcome: "Customer churn" }),
    /Please answer/,
  );
});

test("monthly analytics captures one monthly scope, output and recurring data", () => {
  const questions = canonicalQuestionnaireForService("monthly-analytics")!;
  assert.equal(questions.some((question) => question.id === "reporting_cadence"), false);
  const ids = questions.map((question) => question.id);
  assert.deepEqual(ids, ["monthly_focus", "monthly_output", "monthly_data"]);
  assert.ok(questions.every((question) => question.required));
});
