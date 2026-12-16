import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { adminT } from "@/lib/admin/lang-server";
import type { Figure } from "@/lib/dashboard/tabs";

/** one card of a tab, named by its title; a chart draws its own title, beside its legend */
export function Panel({ id, title, children }: { id: string; title?: string; children: ReactNode }) {
  return (
    <section className="card dash-panel" aria-labelledby={`d-${id}`} data-section={id}>
      {title && <h2 id={`d-${id}`}>{title}</h2>}
      {children}
    </section>
  );
}

/** a ranked list as bars: magnitude in one hue, the number in ink beside it */
export function Bars({ rows, max: top }: { rows: { key: string; label: string; value: number; note?: ReactNode }[]; max?: number }) {
  const max = top ?? Math.max(0, ...rows.map((r) => r.value));
  return (
    <ul className="hbars">
      {rows.map((r) => (
        <li key={r.key} data-bar={r.key}>
          <span className="hbar-label">{r.label}{r.note && <span className="meta"> {r.note}</span>}</span>
          <span className="hbar-track" aria-hidden="true"><span className="hbar" style={{ width: max ? `${(r.value / max) * 100}%` : 0 }} /></span>
          <strong className="num">{r.value}</strong>
        </li>
      ))}
    </ul>
  );
}

/** one of the six figures on top: how it moved since the period before, and the list behind it on a click */
export async function FigureTile({ f }: { f: Figure }) {
  const t = await adminT();
  const c = f.change;
  return (
    <li>
      <Link className="stat stat-link" href={f.href} data-stat={f.id}>
        <span className="label">{f.label}</span>
        <strong className="num stat-value">{f.value}</strong>
        <span className="meta">
          {c != null && <span data-change={c}>{`${c > 0 ? "+" : c < 0 ? "−" : ""}${Math.abs(c)} %`}<span className="sr-only"> {t("sur la période d’avant")}</span></span>}
          {c != null && f.note && " · "}
          {f.note}
          {c == null && !f.note && t("rien à comparer")}
        </span>
        <ArrowUpRight aria-hidden="true" className="stat-go" />
        <span className="sr-only">, {f.opens}</span>
      </Link>
    </li>
  );
}

/** a figure inside a tab */
export function Stat({ id, label, value, note }: { id: string; label: string; value: string; note?: string }) {
  return (
    <div className="stat" data-stat={id}>
      <span className="label">{label}</span>
      <strong className="num stat-value">{value}</strong>
      {note && <span className="meta">{note}</span>}
    </div>
  );
}
