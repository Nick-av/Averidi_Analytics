import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const css=fs.readFileSync("app/globals.css","utf8");
const profile=fs.readFileSync("components/account/ProfileForm.tsx","utf8");
const settings=fs.readFileSync("app/account/settings/page.tsx","utf8");
const subscriptions=fs.readFileSync("app/account/subscriptions/page.tsx","utf8");
const shell=fs.readFileSync("components/account/AccountPortalShell.tsx","utf8");
const files=fs.readFileSync("app/account/files/page.tsx","utf8");
const deliverables=fs.readFileSync("app/account/deliverables/page.tsx","utf8");
const messages=fs.readFileSync("app/account/messages/page.tsx","utf8");

test("profile uses shared portal form patterns without weakening account safeguards",()=>{
 assert.match(profile,/portal-form-page/);
 assert.match(profile,/portal-form-card/);
 assert.match(profile,/className="portal-form"/);
 assert.match(profile,/Account email/);
 assert.match(profile,/readOnly aria-readonly="true"/);
 assert.match(profile,/portal-danger-zone/);
 assert.match(profile,/Confirm account data deletion/);
});

test("account settings is semantic portal navigation rather than admin styling",()=>{
 assert.match(settings,/<nav className="portal-settings-grid" aria-label="Account settings">/);
 assert.doesNotMatch(settings,/admin-grid/);
 assert.match(settings,/Profile & company/);
 assert.match(settings,/Invoices & payments/);
 assert.match(settings,/Subscriptions/);
 assert.match(settings,/Support/);
});

test("subscription operation feedback is announced without changing lifecycle behavior",()=>{
 assert.match(subscriptions,/role="status" aria-live="polite"/);
 assert.match(subscriptions,/Cancel at end of paid period/);
 assert.match(subscriptions,/WAITING_FOR_CUSTOMER/);
 assert.match(subscriptions,/SERVICE_ISSUE/);
});

test("customer portal navigation retains active state and semantic labels",()=>{
 assert.match(shell,/aria-label="Account navigation"/);
 assert.match(shell,/aria-label="Customer account"/);
 assert.match(shell,/aria-current=\{active \? "page" : undefined\}/);
 assert.match(css,/@media\(max-width:900px\)[\s\S]*?\.portal-nav\{display:flex;flex-direction:row;overflow-x:auto/);
});

test("empty states guide customers to a real next step",()=>{
 assert.match(files,/View your orders/);
 assert.match(deliverables,/View project status/);
 assert.match(messages,/View your orders/);
 assert.match(css,/\.portal-empty a:focus-visible/);
});

test("shared portal forms and settings remain responsive and keyboard visible",()=>{
 assert.match(css,/\.portal-form-page\{/);
 assert.match(css,/\.portal-settings-grid\{/);
 assert.match(css,/\.portal-settings-grid a:focus-visible/);
 assert.match(css,/@media\(max-width:650px\)[\s\S]*?\.portal-settings-grid\{grid-template-columns:1fr\}/);
 assert.match(css,/\.portal-main button:disabled\{cursor:not-allowed;opacity:\.62\}/);
});
