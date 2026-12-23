import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const main=fs.readFileSync("app/account/analyst/page.tsx","utf8");
const overview=fs.readFileSync("app/account/analyst/overview/page.tsx","utf8");
const insights=fs.readFileSync("app/account/analyst/insights/page.tsx","utf8");
const advanced=fs.readFileSync("app/account/analyst/advanced/page.tsx","utf8");
const css=fs.readFileSync("app/globals.css","utf8");

test("Analyst keeps autonomous business-language positioning and verification disclosure",()=>{
 assert.match(main,/Upload your business data and ask questions in everyday business language/);
 assert.match(main,/You are not expected to clean columns, configure a schema or choose technical methods/);
 assert.match(main,/How Averidi verifies answers/);
 assert.match(main,/What should I pay attention to\?/);
});

test("saving an Analyst answer uses inline customer feedback instead of a browser alert",()=>{
 assert.match(main,/setNotice\("Saved to Insights & alerts\."\)/);
 assert.match(main,/role="status"/);
 assert.doesNotMatch(main,/window\.alert/);
});

test("all Analyst workspaces expose consistent section navigation",()=>{
 for(const page of [overview,insights,advanced]) assert.match(page,/href="\/account\/analyst"/);
 assert.match(overview,/href="\/account\/analyst\/insights"/);
 assert.match(overview,/href="\/account\/analyst\/advanced"/);
 assert.match(insights,/href="\/account\/analyst\/overview"/);
 assert.match(insights,/href="\/account\/analyst\/advanced"/);
 assert.match(advanced,/href="\/account\/analyst\/overview"/);
 assert.match(advanced,/href="\/account\/analyst\/insights"/);
 assert.match(overview,/className="analyst-shell"/);
 assert.match(insights,/className="analyst-shell"/);
 assert.match(advanced,/className="analyst-shell"/);
});

test("overview preserves designed target editing and verified exports",()=>{
 assert.match(overview,/analyst-goal-editor/);
 assert.doesNotMatch(overview,/prompt\(/);
 assert.match(overview,/AnalystDownloads/);
 assert.match(fs.readFileSync("components/account/AnalystDownloads.tsx","utf8"),/\/api\/analyst\//);
 assert.match(fs.readFileSync("components/account/AnalystDownloads.tsx","utf8"),/analyst-toolbar/);
});

test("advanced Analyst preserves technical evidence behind disclosure and protects one-time credentials visually",()=>{
 assert.match(advanced,/How the forecast is checked/);
 assert.match(advanced,/How the model is validated/);
 assert.match(advanced,/Technical evidence/);
 assert.match(advanced,/Copy this secret now; it is shown once/);
 assert.match(advanced,/analyst-credential/);
 assert.match(advanced,/analyst-results/);
});

test("Analyst UX additions remain responsive and keyboard visible",()=>{
 assert.match(css,/\.analyst-toolbar\{/);
 assert.match(css,/\.analyst-results>details>summary:focus-visible/);
 assert.match(css,/@media\(max-width:650px\)[\s\S]*?\.analyst-toolbar\{display:grid/);
});
