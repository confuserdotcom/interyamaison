import { formatMAD } from "@/lib/money";
import { LINE_KIND, type LineKind } from "@/lib/quotes/labels";
import { type Line, lineTotal, totals } from "@/lib/quotes/lines";

/** a quote's (or an order's) lines as the client reads them, with the totals */
export function QuoteDoc({ lines, depositPct, deposit, total }: { lines: Line[]; depositPct?: number; deposit?: number; total?: number }) {
  const t = totals(lines, depositPct ?? 0);
  return (
    <div className="stack">
      <ol className="qlines">
        {lines.map((l, i) => (
          <li key={l.id ?? i}>
            <div className="qline-main">
              <strong>{l.label}</strong>
              {l.kind !== "item" && !l.label.toLowerCase().startsWith(LINE_KIND[l.kind as LineKind].toLowerCase()) && <span className="pill">{LINE_KIND[l.kind as LineKind]}</span>}
              {l.detail && <span className="qline-detail">{l.detail}</span>}
            </div>
            <div className="qline-money">
              <strong>{formatMAD(lineTotal(l))}</strong>
              {(l.qty > 1 || l.discount_c > 0) && (
                <span className="meta">
                  {l.qty > 1 ? `${l.qty} × ${formatMAD(l.unit_c)}` : formatMAD(l.unit_c)}
                  {l.discount_c > 0 ? `, remise ${formatMAD(l.discount_c)}` : ""}
                </span>
              )}
            </div>
          </li>
        ))}
      </ol>
      <dl className="qtotals">
        {t.fees > 0 && <div><dt>Articles</dt><dd>{formatMAD(t.items)}</dd></div>}
        {t.fees > 0 && <div><dt>Livraison et pose</dt><dd>{formatMAD(t.fees)}</dd></div>}
        <div className="qtotal"><dt>Total</dt><dd data-total={total ?? t.total}>{formatMAD(total ?? t.total)}</dd></div>
        {(deposit ?? (depositPct ? t.deposit : 0)) > 0 && (
          <div><dt>Acompte{depositPct ? ` (${depositPct} %)` : ""}</dt><dd>{formatMAD(deposit ?? t.deposit)}</dd></div>
        )}
      </dl>
    </div>
  );
}
