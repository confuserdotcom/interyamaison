import { Download } from "lucide-react";

/** a "CSV" link next to a section title */
export function Csv({ href, label }: { href: string; label: string }) {
  return (
    <a className="link csv-link" href={href} download data-csv={href}>
      <Download aria-hidden="true" className="inline-icon" />CSV<span className="sr-only"> : {label}</span>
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
export function Stat({ id, label, value, change, note }: { id: string; label: string; value: string; change?: number | null; note?: string }) {
  return (
    <div className="stat" data-stat={id}>
      <span className="label">{label}</span>
      <strong className="num stat-value">{value}</strong>
      {change != null && (
        <span className="meta" data-change={change}>
          {change > 0 ? "+" : change < 0 ? "−" : ""}{Math.abs(change)} % sur la période d&apos;avant
        </span>
      )}
      {note && <span className="meta">{note}</span>}
    </div>
  );
}
