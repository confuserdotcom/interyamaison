import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * Every admin word list says the same things in French and English (CON-97). Rather than a list
 * of tables that someone must remember to extend, this reads the admin's source: any object
 * written as `{ fr: {...}, en: {...} }` must have the same keys on both sides, all the way down.
 * A key added to one language only fails here, with the file and the key named.
 */
const ROOTS = ["app/admin", "components/admin", "lib/admin"];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

const nameOf = (p: ts.ObjectLiteralElementLike) =>
  p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? p.name.text : null;

function literal(e: ts.Expression | undefined): ts.ObjectLiteralExpression | null {
  while (e && (ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isParenthesizedExpression(e))) e = e.expression;
  return e && ts.isObjectLiteralExpression(e) ? e : null;
}

const valueOf = (p: ts.ObjectLiteralElementLike) => (ts.isPropertyAssignment(p) ? literal(p.initializer) : null);

/** the key paths present on one side and missing on the other */
function diff(a: ts.ObjectLiteralExpression, b: ts.ObjectLiteralExpression, at: string): string[] {
  const map = (o: ts.ObjectLiteralExpression) => new Map(o.properties.flatMap((p) => (nameOf(p) ? [[nameOf(p)!, p] as const] : [])));
  const ma = map(a);
  const mb = map(b);
  // a spread copies keys we cannot see here, so a side with one is not compared key by key
  if (a.properties.some(ts.isSpreadAssignment) || b.properties.some(ts.isSpreadAssignment)) return [];
  const out: string[] = [];
  for (const k of ma.keys()) if (!mb.has(k)) out.push(`${at}${k} (only fr)`);
  for (const k of mb.keys()) if (!ma.has(k)) out.push(`${at}${k} (only en)`);
  for (const [k, pa] of ma) {
    const pb = mb.get(k);
    const va = valueOf(pa);
    const vb = pb && valueOf(pb);
    if (va && vb) out.push(...diff(va, vb, `${at}${k}.`));
  }
  return out;
}

function tables(file: string) {
  const src = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const found: { line: number; missing: string[] }[] = [];
  const walk = (n: ts.Node) => {
    if (ts.isObjectLiteralExpression(n)) {
      const fr = n.properties.find((p) => nameOf(p) === "fr");
      const en = n.properties.find((p) => nameOf(p) === "en");
      const a = fr && valueOf(fr);
      const b = en && valueOf(en);
      if (a && b) found.push({ line: src.getLineAndCharacterOfPosition(n.getStart()).line + 1, missing: diff(a, b, "") });
    }
    ts.forEachChild(n, walk);
  };
  walk(src);
  return found;
}

const all = ROOTS.flatMap(files).flatMap((f) => tables(f).map((t) => ({ where: `${f}:${t.line}`, ...t })));

describe("admin word lists, French and English", () => {
  it("finds the tables (so a change to how they are written cannot pass by finding none)", () => {
    expect(all.length).toBeGreaterThanOrEqual(8);
    expect(all.some((t) => t.where.includes("shellText.ts"))).toBe(true);
  });
  it.each(all.map((t) => [t.where, t.missing] as const))("%s has the same keys in fr and en", (_, missing) => {
    expect(missing).toEqual([]);
  });
});

describe("the check itself", () => {
  it("names a key one language lacks", () => {
    const f = ts.createSourceFile("x.ts", `const T = { fr: { a: 1, b: { c: 1 } }, en: { a: 1, b: {} } };`, ts.ScriptTarget.Latest, true);
    const o = ((f.statements[0] as ts.VariableStatement).declarationList.declarations[0].initializer) as ts.ObjectLiteralExpression;
    expect(diff(valueOf(o.properties[0])!, valueOf(o.properties[1])!, "")).toEqual(["b.c (only fr)"]);
  });
});
