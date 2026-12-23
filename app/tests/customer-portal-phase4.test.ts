import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const shell = fs.readFileSync("components/account/AccountPortalShell.tsx", "utf8");
const layout = fs.readFileSync("app/account/layout.tsx", "utf8");
const dashboard = fs.readFileSync("app/account/page.tsx", "utf8");
const supportLayout = fs.readFileSync("app/support/layout.tsx", "utf8");
const css = fs.readFileSync("app/globals.css", "utf8");

test("authenticated account pages use one shared portal shell", () => {
  assert.match(layout, /AccountPortalShell/);
  assert.match(layout, /getSessionContext/);
  assert.match(layout, /db\.message\.count/);
  assert.match(layout, /senderRole: "ADMIN", customerReadAt: null/);
  assert.doesNotMatch(dashboard, /const nav=/);
  assert.doesNotMatch(dashboard, /portal-header/);
});

test("portal keeps persistent left navigation with semantic active state", () => {
  assert.match(shell, /<div className="portal-shell">/);
  assert.match(shell, /<nav className="portal-nav" aria-label="Customer account">/);
  assert.match(shell, /aria-current=\{active \? "page" : undefined\}/);
  assert.match(shell, /className=\{active \? "active" : undefined\}/);
  assert.match(shell, /\["Dashboard", "\/account"\]/);
  assert.match(css, /\.portal-nav a\.active/);
});

test("Analyst routes remain one active portal destination", () => {
  assert.match(shell, /pathname\.startsWith\("\/account\/analyst\/"\)/);
  assert.match(shell, /\["Averidi Analyst", "\/account\/analyst"\]/);
});

test("authenticated Support joins the portal while public Support remains available", () => {
  assert.match(supportLayout, /getSessionContext/);
  assert.match(supportLayout, /if \(!user\) return children/);
  assert.match(supportLayout, /AccountPortalShell/);
  assert.match(shell, /\["Support", "\/support"\]/);
});

test("authentication routes are not wrapped as portal destinations", () => {
  assert.match(shell, /\/account\/login/);
  assert.match(shell, /\/account\/signup/);
  assert.match(shell, /if \(authRoutes\.has\(pathname\)\)/);
});
