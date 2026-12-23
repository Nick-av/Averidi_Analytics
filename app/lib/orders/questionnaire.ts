export type OrderQuestion = {
  id: string;
  label: string;
  type: "text" | "textarea" | "select";
  required: boolean;
  options: string[];
  placeholder?: string;
  maxLength: number;
};

export function parseOrderQuestionnaire(value: string): OrderQuestion[] {
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item): OrderQuestion[] => {
      if (!item || typeof item !== "object") return [];
      const record = item as Record<string, unknown>;
      const id = typeof record.id === "string" ? record.id.trim() : "";
      const label = typeof record.label === "string" ? record.label.trim() : "";
      const rawType = record.type;
      const type = rawType === "select" || rawType === "textarea" ? rawType : "text";
      if (!id || !label) return [];
      const options = Array.isArray(record.options)
        ? record.options.filter((option): option is string => typeof option === "string" && option.trim().length > 0).map((option) => option.trim())
        : [];
      const maxLength = typeof record.maxLength === "number" && record.maxLength > 0
        ? Math.min(Math.floor(record.maxLength), 3000)
        : type === "textarea" ? 3000 : 500;
      return [{
        id,
        label,
        type,
        required: record.required !== false,
        options,
        placeholder: typeof record.placeholder === "string" ? record.placeholder : undefined,
        maxLength,
      }];
    });
  } catch {
    return [];
  }
}

export function validateQuestionnaireAnswers(
  questions: OrderQuestion[],
  answers: Record<string, string>,
) {
  const clean: Record<string, string> = {};
  for (const question of questions) {
    const value = typeof answers[question.id] === "string" ? answers[question.id].trim() : "";
    if (question.required && !value) throw new Error("Please answer: " + question.label);
    if (value.length > question.maxLength) throw new Error("The answer for " + question.label + " is too long.");
    if (question.type === "select" && value && !question.options.includes(value)) {
      throw new Error("Please select a valid answer for: " + question.label);
    }
    if (value) clean[question.id] = value;
  }
  return clean;
}
