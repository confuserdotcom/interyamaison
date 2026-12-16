import { Download } from "lucide-react";
import { adminT } from "@/lib/admin/lang-server";

/** a "CSV" link next to a section title */
export async function Csv({ href, label }: { href: string; label: string }) {
  const t = await adminT();
  return (
    <a className="link csv-link" href={href} download data-csv={href}>
      <Download aria-hidden="true" className="inline-icon" />CSV<span className="sr-only">{t(" : {label}", { label })}</span>
    </a>
  );
}

/** a ranked list as bars: magnitude in one hue, the number in ink beside it */
export function Bars({ rows, max: top }: { rows: { key: string; label: string; value: number; note?: string }[]; max?: number }) {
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

/** a headline figure, and how it moved since the period before */
export async function Stat({ id, label, value, change, note }: { id: string; label: string; value: string; change?: number | null; note?: string }) {
  const t = await adminT();
  return (
    <div className="stat" data-stat={id}>
      <span className="label">{label}</span>
      <strong className="num stat-value">{value}</strong>
      {change != null && (
        <span className="meta" data-change={change}>
          {t("{change} % sur la période d’avant", { change: `${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change)}` })}
        </span>
      )}
      {note && <span className="meta">{note}</span>}
    </div>
  );
}
