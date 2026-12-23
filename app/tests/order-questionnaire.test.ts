import test from "node:test";
import assert from "node:assert/strict";
import { parseOrderQuestionnaire, validateQuestionnaireAnswers } from "../lib/orders/questionnaire";

test("parses valid service questionnaire definitions", () => {
  const questions = parseOrderQuestionnaire(JSON.stringify([
    { id: "goal", label: "Primary goal", type: "select", required: true, options: ["Sales", "Costs"] },
    { id: "notes", label: "Notes", type: "textarea", required: false, maxLength: 1000 },
  ]));
  assert.equal(questions.length, 2);
  assert.equal(questions[0].type, "select");
  assert.deepEqual(questions[0].options, ["Sales", "Costs"]);
});

test("rejects missing required questionnaire answers", () => {
  const questions = parseOrderQuestionnaire(JSON.stringify([
    { id: "goal", label: "Primary goal", required: true, type: "text" },
  ]));
  assert.throws(() => validateQuestionnaireAnswers(questions, {}), /Primary goal/);
});

test("rejects invalid select values and oversized answers", () => {
  const questions = parseOrderQuestionnaire(JSON.stringify([
    { id: "goal", label: "Primary goal", required: true, type: "select", options: ["Sales"] },
    { id: "notes", label: "Notes", required: false, type: "textarea", maxLength: 5 },
  ]));
  assert.throws(() => validateQuestionnaireAnswers(questions, { goal: "Other" }), /valid answer/);
  assert.throws(() => validateQuestionnaireAnswers(questions, { goal: "Sales", notes: "123456" }), /too long/);
});

test("ignores malformed questionnaire configuration safely", () => {
  assert.deepEqual(parseOrderQuestionnaire("{bad"), []);
  assert.deepEqual(parseOrderQuestionnaire("[]"), []);
});
