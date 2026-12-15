import { adminT } from "@/lib/admin/lang-server";
import Link from "next/link";
import { KIND_LABEL, type MaterialKind, type Unit, needsFor, qtyLabel, sumNeeds } from "@/lib/stock/bom";
import { variantLabel } from "@/lib/stock/form";
import { type StockRow, checkStock } from "@/lib/stock/purchase";
import type { Line } from "@/lib/quotes/lines";
import { supabaseServer } from "@/lib/supabase/server";

/** before quoting: whether the stock covers the mirrors in this quote, and the supplier delay if not */
export async function StockCheck({ lines }: { lines: Line[] }) {
  const t = await adminT();
  const needs = sumNeeds(lines.filter((l) => l.kind === "item").flatMap((l) => needsFor(l.design, l.qty)));
  if (!needs.length) return null;
  const sb = await supabaseServer();
  const { data, error } = await sb.from("material_list").select("kind, variant, name, unit, available, lead_days, supplier_name").eq("active", true);
  if (error) return null;
  const rows: StockRow[] = (data ?? []).map((r) => ({
    kind: r.kind!, variant: r.variant, name: r.name!, unit: r.unit as Unit, available: Number(r.available), lead_days: r.lead_days, supplier_name: r.supplier_name,
  }));
  if (!rows.length) return null; // stock not set up yet: nothing useful to say
  const c = checkStock(needs, rows);
  return (
    <section className="card stack-s" aria-labelledby="h-stock-check" data-stock-check={c.enough ? "ok" : "short"}>
      <div className="card-head">
        <h2 id="h-stock-check">{t("Stock")}</h2>
        <Link className="link" href="/admin/stock">{t("Voir le stock")}</Link>
      </div>
      {c.enough ? (
        <p><span className="pill pill-ok">{t("Stock suffisant")}</span> {t("pour tous les miroirs de ce devis.")}</p>
      ) : (
        <>
          <p><span className="pill pill-bad">{t("Il manque des matériaux")}</span></p>
          <ul className="po-lines" data-stock-gaps>
            {c.gaps.map((g) => {
              const what = g.material?.name ?? [KIND_LABEL[g.need.kind as MaterialKind], variantLabel
(g.need.kind, g.need.variant)].filter(Boolean).map((x) => t(x!)).join(" ");
              const unit = g.material?.unit ?? (g.need.kind === "glass" ? "m2" : g.need.kind === "frame" || g.need.kind === "led" ? "m" : "piece");
              return (
                <li key={`${g.need.kind}|${g.need.variant ?? ""}`}>
                  <span><strong>{what}</strong><span className="meta"> {g.material ? t("manque {qty}", { qty: qtyLabel(g.short, unit, t) }) : t("pas encore dans le stock")}</span></span>
                  <span className="num meta">{g.material?.lead_days != null ? t("{n} j", { n: g.material.lead_days }) : ""}</span>
                </li>
              );
            })}
          </ul>
          <p className="meta" data-stock-lead>
            {c.leadDays != null ? t("Comptez {n} jours de délai fournisseur en plus.", { n: c.leadDays }) : t("Délai fournisseur inconnu : renseignez-le dans Fournisseurs.")}
            {c.leadDays != null && c.unknown > 0 ? ` ${t.n(c.unknown, "{n} matériau sans délai connu.", "{n} matériaux sans délai connu.")}` : ""}

          </p>
        </>
      )}
    </section>
  );
}
