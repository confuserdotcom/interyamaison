import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { EN } from "./en";
import { LABELS } from "./labels";
import { translator } from "./index";

/**
 * Every French text the admin wraps in `t(…)` or `t.n(…)` has English (ADR 0017). The test reads
 * the source, so nobody keeps a list: a new `t("…")` without an entry in `en.ts` fails here, with
 * the file and the text named. It also fails on English that nothing uses any more, and on English
 * that loses a `{placeholder}` the French has.
 */
const ROOTS = ["app/admin", "app/api/admin", "components/admin", "lib"];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

const text = (e: ts.Expression | undefined): string | null =>
  e && (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) ? e.text : null;
/** the literal texts an argument can be: "…", or both sides of `c ? "…" : "…"` */
const texts = (e: ts.Expression | undefined): string[] => {
  if (e && ts.isParenthesizedExpression(e)) return texts(e.expression);
  if (e && ts.isConditionalExpression(e)) return [...texts(e.whenTrue), ...texts(e.whenFalse)];
  const k = text(e);
  return k === null ? [] : [k];
};

/** the French keys written in one file: `t("…")`, `t("…", vars)`, `t.n(count, "…", "…")` */
function keys(file: string) {
  const src = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const out: { key: string; at: string }[] = [];
  const walk = (n: ts.Node) => {
    if (ts.isCallExpression(n)) {
      const c = n.expression;
      const at = `${file}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
      if (ts.isIdentifier(c) && (c.text === "t" || c.text === "fr")) {
        for (const k of texts(n.arguments[0])) out.push({ key: k, at });
      } else if (ts.isPropertyAccessExpression(c) && ts.isIdentifier(c.expression) && c.expression.text === "t" && c.name.text === "n") {
        for (const a of n.arguments.slice(1, 3)) for (const k of texts(a)) out.push({ key: k, at });
      }
    }
    ts.forEachChild(n, walk);
  };
  walk(src);
  return out;
}

const used = ROOTS.flatMap(files).flatMap(keys);
const labels = LABELS;
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

describe("admin English (ADR 0017)", () => {
  it("finds the wrapped texts (the scan itself works)", () => {
    expect(used.length).toBeGreaterThan(0);
  });

  it("every t(…) text has English", () => {
    const missing = used.filter((u) => !(u.key in EN)).map((u) => `${u.at}  ${JSON.stringify(u.key)}`);
    expect([...new Set(missing)]).toEqual([]);
  });

  it("every label shown through t(value) has English", () => {
    expect([...new Set(labels.filter((l) => !(l in EN)))]).toEqual([]);
  });

  it("no English is left that nothing uses", () => {
    const all = new Set([...used.map((u) => u.key), ...labels]);
    expect(Object.keys(EN).filter((k) => !all.has(k))).toEqual([]);
  });

  it("the English keeps every {placeholder} of the French", () => {
    expect(Object.entries(EN).filter(([fr, en]) => holes(fr) !== holes(en)).map(([fr]) => fr)).toEqual([]);
  });

  it("no English entry is left empty or still French", () => {
    expect(Object.entries(EN).filter(([fr, en]) => !en.trim() || (en === fr && /[àâçéèêëîïôûùüœ]/i.test(fr))).map(([fr]) => fr)).toEqual([]);
  });
});

describe("translator", () => {
  it("French passes through and fills placeholders", () => {
    expect(translator("fr")("{n} demandes", { n: 3 })).toBe("3 demandes");
  });
  it("a count picks the form each language uses", () => {
    const fr = translator("fr"), en = translator("en");
    expect(fr.n(0, "{n} x", "{n} xs")).toBe("0 x");
    expect(en.n(0, "{n} x", "{n} xs")).toBe("0 xs");
    expect(en.n(1, "{n} x", "{n} xs")).toBe("1 x");
  });
  it("is the same function each time, so hooks can depend on it", () => {
    expect(translator("en")).toBe(translator("en"));
  });
});
