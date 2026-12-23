import { z } from "zod";
import { type Line, type LineInput, type QuoteSums, parseLines, quoteSums } from "@/lib/quotes/lines";
import { said } from "../said";
import { command } from "../types";
import { QUOTE_GONE, loadQuote, quoteRefused, refreshQuote } from "./shared";

/** one line as the editor holds it: amounts as typed ("2 400,50"), empty rows dropped */
const line = z.object({
  id: z.string().max(40).optional(),
  kind: z.string().max(20).optional(),
  label: z.string().max(400).optional(),
  detail: z.string().max(2000).optional(),
  qty: z.string().max(10).optional(),
  price: z.string().max(20).optional(),
  discount: z.string().max(20).optional(),
  /** a configurator design frozen with its line; kept as the editor sends it */
  design: z.unknown().optional(),
});

export type QuoteDraftInput = {
  id: string; version: number; lines: LineInput[];
  validUntil: string; leadTime: string; depositPct: number; note: string;
};

/**
 * The draft as it stands (spec D8): the screen saves it by itself while it is written. `version` is
 * the one the editor started from: when somebody else saved since, nothing is written and the
 * conflict says who. A wrong line comes back as `fields: { "lines.<n>": message }`, n counted from 1.
 */
export const saveQuoteDraft = command<QuoteDraftInput, { sums: QuoteSums; version: number }>({
  name: "quotes.save_draft",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Enregistrer le brouillon d'un devis", en: "Save a quote's draft" },
  input: z.object({
    id: z.uuid(),
    version: z.number().int().nonnegative(),
    lines: z.array(line).max(200),
    validUntil: z.union([z.literal(""), z.iso.date()]),
    leadTime: z.string().max(80),
    depositPct: z.number().int().min(0).max(100),
    note: z.string().max(2000),
  }),
  async run(ctx, d) {
    const q = await loadQuote(ctx, d.id);
    if (!q) return { ok: false, conflict: QUOTE_GONE };
    const out: { lines?: Line[]; bad?: string } = {};
    const r = said((t) => {
      const p = parseLines(JSON.stringify(d.lines), t);
      if ("error" in p) { out.bad = p.line ? [p.line, p.field].filter(Boolean).join(".") : undefined; return p.error; }
      out.lines = p.lines;
      return "";
    });
    if (!out.lines) return { ok: false, invalid: r.text, vars: r.vars, fields: out.bad ? { [`lines.${out.bad}`]: r.text } : undefined };
    const parsed = { lines: out.lines };
    const { data, error } = await ctx.sb.rpc("save_quote", {
      p_id: q.id, p_version: d.version,
      p: { lines: parsed.lines, valid_until: d.validUntil, lead_time: d.leadTime.trim(), deposit_pct: d.depositPct, note: d.note.trim() } as never,
    });
    if (error || data === null) return quoteRefused(ctx, error, q.id);
    refreshQuote(ctx, q);
    return { ok: true, value: { sums: quoteSums(parsed.lines, d.depositPct), version: data } };
  },
});
