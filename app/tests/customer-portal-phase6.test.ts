import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const css=fs.readFileSync("app/globals.css","utf8");
const shell=fs.readFileSync("components/account/AccountPortalShell.tsx","utf8");
const analyst=fs.readFileSync("app/account/analyst/page.tsx","utf8");
const insights=fs.readFileSync("app/account/analyst/insights/page.tsx","utf8");
const advanced=fs.readFileSync("app/account/analyst/advanced/page.tsx","utf8");
const subscriptions=fs.readFileSync("app/account/subscriptions/page.tsx","utf8");

test("desktop account navigation remains semantic and route aware",()=>{
 assert.match(shell,/<nav className="portal-nav" aria-label="Customer account">/);
 assert.match(shell,/aria-current=\{active \? "page" : undefined\}/);
});

test("narrow portal navigation becomes a compact scrollable rail",()=>{
 assert.match(css,/@media\(max-width:900px\)[\s\S]*?\.portal-nav\{display:flex;flex-direction:row;overflow-x:auto/);
 assert.match(css,/\.portal-nav a\{min-height:42px/);
});

test("portal and Analyst controls expose visible keyboard focus",()=>{
 assert.match(css,/:focus-visible\{outline:3px solid #2F80FF/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});

test("important portal metadata is not left at tiny display sizes",()=>{
 assert.match(css,/\.portal-order>div>span,[\s\S]*?font-size:12px/);
 assert.match(css,/\.portal-unread\{font-size:11px/);
});

test("Analyst workspace controls have accessible names",()=>{
 assert.match(analyst,/aria-label="Upload destination"/);
 assert.match(analyst,/aria-label="Dataset name"/);
 assert.match(analyst,/aria-label="Choose dataset file"/);
 assert.match(analyst,/aria-label="Optional second dataset"/);
 assert.match(analyst,/aria-label="Ask Averidi Analyst"/);
 assert.match(insights,/aria-label="Alert dataset"/);
 assert.match(insights,/aria-label="Alert metric"/);
 assert.match(insights,/aria-label="Alert condition"/);
 assert.match(insights,/aria-label="Alert threshold"/);
 assert.match(advanced,/aria-label="Forecast metric"/);
 assert.match(advanced,/aria-label="Forecast horizon"/);
 assert.match(advanced,/aria-label="Anomaly metric"/);
 assert.match(advanced,/aria-label="Predictive model outcome"/);
 assert.match(advanced,/aria-label="Live data source name"/);
});

test("subscription file upload has a visible label",()=>{
 assert.match(subscriptions,/<label className="field">Cycle data files<input type="file"/);
});

test("Analyst responsive rules prevent squeezed multi-column controls",()=>{
 assert.match(css,/@media\(max-width:900px\)[\s\S]*?\.analyst-sidebar\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/@media\(max-width:650px\)[\s\S]*?\.analyst-sidebar\{grid-template-columns:1fr\}/);
 assert.match(css,/\.analyst-bar-row\{grid-template-columns:1fr\}/);
});
