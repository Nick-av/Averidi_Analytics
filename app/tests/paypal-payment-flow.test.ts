import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const checkout=readFileSync("app/checkout/[orderId]/page.tsx","utf8");
const client=readFileSync("components/payment/PayPalCheckout.tsx","utf8");
const create=readFileSync("app/api/payments/paypal/orders/route.ts","utf8");
const capture=readFileSync("app/api/payments/paypal/orders/[paypalOrderId]/capture/route.ts","utf8");
const cancel=readFileSync("app/api/payments/paypal/orders/[paypalOrderId]/route.ts","utf8");
const stripe=readFileSync("app/api/payments/route.ts","utf8");
const csp=readFileSync("next.config.ts","utf8");
const env=readFileSync(".env.example","utf8");
const customerRefund=readFileSync("app/api/refunds/route.ts","utf8");
const adminRefund=readFileSync("app/api/admin/refunds/route.ts","utf8");
const refundProcessing=readFileSync("lib/refund-processing.ts","utf8");
const webhook=readFileSync("app/api/webhooks/paypal/route.ts","utf8");
const paypal=readFileSync("lib/paypal.ts","utf8");

test("checkout offers PayPal without replacing the existing Stripe payment path",()=>{
 assert.match(checkout,/PayPalCheckout/);
 assert.match(checkout,/action="\/api\/payments"/);
 assert.match(checkout,/action="\/api\/payments"[\s\S]*?<button/);
 assert.match(client,/paypal-payments/);
 assert.match(client,/paypal-guest-payments/);
 assert.match(client,/createPayPalGuestOneTimePaymentSession/);
 assert.match(client,/isEligible\("card"\)/);
});

test("PayPal order creation uses server-authoritative Averidi order totals",()=>{
 assert.match(create,/getAuthorizedOrder/);
 assert.match(create,/order\.price\.toFixed\(2\)/);
 assert.match(create,/order\.currency\.toUpperCase\(\)/);
 assert.doesNotMatch(create,/amount.*body/i);
 assert.match(create,/paymentStatus:"PENDING"/);
 assert.match(create,/paymentSessionId:"PAYPAL-"/);
});

test("PayPal capture enters the same paid order records and fulfillment path",()=>{
 assert.match(capture,/paymentStatus:"PAID"/);
 assert.match(capture,/tx\.invoice\.create/);
 assert.match(capture,/tx\.paymentRecord\.create/);
 assert.match(capture,/provider:"paypal"/);
 assert.match(capture,/sendPaidOrderDocuments\(order\.id\)/);
 assert.match(capture,/PAYMENT_RECEIVED/);
 assert.match(capture,/ORDER_PAID/);
 assert.match(capture,/amount-order\.price/);
 assert.match(capture,/currency!==order\.currency\.toUpperCase/);
});

test("cancelled PayPal sessions release the existing order payment claim",()=>{
 assert.match(cancel,/paymentStatus:"PENDING"/);
 assert.match(cancel,/paymentStatus:"UNPAID"/);
 assert.match(cancel,/paymentSessionId:null/);
 assert.match(stripe,/startsWith\("PAYPAL-"\)/);
});

test("PayPal configuration and hosted checkout origins are explicit",()=>{
 assert.match(env,/PAYPAL_CLIENT_ID/);
 assert.match(env,/PAYPAL_CLIENT_SECRET/);
 assert.match(env,/PAYPAL_WEBHOOK_ID/);
 assert.match(env,/PAYPAL_ENVIRONMENT="sandbox"/);
 assert.match(csp,/https:\/\/www\.paypal\.com/);
 assert.match(csp,/https:\/\/www\.sandbox\.paypal\.com/);
});

test("PayPal payments follow the existing cancellation and refund policy",()=>{
 assert.match(customerRefund,/\["stripe","paypal"\]/);
 assert.match(adminRefund,/payment\.provider==="paypal"/);
 assert.match(adminRefund,/\/v2\/payments\/captures\//);
 assert.match(adminRefund,/providerPaymentIntentId/);
 assert.match(adminRefund,/paypalRequest/);
 assert.match(refundProcessing,/provider:\{in:\["stripe","paypal"\]\}/);
});


test("PayPal webhooks are authenticated and reconcile payment and refund state",()=>{
 assert.match(paypal,/verify-webhook-signature/);
 assert.match(paypal,/PAYPAL_WEBHOOK_ID/);
 assert.match(paypal,/verification_status==="SUCCESS"/);
 assert.match(webhook,/verifyPayPalWebhook/);
 assert.match(webhook,/PAYMENT\.CAPTURE\.COMPLETED/);
 assert.match(webhook,/PAYMENT\.CAPTURE\.DENIED/);
 assert.match(webhook,/PAYMENT\.CAPTURE\.REFUNDED/);
 assert.match(webhook,/paymentStatus:"PAID"/);
 assert.match(webhook,/paymentStatus:"FAILED"/);
 assert.match(webhook,/completeRefund/);
 assert.match(webhook,/sendPaidOrderDocuments/);
});

test("PayPal checkout uses Next navigation and retains the provider order id for cancellation cleanup",()=>{
 assert.match(client,/useRouter/);
 assert.match(client,/router\.push/);
 assert.match(client,/paypalOrderId=useRef/);
 assert.doesNotMatch(client,/window\.location\.assign/);
 assert.doesNotMatch(client,/useEffect/);
});

