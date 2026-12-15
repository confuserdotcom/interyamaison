import { adminT } from "@/lib/admin/lang-server";
import { formatMAD } from "@/lib/money";
import { LINE_KIND, type LineKind } from "@/lib/quotes/labels";
import { type Line, lineTotal, totals } from "@/lib/quotes/lines";

/** a quote's (or an order's) lines as the client reads them, with the totals */
export async function QuoteDoc({ lines, depositPct, deposit, total }: { lines: Line[]; depositPct?: number; deposit?: number; total?: number }) {
  const t = await adminT();
  const sum = totals(lines, depositPct ?? 0);
  return (
    <div className="stack">
      <ol className="qlines">
        {lines.map((l, i) => (
          <li key={l.id ?? i}>
            <div className="qline-main">
              <strong>{l.label}</strong>
              {l.kind !== "item" && !l.label.toLowerCase().startsWith(LINE_KIND[l.kind as LineKind].toLowerCase()) && <span className="pill">{t(LINE_KIND[l.kind as LineKind])}</span>}
              {l.detail && <span className="qline-detail">{l.detail}</span>}
            </div>
            <div className="qline-money">
              <strong>{formatMAD(lineTotal(l))}</strong>
              {(l.qty > 1 || l.discount_c > 0) && (
                <span className="meta">
                  {l.qty > 1 ? `${l.qty} × ${formatMAD(l.unit_c)}` : formatMAD(l.unit_c)}
                  {l.discount_c > 0 ? `, ${t("remise {amount}", { amount: formatMAD(l.discount_c) })}` : ""}
                </span>
              )}
            </div>
          </li>
        ))}
      </ol>
      <dl className="qtotals">
        {sum.fees > 0 && <div><dt>{t("Articles")}</dt><dd>{formatMAD(sum.items)}</dd></div>}
        {sum.fees > 0 && <div><dt>{t("Livraison et pose")}</dt><dd>{formatMAD(sum.fees)}</dd></div>}
        <div className="qtotal"><dt>{t("Total")}</dt><dd data-total={total ?? sum.total}>{formatMAD(total ?? sum.total)}</dd></div>
        {(deposit ?? (depositPct ? sum.deposit : 0)) > 0 && (
          <div><dt>{t("Acompte")}{depositPct ? ` (${depositPct} %)` : ""}</dt>
<dd>{formatMAD(deposit ?? sum.deposit)}</dd></div>
        )}
      </dl>
    </div>
  );
}
