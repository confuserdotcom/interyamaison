import type { T } from "@/lib/admin/i18n";
import { type Dashboard, hours } from "@/lib/dashboard/report";

type Rows = Dashboard["staff"];

function Table({ rows, t }: { rows: Rows; t: T }) {
  return (
    <div className="table-wrap">
      <table className="dash-table">
        <thead><tr><th scope="col">{t("Nom")}</th><th scope="col" className="num">{t("Réponses")}</th><th scope="col" className="num">{t("Premières")}</th><th scope="col" className="num">{t("Délai moyen")}</th></tr></thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id} data-staff-row={x.id}>
              <th scope="row">{x.name}</th>
              <td className="num">{x.replies}</td>
              <td className="num">{x.first}</td>
              <td className="num">{hours(x.reply_h, t)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Who answered, the busiest first. The first `shown` people are in view and the others open below:
 * the table grew with the team, and pushed the tab past one screen (CON-436).
 */
export function StaffTable({ staff, shown, t }: { staff: Rows; shown: number; t: T }) {
  const rest = staff.slice(shown);
  return (
    <div data-staff>
      <Table rows={staff.slice(0, shown)} t={t} />
      {rest.length > 0 && (
        <details className="chart-table" data-staff-rest>
          <summary>{t.n(rest.length, "Voir {n} autre personne", "Voir {n} autres personnes")}</summary>
          <Table rows={rest} t={t} />
        </details>
      )}
    </div>
  );
}
