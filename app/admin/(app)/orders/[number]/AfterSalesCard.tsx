import Link from "next/link";
import { CASE_KIND, CASE_STATUS, type CaseKind, type CaseStatus, casePill, covered, warrantyEnd } from "@/lib/aftersales/labels";
import { formatDay } from "@/lib/admin/time";
import { OpenCase } from "../../sav/CaseForms";

/** after a delivery: the warranty's end, the cases already opened, and a way to open one */
export function AfterSalesCard({ orderId, deliveredOn, today, cases }: {
  orderId: string; deliveredOn: string; today: string; cases: { number: string; kind: CaseKind; status: CaseStatus; at: string }[];
}) {
  const until = warrantyEnd(deliveredOn);
  const ok = covered(until, today);
  return (
    <section className="card stack" aria-labelledby="h-sav" data-sav={cases.length}>
      <div className="card-head">
        <h2 id="h-sav">Service après-vente</h2>
        <span className={ok ? "pill pill-ok" : "pill"} data-order-warranty={until}>{ok ? `Garantie jusqu'au ${formatDay(until)}` : `Garantie finie le ${formatDay(until)}`}</span>
      </div>
      {cases.length > 0 && (
        <ul className="list">
          {cases.map((k) => (
            <li key={k.number} className="row">
              <Link className="link" href={`/admin/sav/${k.number}`}>{k.number}</Link>
              <span className={casePill(k.status)}>{CASE_STATUS[k.status]}</span>
              <span className="meta">{CASE_KIND[k.kind]}, {formatDay(k.at.slice(0, 10))}</span>
            </li>
          ))}
        </ul>
      )}
      <OpenCase orderId={orderId} />
    </section>
  );
}
