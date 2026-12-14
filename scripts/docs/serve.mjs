#!/usr/bin/env node
// The docs as a small website on this computer: `npm run docs`, then http://localhost:4000.
// Serves every Markdown file under docs/ and catalogue/, plus AGENTS.md, with a sidebar
// and a search box. Reads the files at each request, so an edit shows on reload.
// Listens on 127.0.0.1 only: nothing on the network can reach it. No dependency.
import { createServer } from "node:http";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { escapeHtml, inline, render } from "./markdown.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PORT = Number(process.env.PORT ?? process.argv.find((a) => /^\d+$/.test(a)) ?? 4000);
const DIRS = ["docs", "catalogue"];
const FILES = ["AGENTS.md"];
/** first in the sidebar, in this order */
const PINNED = ["docs/HANDBOOK.md", "docs/README.md", "docs/STATUS.md", "catalogue/README.md", "AGENTS.md"];

function walk(dir) {
  if (!statSync(path.join(ROOT, dir), { throwIfNoEntry: false })?.isDirectory()) return [];
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = path.posix.join(dir, e.name);
    if (e.isDirectory()) return walk(rel);
    return e.name.endsWith(".md") ? [rel] : [];
  });
}

/** every page the viewer may show, repo-relative; nothing else is ever read */
const pages = () => [...FILES, ...DIRS.flatMap(walk)].sort();

const titleOf = (rel) => {
  const first = readFileSync(path.join(ROOT, rel), "utf8").match(/^#\s+(.+)$/m);
  return first ? first[1].replace(/[`*]/g, "") : path.basename(rel, ".md");
};

function sidebar(current) {
  const all = pages();
  const groups = new Map();
  for (const p of all) {
    if (PINNED.includes(p)) continue;
    const dir = path.posix.dirname(p);
    if (!groups.has(dir)) groups.set(dir, []);
    groups.get(dir).push(p);
  }
  const item = (p, label = path.basename(p, ".md")) =>
    `<li><a href="/${escapeHtml(p)}"${p === current ? ' aria-current="page"' : ""}>${escapeHtml(label)}</a></li>`;
  const pinned = PINNED.filter((p) => all.includes(p)).map((p) => item(p, p === "docs/HANDBOOK.md" ? "I want to… (handbook)" : p.replace(/^docs\//, ""))).join("");
  const rest = [...groups].sort(([a], [b]) => (a === "docs" ? -1 : b === "docs" ? 1 : a.localeCompare(b))).map(([dir, ps]) => {
    const open = current && path.posix.dirname(current) === dir ? " open" : "";
    // the session logs grow every day: newest first
    const list = dir === "docs/status/log" ? [...ps].reverse() : ps;
    return `<details${open}><summary>${escapeHtml(dir)}/ <span>${ps.length}</span></summary><ul>${list.map((p) => item(p)).join("")}</ul></details>`;
  }).join("");
  // on a phone the list folds away under "All docs", so the page comes first; on a wider
  // screen the script opens it at once (a closed <details> cannot be opened by CSS alone)
  return `<nav aria-label="Docs"><form action="/search" role="search"><input name="q" type="search" placeholder="Search the docs" aria-label="Search the docs"></form><details class="all"><summary>All docs</summary><ul class="pinned">${pinned}</ul>${rest}</details></nav>
<script>if (matchMedia("(min-width: 761px)").matches) document.querySelector("details.all").open = true</script>`;
}

const page = (title, current, body, toc = "") => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} · Interya docs</title><style>${CSS}</style></head>
<body><header><a href="/">Interya docs</a><span>local, on this computer only</span></header>
<div class="layout">${sidebar(current)}<main>${body}</main>${toc}</div></body></html>`;

function toc(headings) {
  const hs = headings.filter((h) => h.level === 2 || h.level === 3);
  if (hs.length < 3) return "";
  return `<aside aria-label="On this page"><p>On this page</p><ul>${hs.map((h) => `<li class="l${h.level}"><a href="#${h.id}">${escapeHtml(h.text)}</a></li>`).join("")}</ul></aside>`;
}

function search(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return "<h1>Search</h1><p>Type a word in the box.</p>";
  const hits = [];
  for (const p of pages()) {
    const lines = readFileSync(path.join(ROOT, p), "utf8").split("\n");
    const text = lines.join("\n").toLowerCase();
    if (!words.every((w) => text.includes(w))) continue;
    const matching = lines.filter((l) => words.some((w) => l.toLowerCase().includes(w))).slice(0, 4);
    // the handbook and guides answer "how do I"; old session notes only say what happened
    const score = words.reduce((n, w) => n + text.split(w).length - 1, 0) + (titleOf(p).toLowerCase().includes(words[0]) ? 50 : 0)
      + (PINNED.includes(p) ? 30 : 0) - (p.startsWith("docs/status/log/") ? 20 : 0);
    hits.push({ p, matching, score });
  }
  hits.sort((a, b) => b.score - a.score);
  const re = new RegExp(`(${words.map((w) => escapeHtml(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  // the line as the page shows it (no list dash, no table pipes), words marked outside tags only
  const mark = (l, p) => inline(l.trim().replace(/^([-*+]|\d+[.)])\s+/, "").replace(/^\|\s*|\s*\|$/g, "").replace(/\s*\|\s*/g, " · ").replace(/^#+\s*/, ""), p)
    .split(/(<[^>]+>)/).map((part, i) => (i % 2 ? part : part.replace(re, "<mark>$1</mark>"))).join("");
  return `<h1>Search: ${escapeHtml(q)}</h1><p>${hits.length} page${hits.length === 1 ? "" : "s"}.</p>${hits.map((h) =>
    `<section class="hit"><h2><a href="/${escapeHtml(h.p)}">${escapeHtml(titleOf(h.p))}</a></h2><p class="path">${escapeHtml(h.p)}</p><ul>${h.matching.map((l) => `<li>${mark(l, h.p)}</li>`).join("")}</ul></section>`).join("")}`;
}

/** a folder linked from a doc (status/log/, architecture/decisions/): its pages, as a list */
function folder(rel) {
  const ps = pages().filter((p) => path.posix.dirname(p) === rel || p.startsWith(rel + "/"));
  if (!ps.length) return null;
  return `<h1>${escapeHtml(rel)}/</h1><ul>${ps.map((p) => `<li><a href="/${escapeHtml(p)}">${escapeHtml(titleOf(p))}</a> <span class="path">${escapeHtml(p)}</span></li>`).join("")}</ul>`;
}

function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  const send = (status, html) => { res.writeHead(status, { "content-type": "text/html; charset=utf-8", "x-content-type-options": "nosniff" }); res.end(html); };
  if (url.pathname === "/") { res.writeHead(302, { location: "/docs/HANDBOOK.md" }); return res.end(); }
  if (url.pathname === "/search") { const q = url.searchParams.get("q") ?? ""; return send(200, page(`Search ${q}`, null, search(q))); }
  const rel = decodeURIComponent(url.pathname).replace(/^\/+|\/+$/g, "");
  // only files the walk found: no path outside docs/, catalogue/ and AGENTS.md can be read
  if (pages().includes(rel)) {
    const { html, headings } = render(readFileSync(path.join(ROOT, rel), "utf8"), rel);
    return send(200, page(titleOf(rel), rel, `<p class="path">${escapeHtml(rel)}</p><article>${html}</article>`, toc(headings)));
  }
  const list = DIRS.some((d) => rel === d || rel.startsWith(d + "/")) && statSync(path.join(ROOT, rel), { throwIfNoEntry: false })?.isDirectory() ? folder(rel) : null;
  if (list) return send(200, page(rel, null, list));
  return send(404, page("Not found", null, `<h1>Not here</h1><p><code>${escapeHtml(rel)}</code> is not a page of the docs. Code files open in your editor, not here.</p><p><a href="/docs/HANDBOOK.md">Back to the handbook</a></p>`));
}

const CSS = `
:root{--bg:#fbfaf8;--panel:#fff;--text:#1f1d1a;--muted:#6b665e;--line:#e7e3dc;--accent:#8a5a2b;--code:#f3f0ea}
@media (prefers-color-scheme:dark){:root{--bg:#161513;--panel:#1d1c19;--text:#ece8e1;--muted:#a39d93;--line:#2f2c28;--accent:#d9a46a;--code:#26241f}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
header{position:sticky;top:0;z-index:2;display:flex;gap:12px;align-items:baseline;padding:12px 20px;background:var(--panel);border-bottom:1px solid var(--line)}
header a{font-weight:600;color:var(--text);text-decoration:none}header span{color:var(--muted);font-size:13px}
.layout{display:grid;grid-template-columns:260px minmax(0,1fr) 220px;gap:32px;max-width:1400px;margin:0 auto;padding:0 20px}
nav{position:sticky;top:53px;align-self:start;max-height:calc(100vh - 53px);overflow:auto;padding:16px 0;font-size:14px}
nav input{width:100%;min-height:44px;padding:8px 12px;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--text);font:inherit}
nav ul{list-style:none;margin:8px 0;padding:0}nav li a{display:block;padding:6px 8px;border-radius:6px;color:var(--text);text-decoration:none}
nav li a:hover{background:var(--code)}nav a[aria-current]{background:var(--code);color:var(--accent);font-weight:600}
nav .pinned{border-bottom:1px solid var(--line);padding-bottom:8px}
summary{cursor:pointer;padding:6px 8px;color:var(--muted);font-weight:600}summary span{font-weight:400;font-size:12px}details ul{padding-left:8px}
main{min-width:0;padding:24px 0 80px;max-width:820px}
aside{position:sticky;top:53px;align-self:start;padding:24px 0;font-size:13px}aside p{margin:0 0 6px;color:var(--muted);font-weight:600}
aside ul{list-style:none;margin:0;padding:0}aside li a{display:block;padding:3px 0;color:var(--muted);text-decoration:none}aside .l3 a{padding-left:12px}aside a:hover{color:var(--accent)}
h1,h2,h3,h4{line-height:1.3;scroll-margin-top:70px}h1{font-size:30px;margin:8px 0 16px}h2{font-size:22px;margin:36px 0 10px;padding-top:8px;border-top:1px solid var(--line)}h3{font-size:18px;margin:24px 0 8px}
.anchor{float:left;margin-left:-1em;padding-right:.25em;color:var(--muted);text-decoration:none;opacity:0}h1:hover .anchor,h2:hover .anchor,h3:hover .anchor{opacity:1}
a{color:var(--accent)}code{background:var(--code);padding:1px 5px;border-radius:4px;font:14px ui-monospace,SFMono-Regular,Menlo,monospace}
pre{background:var(--code);padding:14px 16px;border-radius:8px;overflow:auto}pre code{padding:0;background:none}
.table{overflow-x:auto}table{border-collapse:collapse;margin:12px 0;font-size:15px}th,td{border:1px solid var(--line);padding:6px 10px;text-align:left;vertical-align:top}th{background:var(--code)}
blockquote{margin:12px 0;padding:4px 16px;border-left:3px solid var(--accent);color:var(--muted)}hr{border:0;border-top:1px solid var(--line);margin:28px 0}
.path{color:var(--muted);font-size:13px;margin:0}.hit{border-bottom:1px solid var(--line);padding:8px 0}.hit h2{border:0;margin:8px 0 0;font-size:18px}.hit ul{font-size:14px;color:var(--muted)}
mark{background:#f5d9a8;color:#1f1d1a;border-radius:2px}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media (max-width:1100px){.layout{grid-template-columns:240px minmax(0,1fr)}aside{display:none}}
.all>summary{display:none}code{overflow-wrap:anywhere}
@media (max-width:760px){.layout{display:block}nav{position:static;max-height:none;border-bottom:1px solid var(--line)}nav li a,summary{min-height:44px;display:flex;align-items:center;gap:4px}.all>summary{display:flex;color:var(--text)}h1{font-size:26px}}
`;

createServer((req, res) => {
  try { handle(req, res); } catch (e) {
    // one broken page must not stop the server
    console.error(e);
    res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    res.end("This page could not be shown: " + (e?.message ?? e));
  }
}).listen(PORT, "127.0.0.1", () => {
  console.log(`Docs: http://localhost:${PORT}  (Ctrl+C to stop)`);
});
