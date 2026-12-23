export function buildDatasetPreviewForm(options: {
  file: File;
  worksheet?: string;
  csvDelimiter?: string;
  preserveTextFields?: readonly string[];
}): FormData {
  const form = new FormData();
  form.set("file", options.file);
  if (options.worksheet?.trim()) form.set("worksheet", options.worksheet.trim());
  if (options.csvDelimiter && options.csvDelimiter !== "auto") {
    form.set("csvDelimiter", options.csvDelimiter);
  }
  if (options.preserveTextFields) {
    form.set("preserveTextFields", JSON.stringify(options.preserveTextFields));
  }
  return form;
}
