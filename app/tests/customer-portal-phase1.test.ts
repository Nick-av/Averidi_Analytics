import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const page = fs.readFileSync("app/account/profile/page.tsx", "utf8");
const form = fs.readFileSync("components/account/ProfileForm.tsx", "utf8");
const route = fs.readFileSync("app/api/account/profile/route.ts", "utf8");
const deletion = fs.readFileSync("app/api/account/delete/route.ts", "utf8");

test("profile server-renders authenticated account data before editing", () => {
  assert.match(page, /getSessionContext\(\)/);
  assert.match(page, /initialProfile=/);
  assert.doesNotMatch(page, /fetch\("\/api\/account\/profile"/);
  assert.doesNotMatch(form, /useEffect/);
  assert.match(route, /export async function GET\(\)/);
  assert.match(route, /"Cache-Control": "private, no-store"/);
});

test("profile email is account identity and is not submitted as an editable field", () => {
  assert.match(form, /Account email/);
  assert.match(form, /readOnly/);
  assert.match(form, /const updates=\{name:profile\.name,companyName:profile\.companyName,industry:profile\.industry,country:profile\.country,phone:profile\.phone\}/);
});

test("profile PATCH updates only explicitly supplied editable fields", () => {
  assert.match(route, /hasOwnProperty\.call\(body, field\)/);
  assert.match(route, /Name is required/);
  assert.doesNotMatch(route, /companyName:String\(b\.companyName\?\?""\)/);
});

test("account deletion preserves established anonymization behavior and adds deliberate confirmation", () => {
  assert.match(form, /Confirm account data deletion/);
  assert.match(form, /Confirm deletion/);
  assert.match(form, /Cancel/);
  assert.match(deletion, /name:"Deleted User"/);
  assert.match(deletion, /db\.session\.deleteMany/);
});
