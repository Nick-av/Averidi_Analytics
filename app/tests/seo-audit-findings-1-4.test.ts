import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { serializeJsonLd } from "../lib/json-ld";

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory()
      ? tsxFiles(path)
      : path.endsWith(".tsx")
        ? [path]
        : [];
  });
}

test("Analyst public FAQ describes the hosted-model boundary accurately", () => {
  const page = readFileSync("app/services/averidi-analyst/page.tsx", "utf8");
  assert.match(page, /uses a hosted language model for bounded language understanding, planning and explanation/);
  assert.match(page, /Raw dataset rows are excluded from those model requests/);
  assert.match(page, /Verified calculations and analytical operations are performed by Averidi's own controlled analytics code/);
  assert.doesNotMatch(page, /does not require a paid or metered hosted AI API/);
  assert.doesNotMatch(page, /optional self-hosted language model/i);
});

test("Insights pagination validates integers before Prisma and rejects pages beyond the result set", () => {
  const page = readFileSync("app/insights/page.tsx", "utf8");
  assert.match(page, /Number\.isSafeInteger\(parsed\) && parsed >= 1/);
  assert.match(page, /const currentPage = parsePage\(page\)/);
  assert.match(page, /const totalPages = Math\.max\(1, Math\.ceil\(totalArticles \/ pageSize\)\)/);
  assert.match(page, /if \(currentPage > totalPages\) \{\s*notFound\(\);\s*\}/);

  const countIndex = page.indexOf("db.article.count");
  const guardIndex = page.indexOf("if (currentPage > totalPages)");
  const paginatedQueryIndex = page.indexOf("skip: (currentPage - 1) * pageSize");
  assert.ok(countIndex >= 0 && guardIndex > countIndex, "article count must precede the bounds guard");
  assert.ok(paginatedQueryIndex > guardIndex, "the paginated Prisma query must run only after the bounds guard");
});

test("The retired choose route uses a permanent redirect", () => {
  const page = readFileSync("app/choose/page.tsx", "utf8");
  assert.match(page, /permanentRedirect\("\/start"\)/);
  assert.doesNotMatch(page, /\bredirect\("\/start"\)/);
});

test("JSON-LD serialization escapes script-breaking less-than characters", () => {
  const serialized = serializeJsonLd({ value: "</script><script>alert(1)</script>" });
  assert.equal(serialized, '{"value":"\\u003c/script>\\u003cscript>alert(1)\\u003c/script>"}');
  assert.doesNotMatch(serialized, /</);
});

test("Every app JSON-LD emitter uses the shared safe serializer", () => {
  const offenders: string[] = [];
  for (const path of tsxFiles("app")) {
    const source = readFileSync(path, "utf8");
    if (!source.includes('application/ld+json')) continue;
    if (!source.includes("serializeJsonLd")) offenders.push(path);
    if (/__html\s*:\s*JSON\.stringify\(/.test(source)) offenders.push(path + " (raw JSON.stringify)");
  }
  assert.deepEqual(offenders, [], "Unsafe JSON-LD emitters: " + offenders.join(", "));
});
