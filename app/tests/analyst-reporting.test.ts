import test from "node:test";
import assert from "node:assert/strict";
import { analystCsvCell,formatAnalystValue,formatAnalystChange } from "../lib/analyst/report-format";
import { wrapAnalystReportText } from "../lib/analyst/report-fonts";

test("CSV keeps numbers numeric while neutralizing spreadsheet commands in every text column",()=>{
 for(const text of ["=1+1","+SUM(A1)","-cmd","@SUM(1)","  =x","\tdata","\rdata","\ncommand","\uFEFF=x"])assert.ok(analystCsvCell(text).startsWith("'")||analystCsvCell(text).startsWith('"\''));
 assert.equal(analystCsvCell(-75),"-75");assert.equal(analystCsvCell(.2),"0.2");assert.equal(analystCsvCell("Café 売上"),"Café 売上");assert.equal(analystCsvCell('a,"b"\nc'),'"a,""b""\nc"');
});
test("reports format percentage metrics separately from relative percentage changes",()=>{
 assert.equal(formatAnalystValue(.2,"PERCENT"),"20%");assert.equal(formatAnalystValue(1000),"1,000");assert.equal(formatAnalystValue(null),"Unavailable");assert.equal(formatAnalystChange(50),"+50.0%");assert.equal(formatAnalystChange(null),"Not comparable");assert.equal(formatAnalystChange(Infinity),"Not comparable");assert.equal(formatAnalystValue(1e308,"PERCENT"),"Unavailable");
});
test("PDF wrapping bounds unbroken names and preserves Unicode graphemes",()=>{
 const text="売上".repeat(200)+" Café Gĩkũyũ",width=(text:string)=>[...new Intl.Segmenter(undefined,{granularity:"grapheme"}).segment(text)].length;
 const lines=wrapAnalystReportText(text,width,40);assert.ok(lines.length>5);assert.ok(lines.every(line=>width(line)<=40));assert.equal(lines.join("").replace(/ /g,""),text.replace(/ /g,""));
 const combining="a\u0301".repeat(100);assert.ok(wrapAnalystReportText(combining,width,10).every(line=>!line.startsWith("\u0301")));
});
