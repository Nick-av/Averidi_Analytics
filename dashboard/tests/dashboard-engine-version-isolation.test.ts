import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
 ANALYSIS_ENGINE_VERSION,OPERATIONS_ANALYSIS_ENGINE_VERSION,
 FINANCE_ANALYSIS_ENGINE_VERSION,MARKETING_ANALYSIS_ENGINE_VERSION,
 analysisEngineVersionForDashboard
} from '../src/engines/analysis/query-contracts';
import {SALES_ENGINE_BASE,isSalesEngineVersion} from '../src/engines/sales/contracts';
import {mergeFinanceConfiguration,readFinanceConfiguration} from '../src/engines/finance/configuration';
import {mergeMarketingConfiguration,readMarketingConfiguration} from '../src/engines/marketing/configuration';

test('Finance and Marketing identities are independent while existing Sales and Operations identities remain unchanged',()=>{
 assert.equal(analysisEngineVersionForDashboard('FINANCIAL'),FINANCE_ANALYSIS_ENGINE_VERSION);
 assert.equal(analysisEngineVersionForDashboard('MARKETING'),MARKETING_ANALYSIS_ENGINE_VERSION);
 assert.equal(analysisEngineVersionForDashboard('OPERATIONS'),OPERATIONS_ANALYSIS_ENGINE_VERSION);
 assert.equal(isSalesEngineVersion(SALES_ENGINE_BASE),true);
 assert.notEqual(SALES_ENGINE_BASE,FINANCE_ANALYSIS_ENGINE_VERSION);
 assert.notEqual(SALES_ENGINE_BASE,MARKETING_ANALYSIS_ENGINE_VERSION);
 assert.equal(analysisEngineVersionForDashboard(null,'FINANCIAL'),FINANCE_ANALYSIS_ENGINE_VERSION);
 assert.equal(analysisEngineVersionForDashboard(null,'MARKETING'),MARKETING_ANALYSIS_ENGINE_VERSION);
 assert.equal(new Set([ANALYSIS_ENGINE_VERSION,OPERATIONS_ANALYSIS_ENGINE_VERSION,FINANCE_ANALYSIS_ENGINE_VERSION,MARKETING_ANALYSIS_ENGINE_VERSION]).size,4);
});

test('Finance and Marketing configuration namespaces cannot overwrite one another',()=>{
 const finance=mergeFinanceConfiguration({marketing:{versionId:'m1',confirmedMappings:[{sourceField:'spend',canonicalConcept:'MARKETING_SPEND'}]}},{versionId:'f1',confirmedMappings:[{sourceField:'revenue',canonicalConcept:'REVENUE'}],metricRules:{versionId:'f1'}});
 const both=mergeMarketingConfiguration(finance,{versionId:'m1',confirmedMappings:[{sourceField:'spend',canonicalConcept:'MARKETING_SPEND'}],metricRules:{versionId:'m1'}});
 assert.equal(readFinanceConfiguration(both).versionId,'f1');
 assert.equal(readMarketingConfiguration(both).versionId,'m1');
 assert.equal((readFinanceConfiguration(both).confirmedMappings as Array<{sourceField:string}>)[0].sourceField,'revenue');
 assert.equal((readMarketingConfiguration(both).confirmedMappings as Array<{sourceField:string}>)[0].sourceField,'spend');
});
