import ExcelJS from "exceljs-hardened";
import { test } from "node:test";
import assert from "node:assert/strict";
import { prepareDashboardRows, prepareDashboardFile, DashboardIngestValidationError } from "../src/engines/ingestion/ingest";
import { createPreparedDatasetManifest, isPreparedDatasetManifest } from "../src/engines/ingestion/prepared-manifest";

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
