import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ArticleContent from "../components/insights/ArticleContent";

function render(content: string) {
  return renderToStaticMarkup(createElement(ArticleContent, { content }));
}

test("renders article heading hierarchy and inline formatting", () => {
  const html = render("## Main heading\n### Supporting heading\nA **bold** and *italic* phrase with [a useful link](https://example.com) and `code`.");
  assert.match(html, /<h2 id="section-1">Main heading<\/h2>/);
  assert.match(html, /<h3 id="subsection-1">Supporting heading<\/h3>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<em>italic<\/em>/);
  assert.match(html, /<a href="https:\/\/example\.com">a useful link<\/a>/);
  assert.match(html, /<code>code<\/code>/);
});

test("renders nested lists and preserves ordered-list starting numbers", () => {
  const html = render("3. First\n4. Second\n   - Nested point\n   - Another point\n5. Third");
  assert.match(html, /<ol start="3">/);
  assert.match(html, /<ul><li>Nested point<\/li><li>Another point<\/li><\/ul>/);
  assert.match(html, /<li>Third<\/li>/);
});

test("renders fenced code blocks, blockquotes and tables", () => {
  const html = render("> Evidence first\n\n```ts\nconst answer = 42;\n```\n\n| Metric | Value |\n| --- | --- |\n| Revenue | 42 |");
  assert.match(html, /<blockquote><p>Evidence first<\/p><\/blockquote>/);
  assert.match(html, /<pre><code>const answer = 42;<\/code><\/pre>/);
  assert.match(html, /<th>Metric<\/th>/);
  assert.match(html, /<td>Revenue<\/td>/);
});

test("does not render unsafe javascript or malformed relative links as anchors", () => {
  const html = render("[unsafe](javascript:alert(1))");
  assert.doesNotMatch(html, /href="javascript:/i);
  assert.match(html, /unsafe/);
  const backslash = render("[external](/" + String.fromCharCode(92) + "evil.example/path)");
  assert.doesNotMatch(backslash, /href=/i);
  const control = render("[external](" + String.fromCharCode(0) + "https://evil.example)");
  assert.doesNotMatch(control, /href=/i);
});


test("renders local Markdown figures with accessible alt text and captions", () => {
  const html = render('![A sales trend chart](/insights/chart.svg "Revenue trend by month")');
  assert.match(html, /<figure class="article-figure">/);
  assert.match(html, /alt="A sales trend chart"/);
  assert.match(html, /<figcaption>Revenue trend by month<\/figcaption>/);
});

test("does not render external or traversal Markdown image paths", () => {
  const external = render("![Unsafe image](https://example.com/image.png)");
  const traversal = render("![Unsafe image](/%2e%2e/private.png)");
  assert.doesNotMatch(external, /<img/);
  assert.doesNotMatch(traversal, /<img/);
});
