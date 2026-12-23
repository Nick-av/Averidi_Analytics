export function serializeJsonLd(value: unknown) {
  const json = JSON.stringify(value);
  if (json === undefined) {
    throw new TypeError("JSON-LD value must be JSON-serializable");
  }
  return json.replace(/</g, "\\u003c");
}
