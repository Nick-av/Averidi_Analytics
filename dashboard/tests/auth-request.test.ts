import { test } from "node:test";
import assert from "node:assert/strict";
import { readBoundedAuthJson } from "../src/server/auth-request";

test("auth JSON reader accepts valid bounded JSON", async () => {
  const request = new Request("https://dashboard.example.test/api/auth", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "person@example.test" })
  });
  const result = await readBoundedAuthJson(request);
  assert.deepEqual(result, { ok: true, value: { email: "person@example.test" } });
});

test("auth JSON reader enforces the streaming limit without Content-Length", async () => {
  const request = new Request("https://dashboard.example.test/api/auth", {
    method: "POST",
    body: "x".repeat(4097)
  });
  assert.deepEqual(await readBoundedAuthJson(request), { ok: false, status: 413 });
});

test("auth JSON reader rejects oversized declared bodies and malformed JSON", async () => {
  const oversized = new Request("https://dashboard.example.test/api/auth", {
    method: "POST",
    headers: { "content-length": "4097" },
    body: "x"
  });
  assert.deepEqual(await readBoundedAuthJson(oversized), { ok: false, status: 413 });

  const malformed = new Request("https://dashboard.example.test/api/auth", {
    method: "POST",
    body: "{"
  });
  assert.deepEqual(await readBoundedAuthJson(malformed), { ok: false, status: 400 });
});
