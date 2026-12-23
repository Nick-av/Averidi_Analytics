import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const list=readFileSync("app/account/orders/page.tsx","utf8");
const page=readFileSync("app/orders/[orderId]/page.tsx","utf8");
const workspace=readFileSync("components/order/OrderWorkspace.tsx","utf8");
const shell=readFileSync("components/account/AccountPortalShell.tsx","utf8");
const css=readFileSync("app/globals.css","utf8");

test("customer order list always opens the order workspace",()=>{
 assert.match(list,/href=\{"\/orders\/"\+o\.id\}/);
 assert.doesNotMatch(list,/href=\{o\.paymentStatus[^\n]+\/checkout\//);
});

test("owned order workspace keeps the customer portal navigation",()=>{
 assert.match(page,/AccountPortalShell/);
 assert.match(page,/accountOrder&&sessionUser/);
 assert.match(page,/unread=await db\.message\.count/);
 assert.match(page,/senderRole:"ADMIN",customerReadAt:null/);
 assert.match(page,/MarkOrderMessagesRead orderId=\{order\.id\}/);
 assert.match(shell,/href === "\/account\/orders" && pathname\.startsWith\("\/orders\/"\)/);
});

test("secure token order links retain their standalone workspace path",()=>{
 assert.match(page,/if\(accountOrder&&sessionUser\)/);
 const standalone=page.slice(page.indexOf('return <main className="shell"><header className="top">'));
 assert.doesNotMatch(standalone,/MarkOrderMessagesRead/);
 assert.match(page,/return <main className="shell">/);
 assert.match(page,/accessToken/);
});

test("workspace shows stored service questionnaire answers and meaningful service title",()=>{
 assert.match(workspace,/questionnaireResponses:string/);
 assert.match(workspace,/canonicalQuestionnaireForService\(item\.serviceSlugSnapshot\)/);
 assert.match(workspace,/Service details you submitted/);
 assert.match(workspace,/labels=new Map\(questions\.map\(q=>\[q\.id,q\.label\]\)\)/);
 assert.match(workspace,/Object\.entries\(answers\)/);
 assert.match(workspace,/labels\.get\(key\)\?\?answerLabel\(key\)/);
 assert.match(workspace,/serviceTitle=o\.items\.length\?o\.items\.map/);
 assert.doesNotMatch(workspace,/items\.length\+"-service project"/);
});

test("workspace distinguishes requested timing from project schedule",()=>{
 assert.match(workspace,/Requested timing/);
 assert.match(workspace,/Project schedule/);
 assert.match(workspace,/To be confirmed after order review/);
 assert.match(workspace,/Work commenced/);
});

test("pending payment opens the existing checkout instead of posting payment directly",()=>{
 assert.match(workspace,/href=\{"\/checkout\/"\+o\.id\}/);
 assert.match(workspace,/Complete payment ↗/);
 assert.doesNotMatch(workspace,/<form action="\/api\/payments" method="post">/);
});

test("order chat remains a right-side workspace column without covering portal navigation",()=>{
 assert.match(workspace,/workspace-side/);
 assert.match(workspace,/workspace-chat/);
 assert.match(css,/\.order-workspace-page \.workspace\{max-width:none/);
 assert.match(css,/grid-template-columns:minmax\(0,1fr\) minmax\(260px,310px\)/);
 assert.match(css,/\.order-workspace-page \.workspace-chat\{position:sticky/);
 assert.match(css,/@media\(max-width:900px\)\{\.order-workspace-page \.workspace\{grid-template-columns:1fr\}/);
});


test("data-required workspace distinguishes missing data from received files",()=>{
  assert.match(workspace,/o\.workStatus==="DATA_REQUIRED"&&!o\.files\.length/);
  assert.match(workspace,/Data not uploaded yet\./);
  assert.match(workspace,/o\.workStatus==="DATA_REQUIRED"&&o\.files\.length>0/);
  assert.match(workspace,/Project data received\./);
  assert.match(workspace,/files are attached to this order/);
});

test("customer file upload does not incorrectly commence analytical review",()=>{
  assert.doesNotMatch(workspace,/workStatus:\s*"DATA_REVIEW"/);
});
