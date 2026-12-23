import test from "node:test";
import assert from "node:assert/strict";
import {portfolioContent} from "../lib/portfolio-content";
import {readFileSync} from "node:fs";

const casePage=readFileSync("app/portfolio/[slug]/page.tsx","utf8");
const portfolioPage=readFileSync("app/portfolio/page.tsx","utf8");
const articleSeed=readFileSync("prisma/seed.ts","utf8");

const sum=(values:readonly (number|null)[])=>values.reduce<number>((total,value)=>total+(value??0),0);

test("portfolio examples use the U.S. and USD context",()=>{
  assert.equal(portfolioContent.length,3);
  for(const project of portfolioContent){
    assert.equal(project.caseStudy.meta.region,"United States");
    assert.equal(project.caseStudy.meta.currency,"USD");
    assert.equal(project.caseStudy.meta.dataStatus,"Synthetic data");
    assert.equal(project.caseStudy.version,2);
    assert.ok(project.caseStudy.businessSituation);
    assert.ok(project.caseStudy.businessQuestion);
    assert.ok(project.caseStudy.dataProfile.summary);
    assert.ok(project.caseStudy.dataPreparation.length>=4);
    assert.ok(project.caseStudy.methodology.length>=4);
    assert.ok(project.caseStudy.kpis.length>=4);
    assert.ok(project.caseStudy.charts.length>=2);
    assert.ok(project.caseStudy.findings.length>=4);
    assert.ok(project.caseStudy.qualityChecks.length>=4);
    assert.ok(project.caseStudy.recommendations.length>=3);
    assert.ok(project.caseStudy.limitations.length>=4);
    assert.ok(project.caseStudy.deliverables.length>=4);
    assert.ok(project.caseStudy.businessValue);
    assert.ok(project.caseStudy.relatedService.slug);
    assert.ok(project.caseStudy.disclosure.includes("fictional"));
  }
});

test("e-commerce example is internally consistent",()=>{
  const c=portfolioContent[0].caseStudy;
  assert.equal(sum(c.charts[0].data),2123);
  assert.equal(sum(c.charts[1].data),2123);
  assert.equal(sum(c.charts[2].data),2123);
  assert.equal(2123000/21360,99.39138576779027);
});

test("customer example segment totals reconcile",()=>{
  const c=portfolioContent[1].caseStudy;
  assert.equal(sum(c.charts[0].data),8240);
  assert.equal(sum(c.charts[1].data),2740);
  assert.equal(740/2740,0.27007299270072993);
});

test("forecast example has 36 historical months and a reconciled six-month forecast",()=>{
  const c=portfolioContent[2].caseStudy;
  const historical=c.charts[0].data;
  const forecast=c.charts[1].forecast.filter((v)=>v!==null) as number[];
  assert.equal(historical.length,36);
  assert.equal(forecast.length,6);
  assert.equal(sum(historical),10425);
  assert.equal(sum(c.charts[1].actual),2172);
  assert.equal(sum(forecast),2272);
  assert.equal(Math.round((2272/2172-1)*1000)/10,4.6);
  assert.equal(c.kpis.find(x=>x.label==="Forecast Revenue")?.value,"$2.272M");
  assert.equal(c.kpis.find(x=>x.label==="Backtest MAPE")?.value,"0.7%");
});

test("forecast backtest is reproducible from the synthetic history",()=>{
  const c=portfolioContent[2].caseStudy;
  const historical=[...c.charts[0].data];
  const y2023=historical.slice(0,12);
  const y2024=historical.slice(12,24);
  const y2025=historical.slice(24,36);
  const backtest=y2024.map((value,i)=>value*(y2024[i]/y2023[i]));
  const mape=backtest.reduce((total,value,i)=>total+Math.abs((y2025[i]-value)/y2025[i]),0)/12;
  assert.equal(Math.round(mape*1000)/10,0.7);
  const finalForecast=y2025.slice(0,6).map((value,i)=>{
    const growth2024=y2024[i]/y2023[i]-1;
    const growth2025=y2025[i]/y2024[i]-1;
    return Math.round(value*(1+(growth2024+growth2025)/2));
  });
  assert.deepEqual(finalForecast,[355,364,374,390,386,403]);
});


test("portfolio examples link to current core services",()=>{
  const current=new Set(["data-business-check","data-cleaning-exploration","business-performance-analysis","dashboards-reporting","forecasting-planning","predictive-modeling","reporting-automation","monthly-analytics"]);
  for(const project of portfolioContent) assert.ok(current.has(project.caseStudy.relatedService.slug), project.caseStudy.relatedService.slug);
});

test("analytical proof sections distinguish evidence from recommendations",()=>{
  for(const project of portfolioContent){
    const c=project.caseStudy;
    assert.ok(c.qualityChecks.every(x=>x.length>30),project.slug+" validation");
    assert.ok(c.limitations.every(x=>x.length>40),project.slug+" limitations");
    assert.ok(c.recommendations.every(x=>x.title.length>8&&x.text.length>50),project.slug+" recommendations");
    assert.match(c.disclosure,/fictional/i);
  }
  const forecast=portfolioContent[2].caseStudy;
  assert.match(forecast.kpis.find(x=>x.label==="Backtest MAPE")?.detail??"",/not evidence of future accuracy/i);
  assert.match(forecast.findings[1].text,/should not be generalized/i);
  assert.match(forecast.limitations[0],/synthetic/i);
});

test("Example Work renders the full analytical proof chain",()=>{
  for(const label of ["DATASET","DATA PREPARATION","METHOD","KEY METRICS","VISUAL ANALYSIS","KEY FINDINGS","BUSINESS INTERPRETATION","VALIDATION","DECISION USE","LIMITATIONS","DELIVERABLE","BUSINESS VALUE","RELATED INSIGHTS"]){
    assert.match(casePage,new RegExp(label));
  }
  assert.match(casePage,/c\.qualityChecks\.map/);
  assert.match(casePage,/c\.recommendations\.map/);
  assert.match(casePage,/c\.limitations\.map/);
  assert.match(portfolioPage,/ecommerce sales, customer analysis and sales forecasting/i);
  assert.match(portfolioPage,/checks, limitations and decision use/i);
});

test("Example Work related Insights are real published editorial targets",()=>{
  for(const project of portfolioContent){
    assert.ok(project.caseStudy.relatedInsightSlugs.length>=1,project.slug);
    for(const slug of project.caseStudy.relatedInsightSlugs){
      assert.ok(articleSeed.includes('slug:"'+slug+'"'),project.slug+" -> "+slug);
    }
  }
  assert.match(casePage,/published:true/);
  assert.match(casePage,/href=\{"\/insights\/"\+item\.slug\}/);
});

test("forecast copy contains no stale pre-validation totals",()=>{
  const forecast=JSON.stringify(portfolioContent[2]);
  assert.doesNotMatch(forecast,/\$2\.457M/);
  assert.doesNotMatch(forecast,/13\.1%/);
  assert.match(forecast,/\$2\.272M/);
  assert.match(forecast,/4\.6%/);
});
