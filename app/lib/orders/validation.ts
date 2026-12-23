import { z } from "zod";

export const deadlinePreferences = ["STANDARD", "SPECIFIC", "FLEXIBLE"] as const;

export const orderSelectionSchema = z.object({
  serviceSlug: z.string().trim().min(1).max(100),
  serviceOption: z.string().trim().max(100).optional(),
});

export const orderSchema = z.object({
  selections: z.array(orderSelectionSchema).min(1).max(8),
  deadlinePreference: z.enum(deadlinePreferences).default("STANDARD"),
  requestedDeadline: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: z.string().trim().min(7).max(40),
  password: z.string().max(128).optional(),
  confirmPassword: z.string().max(128).optional(),
  projectInfo: z.string().trim().min(10).max(3000),
  questionnaires: z.record(z.string(), z.record(z.string(), z.string())).default({}),
}).superRefine((value, ctx) => {
  const seenSelections = new Set<string>();
  value.selections.forEach((selection, index) => {
    const key = JSON.stringify([selection.serviceSlug, selection.serviceOption ?? ""]);
    if (seenSelections.has(key)) {
      ctx.addIssue({ code: "custom", path: ["selections", index], message: "Select each service option only once." });
    }
    seenSelections.add(key);
  });
  if (value.deadlinePreference === "SPECIFIC" && !value.requestedDeadline) {
    ctx.addIssue({ code: "custom", path: ["requestedDeadline"], message: "Choose the requested deadline." });
  }
});
