import test from "node:test";
import assert from "node:assert/strict";
import {finderNeeds,recommendFinderServices,validateFinderAnswers,finderOrderHref,parseHomepageFinderNeeds,type FinderAnswers,type FinderNeed} from "../lib/services/finder";
import {parseOrderPreselection} from "../lib/orders/preselection";
import {resolveServiceSelections,orderTotals} from "../lib/orders/selections";
const answers=(needs:FinderNeed[],patch:Partial<FinderAnswers>={}):FinderAnswers=>({needs,availability:"available",history:"yes",quality:"no",outputs:"normal",...patch});
test("every finder need resolves to an exact existing catalogue option and price",()=>{
 for(const need of finderNeeds){const result=recommendFinderServices(answers([need.id]));assert.equal(result.recommendations.length,1);const [r]=result.recommendations,[resolved]=resolveServiceSelections([r]);assert.equal(r.name,resolved.serviceOption||resolved.serviceName);assert.equal(r.price,resolved.price);assert.equal(r.recurring,resolved.recurring);}
 assert.equal(recommendFinderServices(answers(["sales"])).recommendations[0].name,"Sales Analysis");assert.equal(recommendFinderServices(answers(["dashboard"])).recommendations[0].price,499);
});
test("specific combinations preserve distinct options within the same group and exact totals",()=>{
 const result=recommendFinderServices(answers(["sales","customers","monthly"],{outputs:"both"}));assert.deepEqual(result.recommendations.map(r=>r.name),["Sales Analysis","Customer Analysis","Monthly Analytics","Data Cleaning","Data Consolidation"]);const totals=orderTotals(resolveServiceSelections(result.recommendations));assert.deepEqual(totals,{oneTime:1146,recurringMonthly:399});assert.ok(result.recommendations.slice(-2).every(r=>r.supporting));
});
test("ordinary preparation and data quality do not automatically add paid services",()=>{
 for(const quality of ["yes","no","unsure"] as const){const r=recommendFinderServices(answers(["report"],{quality}));assert.deepEqual(r.recommendations.map(r=>r.name),["Business Report"]);assert.match(r.notes.join(" "),/included/);}
 const r=recommendFinderServices(answers(["clean","sales"],{outputs:"both"}));assert.equal(r.recommendations.filter(r=>r.name==="Data Cleaning").length,1);
});
test("unavailable data and uncertain modeling history do not imply an eligible forecasting purchase",()=>{
 for(const availability of ["none","unsure"] as const)assert.equal(recommendFinderServices(answers(["forecast"],{availability,history:"",outputs:"",quality:""})).recommendations.length,0);
 for(const history of ["no","unsure"] as const){const r=recommendFinderServices(answers(["forecast","predict","sales"],{history}));assert.deepEqual(r.recommendations.map(r=>r.name),["Data & Business Check","Sales Analysis"]);assert.match(r.recommendations[0].reason,/historical records/);}
});
test("finder validation requires relevant answers and respects the eight-service order limit",()=>{
 assert.ok(validateFinderAnswers(answers([])));assert.ok(validateFinderAnswers(answers(["sales"],{availability:""})));assert.ok(validateFinderAnswers(answers(["forecast"],{history:""})));assert.ok(validateFinderAnswers(answers(["sales"],{quality:""})));assert.ok(validateFinderAnswers(answers(["sales"],{outputs:""})));assert.ok(validateFinderAnswers(answers(["unsure","sales"])));assert.ok(validateFinderAnswers(answers(finderNeeds.slice(0,9).map(n=>n.id))));assert.equal(validateFinderAnswers(answers(["clean"],{history:"",quality:"",outputs:""})),"");
});
test("order handoff preserves combinations and obtains prices from the catalogue",()=>{
 const r=recommendFinderServices(answers(["sales","customers"],{outputs:"combine"})),href=finderOrderHref(r.recommendations),raw=new URL(href,"http://example.test").searchParams.get("services")!,parsed=parseOrderPreselection(raw);assert.equal(parsed.error,"");assert.deepEqual(parsed.selections,r.recommendations.map(r=>({serviceSlug:r.serviceSlug,serviceOption:r.serviceOption})));assert.equal(orderTotals(resolveServiceSelections(parsed.selections)).oneTime,947);
 const tampered=parseOrderPreselection(JSON.stringify([{serviceSlug:"business-performance-analysis",serviceOption:"Sales Analysis",price:1}]));assert.equal(resolveServiceSelections(tampered.selections)[0].price,299);
});
test("malformed, duplicated, unknown and oversized linked selections are safely rejected",()=>{
 const valid={serviceSlug:"monthly-analytics"};for(const raw of ["not-json","{}","[]",JSON.stringify([null]),JSON.stringify([{serviceSlug:"bad"}]),JSON.stringify([{serviceSlug:"business-performance-analysis",serviceOption:"bad"}]),JSON.stringify([valid,valid]),JSON.stringify(Array(9).fill(valid))," ".repeat(4097),[JSON.stringify([valid]),JSON.stringify([valid])]]){const p=parseOrderPreselection(raw);assert.deepEqual(p.selections,[]);assert.ok(p.error);}
 assert.deepEqual(parseOrderPreselection(undefined),{selections:[],error:""});
});

test("homepage selections safely prefill the existing finder",()=>{
 assert.deepEqual(parseHomepageFinderNeeds("sales,customers"),["sales","customers"]);
 assert.deepEqual(parseHomepageFinderNeeds("unsure"),["unsure"]);
 for(const invalid of [null,"","sales,sales","sales,unsure","unknown","sales,unknown",Array(9).fill("sales").join(","),"x".repeat(201)])assert.deepEqual(parseHomepageFinderNeeds(invalid),[]);
 const r=recommendFinderServices(answers(parseHomepageFinderNeeds("sales,customers")));
 assert.deepEqual(r.recommendations.map(x=>x.name),["Sales Analysis","Customer Analysis"]);
});
