import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const form=readFileSync("components/order/OrderForm.tsx","utf8");
const api=readFileSync("app/api/orders/route.ts","utf8");
const password=readFileSync("components/auth/PasswordField.tsx","utf8");
const css=readFileSync("app/globals.css","utf8");

test("order validation reports the first invalid section or field locally",()=>{
 assert.match(form,/showFieldError\("service-selection","Select at least one service for this project\."\)/);
 assert.match(form,/showFieldError\("requestedDeadline","Choose your requested completion date\."\)/);
 assert.match(form,/showFieldError\("projectInfo","Describe what you want to understand or accomplish using at least 10 characters\."\)/);
 assert.match(form,/showFieldError\(qe\.id,qe\.message\)/);
 assert.match(form,/showFieldError\("file-upload",fe\)/);
 assert.match(form,/showFieldError\("phone","Enter a phone number using at least 7 characters\."\)/);
});

test("order validation moves focus to the exact invalid control",()=>{
 assert.match(form,/document\.getElementById\(id\)\?\.focus/);
 assert.match(form,/aria-invalid=\{Boolean\(fieldErrors\.projectInfo\)\}/);
 assert.match(form,/aria-describedby=\{fieldErrors\.projectInfo\?"projectInfo-error":undefined\}/);
 assert.match(form,/role="alert"/);
});

test("service questionnaire errors are tied to the exact generated question id",()=>{
 assert.match(form,/const id=service\.slug\+"-"\+q\.id/);
 assert.match(form,/Please answer this required question for /);
 assert.match(form,/aria-describedby=\{fieldError\?id\+"-error":undefined\}/);
});

test("account creation errors stay beside their account fields",()=>{
 assert.match(form,/showFieldError\("email",x\?\.error/);
 assert.match(form,/showFieldError\("order-password"/);
 assert.match(form,/showFieldError\("order-confirm-password"/);
 assert.match(password,/className="field-error" role="alert"/);
});

test("server validation identifies standard order fields without weakening schema validation",()=>{
 assert.match(api,/error instanceof ZodError/);
 assert.match(api,/projectInfo: "Describe what you want to understand or accomplish using at least 10 characters\."/);
 assert.match(api,/messages\[field\]/);
 assert.match(api,/field: "order-password"/);
 assert.match(api,/field: "order-confirm-password"/);
 assert.match(api,/code: "EMAIL_MISMATCH", field: "email"/);
});

test("inline validation has visible error and invalid-control treatment",()=>{
 assert.match(css,/\.field-error\{/);
 assert.match(css,/\[aria-invalid="true"\]/);
});

test("order checkout shows individual fixed-price services without scope or service links",()=>{
 assert.match(form,/choices\.map\(\(\{service,option\}\)/);
 assert.match(form,/option\?\.name\?\?service\.name/);
 assert.match(form,/option\?\.price\?\?service\.price/);
 assert.doesNotMatch(form,/servicePriceLabel|s\.description|standardScope\.map|outsideScope\.map|href="\/contact"/);
 assert.doesNotMatch(form,/<Link href="\/services">View services<\/Link>/);
});

test("order upload controls are separate keyboard-operable buttons",()=>{
 assert.doesNotMatch(form,/className=\{"dropzone".*role="button"/);
 assert.doesNotMatch(form,/onKeyDown=.*fileInputRef/);
 assert.match(form,/file-picker-button" onClick=\{\(\)=>fileInputRef\.current\?\.click\(\)\}/);
 assert.match(form,/className="file-remove".*onClick=\{\(\)=>chooseFiles/);
});

test("order upload failure continues to the already-created order",()=>{
 assert.match(form,/setCreatedOrder\(x\.order\)/);
 assert.match(form,/if\(createdOrder\)\{window\.location\.href/);
 assert.match(form,/Your order was created, but the file upload did not finish/);
 assert.match(form,/Continue to your project/);
});

test("checkout progress labels map to the four order form sections",()=>{
 assert.match(form,/<span>01<\/span><div><h2>Select services<\/h2>/);
 assert.match(form,/<span>02<\/span><div><h2>Project details<\/h2>/);
 assert.match(form,/<span>03<\/span><div><h2>Upload your data<\/h2>/);
 assert.match(form,/<span>04<\/span><div><h2>Your information<\/h2>/);
});
