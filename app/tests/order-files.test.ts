import test from "node:test";
import assert from "node:assert/strict";
import { extensionOf, getFilePolicy, getProjectFilePolicy, validateFileSignature } from "../lib/orders/files";
import { MAX_FILES_PER_ORDER, MAX_TOTAL_FILE_SIZE, normalizeExtension } from "../lib/orders/constants";

test("normalizes file extensions and service limits", () => {
  assert.equal(extensionOf("sales.CSV"), ".csv");
  assert.equal(normalizeExtension(" CSV "), ".csv");
  assert.equal(MAX_FILES_PER_ORDER, 10);
  assert.equal(MAX_TOTAL_FILE_SIZE, 100 * 1024 * 1024);
  const policy = getFilePolicy({ supportedFileTypes: '["csv","xlsx"]', maxFileSizeMb: 12 });
  assert.deepEqual(policy.extensions, [".csv", ".xlsx"]);
  assert.equal(policy.maxFileSizeBytes, 12 * 1024 * 1024);
});

test("rejects a fake PDF signature", () => {
  const result = validateFileSignature(".pdf", Buffer.from("not a pdf"));
  assert.equal(result.ok, false);
});

test("accepts a PDF signature", () => {
  const result = validateFileSignature(".pdf", Buffer.from("%PDF-1.7"));
  assert.equal(result.ok, true);
});


test("combines upload policies across selected services", () => {
  const policy = getProjectFilePolicy([
    { supportedFileTypes: '["csv"]', maxFileSizeMb: 10 },
    { supportedFileTypes: '["xlsx","pdf"]', maxFileSizeMb: 25 },
  ]);
  assert.deepEqual(policy.extensions, [".csv", ".xlsx", ".pdf"]);
  assert.equal(policy.maxFileSizeBytes, 25 * 1024 * 1024);
});
