// A small Markdown to HTML converter for the local docs viewer (`npm run docs`).
// It covers what our docs use: headings, paragraphs, nested lists, tables, fenced code,
// quotes, rules, inline code, bold, italic and links. No dependency, so the viewer
// needs nothing installed beyond the repo. Pure: tested in markdown.test.ts.
import path from "node:path";

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

/** heading text to an anchor id, the way GitHub does it closely enough for our links */
export const slugify = (s) =>
  s.toLowerCase().replace(/<[^>]+>/g, "").replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s+/g, "-");

/**
 * A link written in `from` (a repo-relative file, e.g. docs/catalogue/ADDING.md) to the
 * viewer's address. Outside links and anchors are kept as they are.
 */
export function resolveHref(href, from) {
  if (/^[a-z]+:/i.test(href) || href.startsWith("#")) return href;
  const [file, hash] = href.split("#");
  const target = path.posix.normalize(path.posix.join(path.posix.dirname(from), file));
  if (target.startsWith("..")) return "#";
  return "/" + target + (hash ? "#" + hash : "");
}

const emphasis = (s) => s
  .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, "$1<em>$2</em>")
  .replace(/(^|[^\w])_([^_\s][^_]*?)_(?!\w)/g, "$1<em>$2</em>");

const link = (url, label) =>
  `<a href="${escapeHtml(url)}"${/^https?:/i.test(url) ? ' target="_blank" rel="noopener"' : ""}>${label}</a>`;

/**
 * Inline Markdown. Code spans and links are set aside first (as \u0000n\u0000), so nothing
 * inside a code span is read as Markdown and no underscore in an address becomes italics.
 */
export function inline(text, from = "") {
  const held = [];
  const hold = (html) => `\u0000${held.push(html) - 1}\u0000`;
  let s = text.replace(/`([^`]+)`/g, (_, c) => hold(`<code>${escapeHtml(c)}</code>`));
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => hold(link(resolveHref(href, from), emphasis(escapeHtml(label)).replace(/\u0000(\d+)\u0000/g, (m, n) => held[+n]))));
  // a bare address; a full stop or comma right after it ends the sentence, not the address
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]*[^\s<).,;:!?])/g, (_, pre, url) => pre + hold(link(url, escapeHtml(url))));
  s = emphasis(escapeHtml(s));
  return s.replace(/\u0000(\d+)\u0000/g, (_, n) => held[+n]);
}

const LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const indentOf = (l) => l.match(/^\s*/)[0].replace(/\t/g, "  ").length;

function list(lines, i, from) {
  const base = indentOf(lines[i]);
  const ordered = /\d/.test(lines[i].match(LIST)[2]);
  const items = [];
  while (i < lines.length) {
    const line = lines[i];
    const m = line.match(LIST);
    if (m && indentOf(line) === base) { items.push([m[3]]); i++; continue; }
    if (line.trim() && indentOf(line) > base && items.length) {
      // a deeper list, or the item's text going on, or a code block inside the item
      if (LIST.test(line)) { const [html, next] = list(lines, i, from); items.at(-1).push({ html }); i = next; continue; }
      items.at(-1).push(line.trim()); i++; continue;
    }
    break;
  }
  const li = items.map((parts) => {
    const text = parts.filter((p) => typeof p === "string").join(" ");
    const sub = parts.filter((p) => typeof p !== "string").map((p) => p.html).join("");
    return `<li>${inline(text, from)}${sub}</li>`;
  });
  return [`<${ordered ? "ol" : "ul"}>${li.join("")}</${ordered ? "ol" : "ul"}>`, i];
}

const cells = (row) => row.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));

/** Markdown to HTML, plus the headings found (for the page's contents) */
export function render(md, from = "") {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  const headings = [];
  const seen = new Map();
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const fence = line.match(/^\s*(```|~~~)\s*([\w-]*)/);
    if (fence) {
      const body = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) body.push(lines[i++]);
      i++;
      out.push(`<pre><code${fence[2] ? ` class="lang-${fence[2]}"` : ""}>${escapeHtml(body.join("\n"))}</code></pre>`);
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*?)\s*#*$/);
    if (h) {
      const level = h[1].length;
      const html = inline(h[2], from);
      let id = slugify(h[2].replace(/`/g, ""));
      const n = seen.get(id) ?? 0;
      seen.set(id, n + 1);
      if (n) id += `-${n}`;
      headings.push({ level, id, text: h[2].replace(/[`*]/g, "") });
      out.push(`<h${level} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true">#</a>${html}</h${level}>`);
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { out.push("<hr>"); i++; continue; }
    if (line.trim().startsWith("|") && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(cells(lines[i++]));
      out.push(`<div class="table"><table><thead><tr>${head.map((c) => `<th>${inline(c, from)}</th>`).join("")}</tr></thead><tbody>${rows
        .map((r) => `<tr>${r.map((c) => `<td>${inline(c, from)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (line.startsWith(">")) {
      const body = [];
      while (i < lines.length && lines[i].startsWith(">")) body.push(lines[i++].replace(/^>\s?/, ""));
      out.push(`<blockquote>${render(body.join("\n"), from).html}</blockquote>`);
      continue;
    }
    if (LIST.test(line)) { const [html, next] = list(lines, i, from); out.push(html); i = next; continue; }
    const para = [];
    while (i < lines.length && lines[i].trim() && !LIST.test(lines[i]) && !/^(#{1,6}\s|```|~~~|>|\s*\|)/.test(lines[i])) para.push(lines[i++].trim());
    if (!para.length) { out.push(`<p>${inline(line.trim(), from)}</p>`); i++; continue; }
    out.push(`<p>${inline(para.join(" "), from)}</p>`);
  }
  return { html: out.join("\n"), headings };
}
