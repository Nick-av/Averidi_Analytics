import { test } from "node:test";
import assert from "node:assert/strict";
import { salesMetricRulesSchema,salesMetricRulesToEngineSemantics } from "../src/engines/sales/metric-rules";

const valid={
 versionId:"version-1",grain:"ORDER",currency:"USD",currencyMode:"SINGLE",
 revenueBasis:"NET",costBasis:"COGS",refundsIncluded:true,discountsIncluded:true,
 taxIncluded:false,shippingIncluded:false,cancellationTreatment:"ALREADY_EXCLUDED",
 returnTreatment:"ALREADY_NETTED",
};

test("explicit business-rule choices match the governed metric engine",()=>{
 const result=salesMetricRulesSchema.parse(valid);
 assert.equal(result.grain,"ORDER");
 assert.equal(salesMetricRulesToEngineSemantics(result).revenueBasis,"NET");
 assert.equal(salesMetricRulesToEngineSemantics(result).costBasis,"COGS");
});
test("currency decisions cannot imply a single currency without its code",()=>{
 assert.equal(salesMetricRulesSchema.safeParse({...valid,currency:null}).success,false);
 assert.equal(salesMetricRulesSchema.safeParse({...valid,currencyMode:"MULTI"}).success,false);
 assert.equal(salesMetricRulesSchema.safeParse({...valid,currency:"US dollars"}).success,false);
});
test("business rules reject fabricated statuses and implicit confirmations",()=>{
 assert.equal(salesMetricRulesSchema.safeParse({...valid,grain:"INFERRED"}).success,false);
 assert.equal(salesMetricRulesSchema.safeParse({...valid,revenueBasis:"PROBABLY_NET"}).success,false);
 assert.equal(salesMetricRulesSchema.safeParse({...valid,qualityStatus:"PASS"}).success,false);
 assert.equal(salesMetricRulesSchema.safeParse({...valid,versionId:""}).success,false);
});


test("line-item grain keeps monetary metrics blocked unless per-line amounts are explicitly confirmed",()=>{
 const missing=salesMetricRulesSchema.parse({...valid,grain:"ORDER_ITEM"});
 const notConfirmed=salesMetricRulesSchema.parse({...valid,grain:"ORDER_ITEM",rowAmountsConfirmed:false});
 const confirmed=salesMetricRulesSchema.parse({...valid,grain:"ORDER_ITEM",rowAmountsConfirmed:true});
 assert.equal(salesMetricRulesToEngineSemantics(missing).rowAmountsConfirmed,false);
 assert.equal(salesMetricRulesToEngineSemantics(notConfirmed).rowAmountsConfirmed,false);
 assert.equal(salesMetricRulesToEngineSemantics(confirmed).rowAmountsConfirmed,true);
});
