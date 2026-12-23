import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("public Analyst acquisition page owns AI data-analysis intent without exposing the private application",()=>{
 const page=readFileSync("app/services/averidi-analyst/page.tsx","utf8");
 assert.match(page,/AI Data Analysis for Business/);
 assert.match(page,/standalone monthly/i);
 assert.match(page,/No other Averidi service required/);
 assert.match(page,/CSV or XLSX/);
 assert.match(page,/human-delivered/);
 assert.match(page,/SoftwareApplication/);
 assert.match(page,/BreadcrumbList/);
 assert.match(page,/FAQPage/);
 assert.doesNotMatch(page,/OpenAI/);
 assert.doesNotMatch(page,/\$\d+\/month/);
});

test("public discovery links to Analyst while the private workspace remains robots-excluded",()=>{
 const layout=readFileSync("app/layout.tsx","utf8");
 const services=readFileSync("app/services/page.tsx","utf8");
 const sitemap=readFileSync("app/sitemap.ts","utf8");
 const robots=readFileSync("app/robots.ts","utf8");
 assert.match(layout,/href="\/services\/averidi-analyst"/);
 assert.match(services,/href="\/services\/averidi-analyst"/);
 assert.match(sitemap,/\/services\/averidi-analyst/);
 assert.match(robots,/"\/account"/);
});

test("Analyst public claims stay inside implemented autonomous scope",()=>{
 const page=readFileSync("app/services/averidi-analyst/page.tsx","utf8");
 const scope=readFileSync("docs/analyst-defined-scope-acceptance.md","utf8");
 const autonomous=readFileSync("docs/analyst-autonomous-capabilities.md","utf8");
 for(const claim of ["forecast","predictive modeling","CSV","XLSX","PDF"]){
   assert.match(page,new RegExp(claim,"i"));
   assert.match(scope+autonomous,new RegExp(claim,"i"));
 }
 assert.match(page,/six prepared periods/i);
 assert.match(autonomous,/at least six usable prepared periods/i);
});

test("privacy description matches the current hosted deterministic architecture",()=>{
 const privacy=readFileSync("app/privacy/page.tsx","utf8");
 assert.match(privacy,/hosted language-model provider/);
 assert.match(privacy,/deterministic analytics and modeling code/);
 assert.match(privacy,/Raw dataset rows and records are excluded/);
 assert.doesNotMatch(privacy,/OpenAI as Averidi's configured AI provider/);
});
