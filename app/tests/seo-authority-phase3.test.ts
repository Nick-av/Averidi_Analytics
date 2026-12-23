import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Phase 3 publishes an inspectable editorial evidence standard",()=>{
 const page=readFileSync("app/editorial-standards/page.tsx","utf8");
 assert.match(page,/Evidence before authority/);
 assert.match(page,/Analytics in practice/);
 assert.match(page,/Sources and references/);
 assert.match(page,/Updates and corrections/);
 assert.match(page,/Commercial independence/);
 assert.doesNotMatch(page,/customer testimonials?/i);
 assert.doesNotMatch(page,/certified/i);
});

test("Insight evidence is governed and attached to article output",()=>{
 const article=readFileSync("app/insights/[slug]/page.tsx","utf8");
 const evidence=readFileSync("lib/editorial-evidence.ts","utf8");
 assert.match(article,/articleSources\(article,\s*article\.slug\)/);
 assert.match(article,/return insightSources\[slug\]/);
 assert.match(article,/SOURCES &amp; FURTHER READING/);
 assert.match(article,/citation: sources\.map/);
 assert.match(article,/\/editorial-standards/);
 assert.match(evidence,/National Institute of Standards and Technology/);
 assert.match(evidence,/itl\.nist\.gov/);
});

test("Methodology exposes primary validation references without invented authority",()=>{
 const page=readFileSync("app/methodology/page.tsx","utf8");
 assert.match(page,/TECHNICAL REFERENCES/);
 assert.match(page,/NIST — Process Modeling/);
 assert.match(page,/NIST — Model Validation/);
 assert.match(page,/\/editorial-standards/);
 assert.doesNotMatch(page,/industry-leading/i);
 assert.doesNotMatch(page,/best-in-class/i);
});

test("Editorial standards are discoverable but do not replace core commercial pages",()=>{
 const sitemap=readFileSync("app/sitemap.ts","utf8");
 const layout=readFileSync("app/layout.tsx","utf8");
 assert.match(sitemap,/\/editorial-standards/);
 assert.match(layout,/href="\/editorial-standards"/);
 assert.match(layout,/href="\/services"/);
 assert.match(layout,/href="\/services\/averidi-analyst"/);
});
