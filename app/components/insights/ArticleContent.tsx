import type { ReactNode } from "react";
import Image from "next/image";

function safeHref(value: string) {
  const href = value.trim();
  if (!href || href.includes("\\") || /[\u0000-\u001f]/.test(href) || /^\/\//.test(href)) return null;
  if (!/^(https?:\/\/|mailto:|\/|#)/i.test(href)) return null;
  try {
    const parsed = new URL(href, "https://averidi.invalid");
    if (!["http:", "https:", "mailto:"].includes(parsed.protocol)) return null;
    if (href.startsWith("/") && parsed.origin !== "https://averidi.invalid") return null;
    return href;
  } catch {
    return null;
  }
}

function imageMatch(line: string) {
  return line.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
}

function safeImageSrc(value: string) {
  const src = value.trim();
  if (!src.startsWith("/") || src.startsWith("//") || src.includes("\\") || /[\u0000-\u001f]/.test(src)) return null;
  try {
    const decodedPath = decodeURIComponent(src.split(/[?#]/, 1)[0]);
    if (decodedPath.split("/").includes("..")) return null;
  } catch { return null; }
  return src;
}

function parseInline(value: string): ReactNode[] {
  const pattern = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|\`[^\`]+\`)/g;
  return value.split(pattern).filter(Boolean).map((part, index) => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const href = safeHref(link[2]);
      return href ? <a href={href} key={index}>{link[1]}</a> : link[1];
    }
    if ((part.startsWith("**") && part.endsWith("**")) || (part.startsWith("__") && part.endsWith("__"))) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if ((part.startsWith("*") && part.endsWith("*")) || (part.startsWith("_") && part.endsWith("_"))) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={index}>{part.slice(1, -1)}</code>;
    }
    return part;
  });
}

type ListItem = { text: string; children: Array<{ ordered: boolean; start: number; items: ListItem[] }> };

function listMatch(line: string) {
  return line.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
}

function readList(lines: string[], start: number) {
  const first = listMatch(lines[start]);
  if (!first) return null;
  const baseIndent = first[1].replace(/\t/g, "  ").length;
  const ordered = /^\d+\.$/.test(first[2]);
  const items: ListItem[] = [];
  let index = start;

  while (index < lines.length) {
    const match = listMatch(lines[index]);
    if (!match) break;
    const indent = match[1].replace(/\t/g, "  ").length;
    if (indent < baseIndent) break;
    if (indent > baseIndent) {
      if (!items.length) break;
      const nested = readList(lines, index);
      if (!nested) break;
      items[items.length - 1].children.push({ ordered: nested.ordered, start: nested.start, items: nested.items });
      index = nested.next;
      continue;
    }
    if (/^\d+\.$/.test(match[2]) !== ordered) break;
    items.push({ text: match[3], children: [] });
    index++;
  }
  return { ordered, start: ordered ? Number(first[2].slice(0, -1)) : 1, items, next: index };
}

function renderList(items: ListItem[], ordered: boolean, start = 1): ReactNode {
  const children = items.map((item, index) => <li key={index}>{parseInline(item.text)}{item.children.map((child, childIndex) => <div className="article-nested-list" key={childIndex}>{renderList(child.items, child.ordered, child.start)}</div>)}</li>);
  return ordered ? <ol start={start}>{children}</ol> : <ul>{children}</ul>;
}

export default function ArticleContent({ content }: { content: string }) {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let index = 0;
  let h2Count = 0;
  let h3Count = 0;

  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) { index++; continue; }

    if (line.startsWith("```")) {
      index++;
      const code: string[] = [];
      while (index < lines.length && !lines[index].trim().startsWith("```")) code.push(lines[index++]);
      if (index < lines.length) index++;
      blocks.push(<pre key={"code-" + index}><code>{code.join("\n")}</code></pre>);
      continue;
    }
    if (line.startsWith("# ")) { index++; continue; }
    const image = imageMatch(line);
    if (image) {
      const src = safeImageSrc(image[2]);
      if (src && image[1].trim()) {
        blocks.push(<figure className="article-figure" key={"image-" + index}><Image src={src} alt={image[1].trim()} width={1200} height={675} unoptimized style={{ display: "block", width: "100%", height: "auto", borderRadius: 12 }} />{image[3] && <figcaption>{image[3]}</figcaption>}</figure>);
      } else {
        blocks.push(<p key={"invalid-image-" + index}>{line}</p>);
      }
      index++;
      continue;
    }
    if (line.startsWith("## ")) {
      h2Count++;
      blocks.push(<h2 id={"section-" + h2Count} key={"h2-" + index}>{parseInline(line.slice(3))}</h2>);
      index++;
      continue;
    }
    if (line.startsWith("### ")) {
      h3Count++;
      blocks.push(<h3 id={"subsection-" + h3Count} key={"h3-" + index}>{parseInline(line.slice(4))}</h3>);
      index++;
      continue;
    }
    if (line.startsWith("> ")) {
      const quote: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith("> ")) quote.push(lines[index++].trim().slice(2));
      blocks.push(<blockquote key={"quote-" + index}>{quote.map((part, quoteIndex) => <p key={quoteIndex}>{parseInline(part)}</p>)}</blockquote>);
      continue;
    }
    if (listMatch(lines[index])) {
      const list = readList(lines, index);
      if (list) {
        blocks.push(<div key={"list-" + index}>{renderList(list.items, list.ordered, list.start)}</div>);
        index = list.next;
        continue;
      }
    }
    if (line.startsWith("|")) {
      const tableLines: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith("|")) tableLines.push(lines[index++].trim());
      const rows = tableLines.filter((row) => !/^\|\s*[-:| ]+\|$/.test(row)).map((row) => row.split("|").slice(1, -1).map((cell) => cell.trim()));
      if (rows.length) blocks.push(<div className="article-table-wrap" key={"table-" + index}><table><thead><tr>{rows[0].map((cell, cellIndex) => <th key={cellIndex}>{parseInline(cell)}</th>)}</tr></thead><tbody>{rows.slice(1).map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{parseInline(cell)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }

    const paragraph = [line];
    index++;
    while (index < lines.length) {
      const next = lines[index].trim();
      if (!next || next.startsWith("# ") || next.startsWith("## ") || next.startsWith("### ") || next.startsWith("> ") || next.startsWith("```") || next.startsWith("|") || imageMatch(next) || listMatch(lines[index])) break;
      paragraph.push(next);
      index++;
    }
    blocks.push(<p key={"paragraph-" + index}>{parseInline(paragraph.join(" "))}</p>);
  }

  return <div className="article-content">{blocks}</div>;
}
