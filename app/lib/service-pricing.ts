type PriceableService = { price: number; recurring?: boolean; options?: { price: number }[] };

export function servicePriceBounds(service: PriceableService) {
  const prices = service.options?.length
    ? service.options.map((option) => option.price)
    : [service.price];
  return { min: Math.min(...prices), max: Math.max(...prices) };
}

export function formatUsd(price: number) {
  return "$" + price.toLocaleString("en-US");
}

export function servicePriceLabel(service: PriceableService) {
  const { min, max } = servicePriceBounds(service);
  const amount = min === max ? formatUsd(min) : formatUsd(min) + "–" + formatUsd(max);
  return service.recurring ? amount + "/month" : amount;
}

export function servicePriceKind(service: PriceableService) {
  if (service.recurring) return "MONTHLY";
  return service.options?.length ? "FIXED-PRICE OPTIONS" : "FIXED PRICE";
}
