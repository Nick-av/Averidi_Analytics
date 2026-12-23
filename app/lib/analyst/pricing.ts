/** Analyst-only pricing: Service.price is stored in USD cents, unlike one-time services. */
export function analystBillingAmounts(priceCents: number) {
  if (!Number.isSafeInteger(priceCents) || priceCents <= 0) {
    throw new RangeError("Invalid Analyst monthly price in cents.");
  }
  return { amountCents: priceCents, amount: Math.ceil(priceCents / 100) };
}
