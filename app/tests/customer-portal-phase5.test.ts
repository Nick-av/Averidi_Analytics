import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const analyst = fs.readFileSync("app/account/analyst/page.tsx", "utf8");
const overview = fs.readFileSync("app/account/analyst/overview/page.tsx", "utf8");
const insights = fs.readFileSync("app/account/analyst/insights/page.tsx", "utf8");
const advanced = fs.readFileSync("app/account/analyst/advanced/page.tsx", "utf8");
const css = fs.readFileSync("app/globals.css", "utf8");

test("Analyst leads with the customer job while retaining verification detail", () => {
  assert.match(analyst, /Upload your business data and ask questions in everyday business language/);
  assert.match(analyst, /How Averidi verifies answers/);
  assert.match(analyst, /if the data cannot support a reliable answer, Analyst says so/);
  assert.match(analyst, /What should I pay attention to\?/);
  assert.match(analyst, /You are not expected to clean columns, configure a schema or choose technical methods/);
});

test("business targets use an inline editor instead of a browser prompt", () => {
  assert.doesNotMatch(overview, /prompt\(/);
  assert.match(overview, /analyst-goal-editor/);
  assert.match(overview, /Business target/);
  assert.match(overview, /Save target/);
  assert.match(overview, /Cancel/);
  assert.match(overview, /action:"SET_GOAL"/);
});

test("advanced analysis keeps methodology available through progressive disclosure", () => {
  assert.match(advanced, /How the forecast is checked/);
  assert.match(advanced, /How unusual changes are checked/);
  assert.match(advanced, /How the model is validated/);
  assert.match(advanced, /Connection details/);
  assert.match(advanced, /Predictive relationships do not establish causation/);
});

test("insights explains customer outcomes before implementation detail", () => {
  assert.match(insights, /See important changes, save useful findings/);
  assert.match(insights, /How alerts are verified/);
  assert.match(insights, /Choose a metric and the change that should get your attention/);
  assert.match(insights, /new verified information to report/);
});

test("Analyst hierarchy styles support disclosure and inline goal editing", () => {
  assert.match(css, /\.analyst-trust/);
  assert.match(css, /\.analyst-method/);
  assert.match(css, /\.analyst-goal-editor/);
});
