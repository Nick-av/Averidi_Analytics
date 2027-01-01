import {test} from "node:test";
import assert from "node:assert/strict";
import {metricRulesSchema} from "../src/features/datasets/metric-rules";
import {analysisConfirmationSchema} from "../src/engines/analysis/query-contracts";
import {salesAnalysisConfirmationSchema} from "../src/engines/sales/contracts";
import {salesMetricRulesToEngineSemantics,salesMetricRulesSchema} from "../src/engines/sales/metric-rules";
import {financeMetricRulesSchema,financeAnalysisConfirmationSchema} from "../src/engines/finance/contracts";
import {prepareFinanceAnalysisConfirmation} from "../src/features/finance/preparation";
import {marketingMetricRulesSchema} from "../src/engines/marketing/contracts";
import {prepareMarketingAnalysisConfirmation,prepareMarketingInterpretation} from "../src/features/marketing/preparation";
import {operationsMetricRulesSchema} from "../src/engines/operation/contracts";
import {prepareOperationsAnalysisConfirmation} from "../src/features/operation/preparation";
import {invalidateFinanceMetricRules} from "../src/engines/finance/configuration";
import {invalidateMarketingMetricRules} from "../src/engines/marketing/configuration";
import {invalidateOperationsMetricRules,readOperationsConfiguration} from "../src/engines/operation/configuration";
import {calculateFinanceFromContract} from "../src/engines/finance/metrics";
import {calculateMarketingFromContract} from "../src/engines/marketing/metrics";
import {calculateOperationsFromContract} from "../src/engines/operation/metrics";
import {dashboardDomainMetricGovernanceVersion} from "../src/engines/metrics/metric-governance";
import {MARKETING_METRIC_DEFINITIONS} from "../src/engines/marketing/metric-definitions";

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
 assert.equal(financeMetricRulesSchema.safeParse({...transportRules,timezone:"Not/A_Timezone"}).success,false);
 assert.equal(financeMetricRulesSchema.safeParse({...transportRules,versionId:""}).success,false);
});

test("Marketing contract validates Marketing rules independently and retains only neutral metadata",()=>{
 const parsed=marketingMetricRulesSchema.safeParse(transportRules);
 assert.equal(parsed.success,true);
 if(parsed.success){assert.equal("marketingAttribution" in parsed.data,false);assert.equal("revenueBasis" in parsed.data,false);assert.equal("operationsPeriodConfirmed" in parsed.data,false);}
 assert.equal(marketingMetricRulesSchema.safeParse({...transportRules,timezone:"Not/A_Timezone"}).success,false);
});

test("Operations contract validates Operations rules independently and retains only neutral metadata",()=>{
 const parsed=operationsMetricRulesSchema.safeParse(transportRules);
 assert.equal(parsed.success,true);
 if(parsed.success)assert.equal(parsed.data.currencyMode,"UNSPECIFIED");
 assert.equal(operationsMetricRulesSchema.safeParse({...transportRules,grain:"INFERRED"}).success,false);
});

test("Sales owns its rule validation and preserves legacy commercial semantics",()=>{
 const parsed=salesMetricRulesSchema.parse(transportRules);
 const semantics=salesMetricRulesToEngineSemantics(parsed) as Record<string,unknown>;
 assert.equal(semantics.revenueBasis,"GROSS");
 assert.equal(semantics.costBasis,"COGS");
 assert.equal(semantics.marketingAttribution,undefined);
 assert.equal(semantics.operationsPeriodConfirmed,undefined);
 assert.equal(salesMetricRulesSchema.safeParse({...transportRules,salesTopN:1000}).success,false);
});

test("domain configuration invalidation does not clear another domain's rules",()=>{
 const mixed={revenueBasis:"NET",marketingAttribution:"SOURCE_REPORTED",marketingSpendDeduplicated:true,
  operationsPeriodConfirmed:true,operationsHoursBasisConfirmed:true,operationsCycleTimeBasisConfirmed:true,
  operationsErrorsAreDefectiveUnits:true};
 const finance=invalidateFinanceMetricRules(mixed,new Set(["REVENUE"])) as Record<string,unknown>;
 assert.equal(finance.revenueBasis,"UNKNOWN");
 assert.equal(finance.marketingAttribution,"SOURCE_REPORTED");
 assert.equal(finance.operationsHoursBasisConfirmed,true);
 const financeStatus=invalidateFinanceMetricRules(mixed,new Set(["STATUS"])) as Record<string,unknown>;
 assert.equal(financeStatus.cancellationTreatment,"UNKNOWN");
 const marketing=invalidateMarketingMetricRules(mixed,new Set(["MARKETING_SPEND"])) as Record<string,unknown>;
 assert.equal(marketing.marketingAttribution,"SOURCE_REPORTED");
 assert.equal("marketingSpendDeduplicated" in marketing,false);
 assert.equal(marketing.revenueBasis,"NET");
 assert.equal(marketing.operationsHoursBasisConfirmed,true);
 const marketingCampaign=invalidateMarketingMetricRules(mixed,new Set(["CAMPAIGN"])) as Record<string,unknown>;
 assert.equal(marketingCampaign.marketingAttribution,"UNCONFIRMED");
 const operations=invalidateOperationsMetricRules(mixed,new Set(["OPERATIONS_HOURS"])) as Record<string,unknown>;
 assert.equal("operationsHoursBasisConfirmed" in operations,false);
 assert.equal(operations.marketingAttribution,"SOURCE_REPORTED");
 assert.equal(operations.revenueBasis,"NET");
 assert.equal("operationsPeriodConfirmed" in operations,false);
 const changedVersion=invalidateOperationsMetricRules(mixed,new Set(),true) as Record<string,unknown>;
 assert.equal("operationsPeriodConfirmed" in changedVersion,false);
 assert.equal("operationsErrorsAreDefectiveUnits" in changedVersion,false);
});

test("Operations scoped null rules do not fall back to stale legacy root rules",()=>{
 const config=readOperationsConfiguration({metricRules:{versionId:"legacy",operationsPeriodConfirmed:true},operations:{versionId:"version-2",metricRules:null}});
 assert.equal(config.metricRules,null);
});

test("Finance calculation entry point rejects rules bound to another dataset version",()=>{
 assert.throws(()=>calculateFinanceFromContract({
  prepared:{} as never,versionId:"version-1",
  confirmation:{confirmedMappings:[],metricRules:{versionId:"version-2"}} as never,
  qualityStatus:"PASS",
 }),/INVALID_FINANCE_CONTRACT/);
});

test("Marketing and Operations calculation contracts enforce version and policy ownership",()=>{
 const context={versionId:"version-1"} as never;
 const prepared={columns:[],rows:[],rawRows:[],profile:{},preview:[],duplicateCount:0,contentHash:"empty"};
 const interpretation=prepareMarketingInterpretation(prepared,prepareMarketingAnalysisConfirmation({},"version-1"));
 const neutralPolicy={grain:"RECORD",timezone:"UTC",currency:null,currencyMode:"UNSPECIFIED"} as const;
 const versionedMarketingPolicy={...neutralPolicy,versionId:"version-1"};
 const versionedOperationsPolicy={...neutralPolicy,versionId:"version-1"};
 assert.throws(()=>calculateMarketingFromContract({versionId:"version-2",context,policy:versionedMarketingPolicy,interpretation}),/INVALID_MARKETING_CONTRACT/);
 assert.throws(()=>calculateOperationsFromContract({versionId:"version-2",context,policy:versionedOperationsPolicy}),/INVALID_OPERATIONS_CONTRACT/);
 assert.throws(()=>calculateMarketingFromContract({versionId:"version-1",context,policy:{...versionedMarketingPolicy,marketingAttribution:"INVALID"} as never,interpretation}),/INVALID_MARKETING_CONTRACT/);
 assert.throws(()=>calculateOperationsFromContract({versionId:"version-1",context,policy:{...versionedOperationsPolicy,operationsPeriodConfirmed:"INVALID"} as never}),/INVALID_OPERATIONS_CONTRACT/);
});

test("Marketing governance identity depends on Marketing policy, not Finance semantics",()=>{
 const definition=MARKETING_METRIC_DEFINITIONS[0];
 const baseline=dashboardDomainMetricGovernanceVersion(definition,"marketing",{marketingSpendDeduplicated:true});
 assert.equal(baseline,dashboardDomainMetricGovernanceVersion(definition,"marketing",{marketingSpendDeduplicated:true}));
 assert.notEqual(baseline,dashboardDomainMetricGovernanceVersion(definition,"marketing",{marketingSpendDeduplicated:false}));
 assert.notEqual(baseline,dashboardDomainMetricGovernanceVersion(definition,"finance",{marketingSpendDeduplicated:true}));
});


test("Finance preparation validates its own contract without Sales, Marketing or Operations confirmation",()=>{
 const confirmation=prepareFinanceAnalysisConfirmation({
  confirmedMappings:[{sourceField:"order_id",canonicalConcept:"ORDER"}],
  metricRules:{
   versionId:"version-1",timezone:"UTC",
   marketingAttribution:"NOT_A_VALID_MARKETING_POLICY",
   operationsPeriodConfirmed:"not-a-boolean"
  },
  salesEngine:{arithmetic:"NOT_A_VALID_SALES_POLICY"},
  marketing:{metricRules:{marketingAttribution:"INVALID"}},
  operations:{metricRules:{operationsHoursBasisConfirmed:"INVALID"}}
 },"version-1");
 assert.equal(confirmation.metricRules.versionId,"version-1");
 assert.equal("salesEngine" in confirmation,false);
 assert.equal("marketingAttribution" in confirmation.metricRules,false);
 assert.equal("operationsPeriodConfirmed" in confirmation.metricRules,false);
 assert.equal(financeAnalysisConfirmationSchema.safeParse(confirmation).success,true);
});

test("Finance calculation boundary rejects a valid Finance contract for another dataset version",()=>{
 assert.throws(()=>calculateFinanceFromContract({
  prepared:{} as never,versionId:"version-1",qualityStatus:"PASS",
  confirmation:{
   confirmedMappings:[{sourceField:"order_id",canonicalConcept:"ORDER"}],
   metricRules:{
    versionId:"version-2",grain:"ORDER",currency:"USD",currencyMode:"SINGLE",
    revenueBasis:"NET",costBasis:"COGS",refundsIncluded:true,discountsIncluded:true,
    taxIncluded:false,shippingIncluded:false,cancellationTreatment:"ALREADY_EXCLUDED",
    returnTreatment:"ALREADY_NETTED"
   }
  }
 }),/INVALID_FINANCE_CONTRACT/);
});


test("Marketing preparation validates its own contract and ignores unrelated domain policy",()=>{
 const confirmation=prepareMarketingAnalysisConfirmation({
  versionId:"version-1",
  marketing:{versionId:"version-1",confirmedMappings:[{sourceField:"spend",canonicalConcept:"MARKETING_SPEND"}],
   metricRules:{versionId:"version-1",grain:"RECORD",currency:"USD",currencyMode:"SINGLE",timezone:"UTC",
    marketingAttribution:"SOURCE_REPORTED",marketingSpendDeduplicated:true,
    revenueBasis:"INVALID_FINANCE_POLICY",operationsPeriodConfirmed:"INVALID_OPERATIONS_POLICY"}},
  finance:{metricRules:{revenueBasis:"INVALID"}},operations:{metricRules:{operationsPeriodConfirmed:"INVALID"}}
 },"version-1");
 assert.equal("marketingAttribution" in confirmation.metricRules,false);
 assert.equal("revenueBasis" in confirmation.metricRules,false);
 assert.equal("operationsPeriodConfirmed" in confirmation.metricRules,false);
});

test("Operations preparation validates its own contract and ignores unrelated domain policy",()=>{
 const confirmation=prepareOperationsAnalysisConfirmation({
  operations:{versionId:"version-1",confirmedMappings:[{sourceField:"completed",canonicalConcept:"OPERATIONS_COMPLETED"}],
   metricRules:{versionId:"version-1",grain:"RECORD",currency:null,currencyMode:"UNSPECIFIED",timezone:"UTC",
    operationsPeriodConfirmed:true,operationsHoursBasisConfirmed:true,
    revenueBasis:"INVALID_FINANCE_POLICY",marketingAttribution:"INVALID_MARKETING_POLICY"}}
 },"version-1");
 assert.equal("operationsPeriodConfirmed" in confirmation.metricRules,false);
 assert.equal("revenueBasis" in confirmation.metricRules,false);
 assert.equal("marketingAttribution" in confirmation.metricRules,false);
});


test("shared analysis confirmation is neutral while Sales validates its own policy",()=>{
 const neutral={
  confirmedMappings:[{sourceField:"order_id",canonicalConcept:"ORDER"}],
  metricRules:{versionId:"version-1",grain:"ORDER",currency:null,currencyMode:"UNSPECIFIED",
   salesTopN:1000,marketingAttribution:"INVALID",operationsPeriodConfirmed:"INVALID"},
  salesEngine:{arithmetic:"INVALID"}
 };
 assert.equal(analysisConfirmationSchema.safeParse(neutral).success,true);
 assert.equal(salesAnalysisConfirmationSchema.safeParse(neutral).success,false);
 const validSales=salesAnalysisConfirmationSchema.safeParse({
  confirmedMappings:neutral.confirmedMappings,
  salesEngine:{version:3,arithmetic:"DECIMAL"},
  metricRules:{versionId:"version-1",grain:"ORDER",currency:null,currencyMode:"UNSPECIFIED",
   revenueBasis:"UNKNOWN",costBasis:"UNKNOWN",refundsIncluded:null,discountsIncluded:null,
   taxIncluded:null,shippingIncluded:null,cancellationTreatment:"UNKNOWN",returnTreatment:"UNKNOWN"}
 });
 assert.equal(validSales.success,true);
});
