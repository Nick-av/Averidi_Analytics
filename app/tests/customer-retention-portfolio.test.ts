import test from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";

const page=readFileSync("app/portfolio/customer-churn-prediction/page.tsx","utf8");
const deck=readFileSync("app/portfolio/customer-churn-prediction/SlideDeck.tsx","utf8");
const listing=readFileSync("app/portfolio/page.tsx","utf8");
const sitemap=readFileSync("app/sitemap.ts","utf8");

const slidePath=(index:number)=>`public/portfolio/customer-retention/slide-${String(index).padStart(2,"0")}.png`;

test("all 14 customer retention presentation slides are committed",()=>{
  for(let index=1;index<=14;index+=1) assert.ok(existsSync(slidePath(index)),slidePath(index));
  assert.equal(existsSync(slidePath(15)),false);
});

test("customer retention viewer is a 14-slide accessible deck",()=>{
  assert.match(deck,/SLIDE_COUNT=14/);
  assert.match(deck,/ArrowLeft/);
  assert.match(deck,/ArrowRight/);
  assert.match(deck,/aria-live="polite"/);
  assert.match(deck,/Show slide/);
});

test("customer retention page keeps the supplied presentation intact and qualifies reported metrics",()=>{
  assert.match(page,/retained in the viewer in their original order and wording/i);
  assert.match(page,/The presentation reports a ROC-AUC of 0\.695/i);
  assert.match(page,/Reported ROC-AUC/);
  assert.match(page,/Reported Recall/);
  assert.match(page,/Reported Precision/);
});

test("portfolio directory contains the fourth customer retention project",()=>{
  assert.match(listing,/href="\/portfolio\/customer-churn-prediction"/);
  assert.match(listing,/AI-Powered Customer Retention System for Company A/);
  assert.match(listing,/14-slide presentation/);
  assert.match(listing,/Reported ROC-AUC/);
});

test("customer retention project is discoverable in the sitemap",()=>{
  assert.match(sitemap,/\/portfolio\/customer-churn-prediction/);
});
