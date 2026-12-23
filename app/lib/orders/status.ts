export class OrderWorkflowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderWorkflowError";
  }
}

const customerTransitions: Record<string, Set<string>> = {
  DELIVERED: new Set(["COMPLETED", "REVISION_REQUESTED"]),
};

export function canCustomerTransition(from: string, to: string) {
  return customerTransitions[from]?.has(to) ?? false;
}

export function assertCustomerTransition(from: string, to: string) {
  if (!canCustomerTransition(from, to)) {
    throw new OrderWorkflowError(
      "This order cannot move from " + from + " to " + to + " through the customer workflow.",
    );
  }
}
