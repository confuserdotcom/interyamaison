import type { Product } from "@/lib/shop/catalog";
import { imgShows, showsLabel } from "@/lib/shop/images";
import { allConfigurations, ruleErrors } from "@/lib/shop/rules";

type Covered = Pick<Product, "variants" | "finishes" | "options" | "rules" | "images">;

/** one combination of the choices that change the look, and the pictures of it */
export type CoverRow = {
  shows: Record<string, string>;
  /** places of the pictures that show this combination itself */
  own: number[];
};
export type Coverage = {
  /** the choices that change the look: the finish, then each option that shows in pictures */
  dims: string[];
  rows: CoverRow[];
  /** places of the pictures that show no particular choice: the client sees them whatever they pick */
  general: number[];
  /** more combinations than `cap`: only the first ones are listed */
  capped: boolean;
};

/** the choices that change how the piece looks: the finish and the options that do, when there is more than one to pick */
export function lookDims(p: Pick<Product, "finishes" | "options">): string[] {
  return [
    ...((p.finishes?.length ?? 0) > 1 ? ["finish"] : []),
    ...(p.options ?? []).filter((g) => g.looks !== false && g.values.length > 1).map((g) => g.id),
  ];
}

const valuesOf = (p: Pick<Product, "finishes" | "options">, k: string) =>
  k === "finish" ? (p.finishes ?? []).map((f) => f.id) : (p.options ?? []).find((g) => g.id === k)?.values.map((v) => v.id) ?? [];

/**
 * Which looks of a product have their own picture (CON-170): every combination of the finish and the
 * options that show, without the ones the rules forbid with every size. A picture counts for a
 * combination when everything it shows agrees with it; one that names only the size, or nothing,
 * is a general picture. Sizes are left out: they change the scale, rarely the look. With too many
 * configurations to go through, the rules are not applied. Null when the product looks one way only.
 *
 * lib/shop/coverage.ts is the pipeline's question: each shot of each configuration, sizes included.
 * This one stays apart from it so the page does not load the shot plan's prompts.
 */
export function photoCoverage(p: Covered, cap = 300): Coverage | null {
  const dims = lookDims(p);
  if (!dims.length) return null;

  // every look, in the product's own order; with rules, only those some allowed configuration has
  let combos: Record<string, string>[] = [{}];
  for (const k of dims) combos = combos.flatMap((c) => valuesOf(p, k).map((v) => ({ ...c, [k]: v })));
  const all = p.rules?.length ? allConfigurations(p) : null;
  if (all) {
    const allowed = new Set(all.filter((c) => !ruleErrors(p, c).length).map((c) => JSON.stringify(dims.map((k) => (k === "finish" ? c.finish : c.choices[k])))));
    combos = combos.filter((c) => allowed.has(JSON.stringify(dims.map((k) => c[k]))));
  }
  const capped = combos.length > cap;

  const shown = p.images.map((im) => imgShows(im));
  const general = shown.flatMap((s, i) => (dims.some((k) => k in s) ? [] : [i]));
  const rows = combos.slice(0, cap).map((shows) => ({
    shows,
    own: shown.flatMap((s, i) => (dims.some((k) => k in s) && dims.every((k) => !(k in s) || s[k] === shows[k]) ? [i] : [])),
  }));
  return { dims, rows, general, capped };
}

/** one cell of the grid by shot: the look's own picture of that shot, or a general one, or nothing yet */
export type ShotCell = { own: number } | { general: number } | null;

/**
 * The same coverage, by shot (CON-311): for each look, the shot each column names, as the render
 * worklist counts them (lib/shop/coverage.ts) but without loading the shot plan's prompts. `shots`
 * is the columns: the shots the pipeline makes, then any other shot a picture of this product names.
 * A look's own picture fills its cell; else a general picture of that shot (no particular choice)
 * stands in, and says so. Pictures with no shot (a photo uploaded by hand) are in `unshot`.
 */
export function byShot(c: Coverage, images: { shot?: string }[], shots: readonly string[]): { shots: string[]; cells: ShotCell[][]; unshot: number[][] } {
  const extra = [...new Set(images.map((im) => im.shot ?? "").filter((s) => s && !shots.includes(s)))];
  const cols = [...shots, ...extra];
  const first = (places: number[], shot: string) => places.find((i) => images[i]?.shot === shot);
  return {
    shots: cols,
    cells: c.rows.map((r) => cols.map((shot) => {
      const own = first(r.own, shot);
      if (own !== undefined) return { own };
      const general = first(c.general, shot);
      return general !== undefined ? { general } : null;
    })),
    unshot: c.rows.map((r) => r.own.filter((i) => !images[i]?.shot)),
  };
}

const cell = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/**
 * The looks still without their own picture, as a sheet for the photo shoot: one line each, a column
 * per choice in words. Semicolons, as a spreadsheet set to French expects; the byte-order mark lets
 * it read the accents.
 */
export function missingSheet(p: Pick<Product, "variants" | "finishes" | "options">, c: Coverage, lang: "fr" | "en", head: { choice: (k: string) => string; codes: string }): string {
  const lines = [[...c.dims.map(head.choice), head.codes]];
  for (const r of c.rows) {
    if (r.own.length) continue;
    lines.push([...c.dims.map((k) => showsLabel(p, { [k]: r.shows[k] }, lang)), c.dims.map((k) => `${k}=${r.shows[k]}`).join(", ")]);
  }
  return `﻿${lines.map((l) => l.map(cell).join(";")).join("\r\n")}\r\n`;
}
