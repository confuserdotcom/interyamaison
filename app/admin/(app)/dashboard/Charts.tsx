import { Download } from "lucide-react";

/** a "CSV" link next to a section title */
export function Csv({ href, label }: { href: string; label: string }) {
  return (
    <a className="link csv-link" href={href} download data-csv={href}>
      <Download aria-hidden="true" className="inline-icon" />CSV<span className="sr-only"> : {label}</span>
    </a>
  );
}

/**
 * One measure over time as columns (one series, one hue: the title names it). Each column
 * shows its value on hover or focus; the same figures sit in a table under "Voir les chiffres".
 */
export function Columns({ id, title, points, format }: {
  id: string; title: string; points: { label: string; value: number }[]; format: (n: number) => string;
}) {
  const max = Math.max(0, ...points.map((p) => p.value));
  const total = points.reduce((s, p) => s + p.value, 0);
  const dense = points.length > 14;
  return (
    <figure className="cols-chart" data-chart={id}>
      <figcaption>
        <span className="label">{title}</span>
        <strong className="num" data-chart-total>{format(total)}</strong>
      </figcaption>
      <div className={dense ? "cols dense" : "cols"} role="img" aria-label={`${title} : ${points.map((p) => `${p.label} ${format(p.value)}`).join(", ")}`}>
        {points.map((p) => (
          <span key={p.label} className="col" data-tip={`${p.label} : ${format(p.value)}`} data-value={p.value}>
            <span className="bar" style={{ height: max ? `${Math.max((p.value / max) * 100, p.value ? 3 : 0)}%` : 0 }} />
          </span>
        ))}
      </div>
      <div className="cols-axis" aria-hidden="true">
        <span>{points[0]?.label}</span>
        {points.length > 1 && <span>{points[points.length - 1].label}</span>}
      </div>
      <details className="chart-table">
        <summary>Voir les chiffres</summary>
        <table>
          <tbody>
            {points.map((p) => (
              <tr key={p.label}><th scope="row">{p.label}</th><td className="num">{format(p.value)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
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
