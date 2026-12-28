import ExcelJS from "exceljs-hardened";
import { test } from "node:test";
import assert from "node:assert/strict";
import { prepareDashboardRows, prepareDashboardFile, DashboardIngestValidationError,validateRowIdentity } from "../src/engines/ingestion/ingest";
import { createPreparedDatasetManifest, isPreparedDatasetManifest,isDuplicateDecisionDocument } from "../src/engines/ingestion/prepared-manifest";
import {analysisConfirmationSchema} from "../src/engines/analysis/query-contracts";
import {analyzeDashboardData} from "../src/engines/analysis/pipeline";

test("ingestion normalizes independent source rows", () => {
  const result = prepareDashboardRows([{Order:"A1",Revenue:125},{Order:"A2",Revenue:75}]);
  assert.equal(result.rows.length,2);
  assert.ok(result.contentHash.length>0);
  assert.equal(result.columns.length,2);
});

test("outer whitespace is trimmed automatically and the original value is retained in provenance",()=>{
 const result=prepareDashboardRows([{record_id:" R1 ",description:"  Blue  Widget  ",amount:" 1,250 "}]);
 assert.equal(result.rows[0].record_id,"R1");
 assert.equal(result.rows[0].description,"Blue  Widget");
 assert.equal(result.rawRows[0].description,"  Blue  Widget  ");
 assert.ok(result.correctionLog?.some(change=>change.kind==='TEXT_TRIMMED'&&change.field==='description'));
});
test("safe exact duplicate rows with dedicated transaction identity are removed while raw rows remain preserved",()=>{
 const result=prepareDashboardRows([{record_id:"R1",amount:12},{record_id:"R1",amount:12},{record_id:"R2",amount:12}]);
 assert.equal(result.rows.length,2);
 assert.equal(result.rawRows.length,3);
 assert.deepEqual(result.duplicateResolution,{detected:1,removed:1,retained:0,unresolved:0,identityField:"record_id",sourceRowCount:3});
 assert.deepEqual(result.duplicateDecisions,[{sourceRowIndex:1,decision:"REMOVED",reason:"Exact row repeated with the same dedicated row identity.",identityField:"record_id"}]);
});
test("identical rows without a dedicated row identity are retained and flagged",()=>{
 const result=prepareDashboardRows([{order_id:"O1",sku:"A",quantity:1},{order_id:"O1",sku:"A",quantity:1}]);
 assert.equal(result.rows.length,2);
 assert.equal(result.duplicateResolution?.removed,0);
 assert.equal(result.duplicateResolution?.unresolved,1);
});
test("repeated transaction identifiers are not treated as unique row identity",()=>{
 const result=prepareDashboardRows([{transaction_id:"T1",sku:"A",quantity:1},{transaction_id:"T1",sku:"A",quantity:1}]);
 assert.equal(result.rows.length,2);
 assert.equal(result.duplicateResolution?.removed,0);
 assert.equal(result.duplicateResolution?.unresolved,1);
});
test("same row identity with different values is retained as unresolved",()=>{
 const result=prepareDashboardRows([{record_id:"R1",amount:12},{record_id:"R1",amount:15}]);
 assert.equal(result.rows.length,2);
 assert.equal(result.duplicateResolution?.unresolved,1);
});

test("empty columns and invalid typed values are classified without fabricating values",()=>{
 const result=prepareDashboardRows([{record_id:"R1",amount:"12",unused:""},{record_id:"R2",amount:"24",unused:""},{record_id:"R3",amount:"36",unused:""},{record_id:"R4",amount:"48",unused:""},{record_id:"R5",amount:"60",unused:""},{record_id:"R6",amount:"72",unused:""},{record_id:"R7",amount:"84",unused:""},{record_id:"R8",amount:"96",unused:""},{record_id:"R9",amount:"108",unused:""},{record_id:"R10",amount:"not-a-number",unused:""}]);
 assert.deepEqual(result.profile.emptyColumns,["unused"]);
 assert.equal(result.rows[9].amount,null);
 const issue=(result.profile.qualityIssues as Array<{field:string;kind:string;count:number}>).find(item=>item.field==="amount");
 assert.equal(issue?.kind,"INVALID_TYPED_VALUES");
 assert.equal(issue?.count,1);
 assert.equal(result.rawRows[9].amount,"not-a-number");
});

test("prepared manifest accepts source-preserving duplicate resolution metadata",()=>{
 const ref={key:"artifact",checksum:"a".repeat(64),bytes:10};
 const manifest=createPreparedDatasetManifest({workspaceId:"w",datasetId:"d",versionId:"v",source:{format:"CSV",checksum:"b".repeat(64),sizeBytes:"100",worksheetName:null},rowCount:2,columns:[{name:"record_id",dataType:"TEXT"},{name:"amount",dataType:"NUMBER"}],contentHash:"c".repeat(64),qualityProfile:{rowCount:2,columnCount:2,duplicateResolution:{detected:1,removed:1,retained:0,unresolved:0,identityField:"record_id",sourceRowCount:3},provenance:{rawContentHash:"d".repeat(64),sourceRowCount:3,preparedSourceRowIndexes:[0,2]}},duplicateCount:1,artifacts:{raw:ref,processed:ref,duplicates:ref}});
 assert.equal(isPreparedDatasetManifest(manifest),true);
 const invalid=JSON.parse(JSON.stringify(manifest));
 invalid.quality.profile.provenance.preparedSourceRowIndexes=[0,0];
 assert.equal(isPreparedDatasetManifest(invalid),false);
});

test("ingestion rejects an empty dataset", () => {
  assert.throws(() => prepareDashboardRows([]), DashboardIngestValidationError);
});

test("CSV pipeline preserves all rows and headers", async () => {
  const result = await prepareDashboardFile({bytes:Buffer.from("Order,Revenue\nA1,125\nA2,75\n"),fileName:"orders.csv"});
  assert.equal(result.rows.length,2);
  assert.deepEqual(result.columns.map(x=>x.name),["Order","Revenue"]);
});

test("JSON ingestion preserves field values and rejects malformed payloads",async()=>{
 const valid=await prepareDashboardFile({bytes:Buffer.from(JSON.stringify([{id:"one",amount:12},{id:"two",amount:24}])),fileName:"data.json"});
 assert.equal(valid.rows.length,2);
 await assert.rejects(()=>prepareDashboardFile({bytes:Buffer.from("{invalid"),fileName:"data.json"}),DashboardIngestValidationError);
});
test("XLSX ingestion selects a worksheet explicitly when multiple contain data",async()=>{
 const workbook=new ExcelJS.Workbook();
 const first=workbook.addWorksheet("Sales");
 first.addRow(["Order","Revenue"]);first.addRow(["A1",125]);
 const second=workbook.addWorksheet("Costs");
 second.addRow(["Order","Cost"]);second.addRow(["A1",40]);
 const bytes=Buffer.from(await workbook.xlsx.writeBuffer());
 await assert.rejects(()=>prepareDashboardFile({bytes,fileName:"tables.xlsx"}),DashboardIngestValidationError);
 const selected=await prepareDashboardFile({bytes,fileName:"tables.xlsx",worksheetName:"Costs"});
 assert.equal(selected.rows.length,1);
 assert.deepEqual(selected.columns.map(c=>c.name),["Order","Cost"]);
});


test("row identity aliases recognize only explicit record-level keys",()=>{
 for(const field of ["record_key","row_key","line_item_key","entry_key","record_identifier","rowIdentifier","line item id","entry-id","row_record_id"]){
  const result=prepareDashboardRows([{[field]:"001",amount:10},{[field]:"001",amount:10}]);
  assert.equal(result.duplicateResolution?.identityField,field,field);
  assert.equal(result.rows[0][field],"001",field+" must retain leading zeroes");
  assert.equal(result.rows.length,1,field);
  assert.equal(result.duplicateResolution?.removed,1,field);
  assert.equal(result.duplicateResolution?.unresolved,0,field);
 }
});

test("multiple possible row identity fields remain ambiguous and are never used to remove rows",()=>{
 const result=prepareDashboardRows([{record_key:"R1",row_id:"1",amount:10},{record_key:"R1",row_id:"1",amount:10}]);
 assert.equal(result.rows.length,2);
 assert.equal(result.duplicateResolution?.identityField,null);
 assert.equal(result.duplicateResolution?.removed,0);
 assert.equal(result.duplicateResolution?.unresolved,1);
});

test("different line items sharing an order identifier are retained",()=>{
 const result=prepareDashboardRows([{order_id:"O1",sku:"A",quantity:1},{order_id:"O1",sku:"B",quantity:2}]);
 assert.equal(result.rows.length,2);
 assert.equal(result.duplicateResolution?.unresolved,0);
});

test("explicit APPEND/SYNCHRONIZE identity validation rejects missing or repeated keys without deleting rows",()=>{
 const valid=[{external_key:"001",amount:10},{external_key:"002",amount:20}];
 validateRowIdentity(valid,"external_key");
 assert.equal(valid.length,2);
 assert.throws(()=>validateRowIdentity([{external_key:"001"},{external_key:"001"}],"external_key"),DashboardIngestValidationError);
 assert.throws(()=>validateRowIdentity([{external_key:"001"},{}],"external_key"),DashboardIngestValidationError);
 assert.throws(()=>validateRowIdentity([{external_key:"001"},{external_key:" "}],"external_key"),DashboardIngestValidationError);
});

test("duplicate decision artifacts must reconcile with counts and source-row lineage",()=>{
 const resolution={detected:2,removed:1,retained:1,unresolved:1,identityField:"record_key",sourceRowCount:4};
 const document={contract:"averidi.studio.duplicate-decisions",contractVersion:1,sourceVersionId:"v1",decisions:[
  {sourceRowIndex:1,decision:"REMOVED",reason:"Exact repeated row with the same row identity.",identityField:"record_key"},
  {sourceRowIndex:3,decision:"RETAINED_UNRESOLVED",reason:"Conflicting values for the same row identity.",identityField:"record_key"}
 ]};
 assert.equal(isDuplicateDecisionDocument(document,"v1",4,resolution),true);
 assert.equal(isDuplicateDecisionDocument({...document,decisions:[...document.decisions,{...document.decisions[0],sourceRowIndex:2}]},"v1",4,resolution),false);
 assert.equal(isDuplicateDecisionDocument({...document,decisions:[{...document.decisions[0],sourceRowIndex:9},document.decisions[1]]},"v1",4),false);
 assert.equal(isDuplicateDecisionDocument({...document,sourceVersionId:"v2"},"v1",4),false);
 const legacyResolution={detected:3,removed:0,retained:3,unresolved:2,identityField:"record_key",sourceRowCount:4};
 const legacyDocument={...document,decisions:[
  {sourceRowIndex:1,decision:"RETAINED_UNRESOLVED",reason:"Conflicting identity values.",identityField:"record_key"},
  {sourceRowIndex:2,decision:"RETAINED_UNRESOLVED",reason:"Identity remains conflicted.",identityField:"record_key"}
 ]};
 assert.equal(isDuplicateDecisionDocument(legacyDocument,"v1",4,legacyResolution),true);
 assert.equal(isDuplicateDecisionDocument({...legacyDocument,contractVersion:2},"v1",4,legacyResolution),false);

});


test("a conflicting row identity permanently prevents automatic removal for that identity",()=>{
 const result=prepareDashboardRows([
  {record_key:"R1",amount:10},
  {record_key:"R1",amount:15},
  {record_key:"R1",amount:10}
 ]);
 assert.equal(result.rows.length,3);
 assert.deepEqual(result.duplicateResolution,{detected:2,removed:0,retained:2,unresolved:2,identityField:"record_key",sourceRowCount:3});
 assert.deepEqual(result.duplicateDecisions?.map(item=>item.decision),["RETAINED_UNRESOLVED","RETAINED_UNRESOLVED"]);
});


test("unresolved duplicates continue to fail the governed analysis quality gate",()=>{
 const prepared=prepareDashboardRows([{order_id:"O1",amount:10},{order_id:"O1",amount:10}]);
 const confirmation=analysisConfirmationSchema.parse({confirmedMappings:[
  {sourceField:"order_id",canonicalConcept:"ORDER"},{sourceField:"amount",canonicalConcept:"REVENUE"}
 ],metricRules:{versionId:"duplicate-gate-v1",grain:"RECORD",currency:"USD",currencyMode:"SINGLE",revenueBasis:"NET",costBasis:"COGS",refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,cancellationTreatment:"ALREADY_EXCLUDED",returnTreatment:"ALREADY_NETTED",rowAmountsConfirmed:true}});
 const analysis=analyzeDashboardData(prepared,"duplicate-gate-v1",confirmation,{filters:[],compare:false},prepared.rows,"FINANCE");
 assert.equal(analysis.quality.status,"FAIL");
 assert.ok(analysis.quality.issues.some(issue=>issue.code==="DUPLICATE_ROWS_UNRESOLVED"));
});
