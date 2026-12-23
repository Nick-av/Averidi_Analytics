import test from "node:test";
import assert from "node:assert/strict";
import { isOperationalPostIngress } from "../src/server/operational-ingress";

test("signed Dashboard affiliate delivery remains available when customer release is OFF", () => {
 assert.equal(isOperationalPostIngress("/api/billing/affiliate-delivery","POST"),true);
 assert.equal(isOperationalPostIngress("/api/billing/affiliate-delivery","GET"),false);
 assert.equal(isOperationalPostIngress("/api/billing/affiliate-delivery/other","POST"),false);
 assert.equal(isOperationalPostIngress("/api/billing/stripe/webhook","POST"),true);
 assert.equal(isOperationalPostIngress("/api/billing/paypal/webhook","POST"),true);
});
