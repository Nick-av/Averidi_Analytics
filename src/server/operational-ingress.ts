const operationalPostPaths = new Set([
  "/api/billing/stripe/webhook",
  "/api/billing/paypal/webhook",
  "/api/billing/affiliate-delivery",
]);

export function isOperationalPostIngress(pathname: string, method: string): boolean {
  return method === "POST" && operationalPostPaths.has(pathname);
}
