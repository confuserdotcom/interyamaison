import { describe, expect, it } from "vitest";
import { escapeHtml, inline, render, resolveHref, slugify } from "./markdown.mjs";

describe("docs viewer markdown", () => {
  it("escapes HTML in text and in code", () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
    expect(render("Hello <script>alert(1)</script>").html).toBe("<p>Hello &lt;script&gt;alert(1)&lt;/script&gt;</p>");
    expect(render("```\n<b>x</b>\n```").html).toBe("<pre><code>&lt;b&gt;x&lt;/b&gt;</code></pre>");
  });

  it("reads headings with stable, unique ids", () => {
    const { html, headings } = render("# Les règles générales\n## A. Prix\n## A. Prix");
    expect(headings.map((h: { id: string }) => h.id)).toEqual(["les-règles-générales", "a-prix", "a-prix-1"]);
    expect(html).toContain('<h2 id="a-prix-1">');
    expect(slugify("Level 1: `npm run check`")).toBe("level-1-npm-run-check");
  });

  it("turns links to other docs into viewer addresses", () => {
    expect(resolveHref("RENDERS.md", "docs/catalogue/ADDING.md")).toBe("/docs/catalogue/RENDERS.md");
    expect(resolveHref("../catalogue/README.md#the-columns", "docs/HANDBOOK.md")).toBe("/catalogue/README.md#the-columns");
    expect(resolveHref("../../etc/passwd", "docs/HANDBOOK.md")).toBe("#");
    expect(resolveHref("https://linear.app", "docs/x.md")).toBe("https://linear.app");
    expect(resolveHref("#top", "docs/x.md")).toBe("#top");
  });

  it("keeps code spans and addresses out of emphasis", () => {
    expect(inline("`a_b_c` and **bold** and *it*")).toBe("<code>a_b_c</code> and <strong>bold</strong> and <em>it</em>");
    expect(inline("[x](a_b_c.md)", "docs/h.md")).toBe('<a href="/docs/a_b_c.md">x</a>');
    expect(inline("then open http://localhost:4000.")).toBe('then open <a href="http://localhost:4000" target="_blank" rel="noopener">http://localhost:4000</a>.');
    expect(inline("open http://localhost:4000 now")).toBe('open <a href="http://localhost:4000" target="_blank" rel="noopener">http://localhost:4000</a> now');
    expect(inline("[`npm run docs`](README.md)", "docs/h.md")).toBe('<a href="/docs/README.md"><code>npm run docs</code></a>');
  });

  it("nests lists and keeps ordered lists ordered", () => {
    const { html } = render("- one\n  - inner\n- two\n\n1. a\n2. b");
    expect(html).toBe("<ul><li>one<ul><li>inner</li></ul></li><li>two</li></ul>\n<ol><li>a</li><li>b</li></ol>");
  });

  it("reads tables, with escaped pipes inside cells", () => {
    const { html } = render("| A | B |\n|---|---|\n| `x \\| y` | **z** |");
    expect(html).toContain("<th>A</th><th>B</th>");
    expect(html).toContain("<td><code>x | y</code></td><td><strong>z</strong></td>");
  });

  it("reads quotes, rules and paragraphs over several lines", () => {
    expect(render("> quoted\n> line").html).toBe("<blockquote><p>quoted line</p></blockquote>");
    expect(render("a\nb\n\n---\n\nc").html).toBe("<p>a b</p>\n<hr>\n<p>c</p>");
  });
});
