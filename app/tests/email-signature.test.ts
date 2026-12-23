import assert from "node:assert/strict";
import test from "node:test";
import {
  appendAutomatedEmailSignature,
  AUTOMATED_EMAIL_SIGNATURE,
  formatAutomatedEmail,
  prependCustomerGreeting,
} from "../lib/email-signature";

test("automated emails receive the shared Averidi signature", () => {
  assert.equal(
    appendAutomatedEmailSignature("Your payment has been received."),
    `Your payment has been received.\n\n${AUTOMATED_EMAIL_SIGNATURE}`,
  );
});

test("legacy Averidi signoffs are replaced instead of duplicated", () => {
  assert.equal(
    appendAutomatedEmailSignature("Hello customer.\n\nAveridi\nBusiness Data & Analytics"),
    `Hello customer.\n\n${AUTOMATED_EMAIL_SIGNATURE}`,
  );
  assert.equal(
    appendAutomatedEmailSignature("Attached is your NDA.\n\nAveridi"),
    `Attached is your NDA.\n\n${AUTOMATED_EMAIL_SIGNATURE}`,
  );
});

test("empty automated email bodies still receive the shared signature", () => {
  assert.equal(appendAutomatedEmailSignature(""), AUTOMATED_EMAIL_SIGNATURE);
});

test("customer emails greet the recipient by their stored name", () => {
  assert.equal(
    formatAutomatedEmail("Your payment has been received.", "  Jane   Smith  "),
    `Hi Jane Smith,\n\nYour payment has been received.\n\n${AUTOMATED_EMAIL_SIGNATURE}`,
  );
});

test("an existing greeting is replaced instead of duplicated", () => {
  assert.equal(
    prependCustomerGreeting("Hello customer,\n\nYour report is ready.", "Jane Smith"),
    "Hi Jane Smith,\n\nYour report is ready.",
  );
  assert.equal(
    prependCustomerGreeting("Dear Jane Smith,\nYour receipt is attached.", "Jane Smith"),
    "Hi Jane Smith,\n\nYour receipt is attached.",
  );
});

test("emails without a customer name keep their original body", () => {
  assert.equal(prependCustomerGreeting("Internal admin notification.", null), "Internal admin notification.");
});
