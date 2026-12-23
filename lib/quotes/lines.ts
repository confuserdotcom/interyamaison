import { type T, frT } from "@/lib/admin/i18n/core";
import { parseMAD, percentOf } from "@/lib/money";
import { type LineKind, isLineKind } from "./labels";

/** a quote line as the database stores it (money in centimes) */
export type Line = {
  id?: string;
  kind: LineKind;
  label: string;
  detail: string | null;
  qty: number;
  unit_c: number;
  discount_c: number;
  design?: unknown;
};

/** the box of a line a refusal is about: the editor outlines that one */
export type LineField = "label" | "detail" | "qty" | "price" | "discount";

/** a line as the editor sends it: what was typed, untouched */
export type LineInput = { id?: string; kind?: string; label?: string; detail?: string; qty?: string; price?: string; discount?: string; design?: unknown };

export const lineTotal = (l: Pick<Line, "qty" | "unit_c" | "discount_c">) => l.qty * l.unit_c - l.discount_c;

/** the sum, the part that is items (not fees) and the deposit asked at the order */
export function totals(lines: Pick<Line, "kind" | "qty" | "unit_c" | "discount_c">[], depositPct: number) {
  const total = lines.reduce((s, l) => s + lineTotal(l), 0);
  const fees = lines.filter((l) => l.kind === "delivery" || l.kind === "install").reduce((s, l) => s + lineTotal(l), 0);
  return { total, items: total - fees, fees, deposit: percentOf(total, depositPct) };
}

/** every amount the quote editor shows. The server works them out; the editor only prints them */
export type QuoteSums = ReturnType<typeof totals> & {
  /** one per saved line, in order */
  lines: number[];
  /** the names of the lines still at 0 */
  unpriced: string[];
};
export const quoteSums = (lines: Line[], depositPct: number): QuoteSums => ({
  ...totals(lines, depositPct), lines: lines.map(lineTotal), unpriced: lines.filter((l) => l.unit_c === 0).map((l) => l.label),
});

/** nothing typed: the row is not saved. The editor and `parseLines` must agree, or the amounts shift by a row */
export const isEmptyRow = (l: LineInput) => !l.label?.trim() && !l.price?.trim() && !l.detail?.trim();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The editor's lines, checked before the database sees them, so the message
 * can say which line is wrong. Empty rows (nothing typed) are dropped. A price
 * left empty counts as 0: a draft saves itself while it is being written, and
 * sending it names the lines without a price.
 */
export function parseLines(raw: string, t: T = frT): { lines: Line[] } | { error: string; line?: number; field?: LineField } {
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    return { error: t("Les lignes n'ont pas pu être lues. Rechargez la page.") };
  }
  if (!Array.isArray(input)) return { error: t("Les lignes n'ont pas pu être lues. Rechargez la page.") };
  const rows = (input as LineInput[]).filter((l) => l && !isEmptyRow(l));
  if (rows.length > 50) return { error: t("50 lignes au plus par devis.") };
  const lines: Line[] = [];
  for (const [i, l] of rows.entries()) {
    const n = i + 1;
    const label = (l.label ?? "").trim();
    if (!label) return { error: t("Ligne {n} : écrivez ce que c'est.", { n }), line: n, field: "label" };
    if (label.length > 160) return { error: t("Ligne {n} : le libellé est trop long (160 caractères au plus).", { n }), line: n, field: "label" };
    const detail = (l.detail ?? "").trim();
    if (detail.length > 1000) return { error: t("Ligne {n} : le détail est trop long.", { n }), line: n, field: "detail" };
    const qty = Number((l.qty ?? "1").trim() || "1");
    if (!Number.isInteger(qty) || qty < 1 || qty > 999) return { error: t("Ligne {n} : la quantité doit être un nombre entier de 1 à 999.", { n }), line: n, field: "qty" };
    const unit = l.price?.trim() ? parseMAD(l.price) : 0;
    if (unit === null) return { error: t("Ligne {n} : le prix n'est pas un montant (par exemple 2 400 ou 2 400,50).", { n }), line: n, field: "price" };
    const discount = l.discount?.trim() ? parseMAD(l.discount) : 0;
    if (discount === null) return { error: t("Ligne {n} : la remise n'est pas un montant.", { n }), line: n, field: "discount" };
    if (discount > qty * unit) return { error: t("Ligne {n} : la remise est plus grande que la ligne.", { n }), line: n, field: "discount" };
    lines.push({
      ...(l.id && UUID.test(l.id) ? { id: l.id } : {}),
      kind: isLineKind(l.kind) ? l.kind : "item",
      label, detail: detail || null, qty, unit_c: unit, discount_c: discount,
      ...(l.design && typeof l.design === "object" ? { design: l.design } : {}),
    });
  }
  return { lines };
}

/** the first line of a quote made from a configurator design: its words, frozen with it */
export function designLine(rows: [string, string][], design: unknown, qty: number): Line {
  const shape = rows.find(([k]) => k === "Forme")?.[1] ?? "";
  // the shape names the line and the count is the quantity; room, area and weight aren't for the client
  const keep = rows.filter(([k]) => !/^(Forme|Nombre|Pièce|Surface|Poids)/i.test(k));
  return {
    kind: "item",
    // shape names are feminine ("forme ronde"), so they follow "forme", never "miroir"
    label: `Miroir sur mesure${shape ? `, forme ${shape.toLowerCase()}` : ""}`,
    detail: keep.map(([k, v]) => `${k} : ${v}`).join("\n"),
    qty: Math.min(999, Math.max(1, Math.trunc(qty) || 1)), unit_c: 0, discount_c: 0, design,
  };
}
