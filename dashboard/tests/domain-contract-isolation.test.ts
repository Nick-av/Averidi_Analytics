import {test} from "node:test";
import assert from "node:assert/strict";
import {metricRulesSchema,metricRulesToEngineSemantics} from "../src/features/datasets/metric-rules";
import {financeMetricRulesSchema} from "../src/engines/finance/contracts";
import {marketingMetricRulesSchema} from "../src/engines/marketing/contracts";
import {operationsMetricRulesSchema} from "../src/engines/operation/contracts";

const transportRules={
 versionId:"version-1",grain:"RECORD",currency:null,currencyMode:"UNSPECIFIED",
 timezone:"UTC",revenueBasis:"GROSS",costBasis:"COGS",refundsIncluded:false,
 discountsIncluded:false,taxIncluded:false,shippingIncluded:false,
 cancellationTreatment:"ALREADY_EXCLUDED",returnTreatment:"ALREADY_NETTED",
 marketingAttribution:"SOURCE_REPORTED",marketingSpendDeduplicated:true,
 operationsPeriodConfirmed:true,operationsHoursBasisConfirmed:true,
};

test("shared metric transport accepts domain fields without owning their validation",()=>{
 const parsed=metricRulesSchema.safeParse({versionId:"version-1",grain:"RECORD",currency:null,currencyMode:"UNSPECIFIED",revenueBasis:"NOT_A_FINANCE_BASIS",marketingAttribution:"INVALID_MARKETING_POLICY",operationsPeriodConfirmed:"not-a-boolean"});
 assert.equal(parsed.success,true);
});

test("Finance contract validates Finance rules independently",()=>{
 assert.equal(financeMetricRulesSchema.safeParse(transportRules).success,true);
 assert.equal(financeMetricRulesSchema.safeParse({...transportRules,revenueBasis:"INVALID"}).success,false);
 assert.equal(financeMetricRulesSchema.safeParse({...transportRules,revenueBasis:undefined}).success,false);
});

test("Marketing contract validates Marketing rules independently and preserves other metadata",()=>{
 const parsed=marketingMetricRulesSchema.safeParse(transportRules);
 assert.equal(parsed.success,true);
 if(parsed.success)assert.equal(parsed.data.revenueBasis,"GROSS");
 assert.equal(marketingMetricRulesSchema.safeParse({...transportRules,marketingAttribution:"INFERRED"}).success,false);
});

test("Operations contract validates Operations rules independently and preserves other metadata",()=>{
 const parsed=operationsMetricRulesSchema.safeParse(transportRules);
 assert.equal(parsed.success,true);
 if(parsed.success)assert.equal(parsed.data.currencyMode,"UNSPECIFIED");
 assert.equal(operationsMetricRulesSchema.safeParse({...transportRules,operationsPeriodConfirmed:"yes"}).success,false);
});

test("shared adapter preserves legacy Sales/core semantics without validating domain rules",()=>{
 const parsed=metricRulesSchema.parse(transportRules);
 const semantics=metricRulesToEngineSemantics(parsed) as Record<string,unknown>;
 assert.equal(semantics.revenueBasis,"GROSS");
 assert.equal(semantics.costBasis,"COGS");
 assert.equal(semantics.marketingAttribution,undefined);
 assert.equal(semantics.operationsPeriodConfirmed,undefined);
});
