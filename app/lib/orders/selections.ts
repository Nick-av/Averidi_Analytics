import { presentedServiceBySlug } from "../service-presentation";

export type RequestedServiceSelection = { serviceSlug: string; serviceOption?: string };
export type ResolvedServiceSelection = {
  serviceSlug: string;
  serviceName: string;
  serviceOption: string;
  price: number;
  currency: "USD";
  turnaround: string;
  recurring: boolean;
};

export function resolveServiceSelections(selections: RequestedServiceSelection[]): ResolvedServiceSelection[] {
  if (!selections.length) throw new Error("Select at least one service.");

  const seen = new Set<string>();
  return selections.map((selection) => {
    const serviceSlug = selection.serviceSlug.trim();
    const presented = presentedServiceBySlug.get(serviceSlug);
    if (!presented) throw new Error("Please select a valid Averidi service.");

    const requestedOption = selection.serviceOption?.trim() ?? "";
    let serviceOption = "";
    let price = presented.price;

    if (presented.options?.length) {
      const option = presented.options.find((item) => item.name === requestedOption);
      if (!option) throw new Error("Please select a valid option for " + presented.name + ".");
      serviceOption = option.name;
      price = option.price;
    } else if (requestedOption) {
      throw new Error(presented.name + " does not have selectable order options.");
    }

    const selectionKey = JSON.stringify([serviceSlug, serviceOption]);
    if (seen.has(selectionKey)) throw new Error("The same service option cannot be added twice.");
    seen.add(selectionKey);

    return {
      serviceSlug,
      serviceName: presented.name,
      serviceOption,
      price,
      currency: "USD" as const,
      turnaround: presented.turnaround,
      recurring: Boolean(presented.recurring),
    };
  });
}

export function orderTotals(items: ResolvedServiceSelection[]) {
  return items.reduce(
    (totals, item) => {
      if (item.recurring) totals.recurringMonthly += item.price;
      else totals.oneTime += item.price;
      return totals;
    },
    { oneTime: 0, recurringMonthly: 0 },
  );
}
