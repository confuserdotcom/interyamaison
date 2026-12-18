import { adminT } from "@/lib/admin/lang-server";
import { formatDateTime } from "@/lib/admin/time";
import { formatMAD } from "@/lib/money";
import { receiptLinks } from "@/lib/server/privileged/receipts";
import { DecideReceipt } from "./DecideReceipt";

export type ReceiptRow = { id: string; path: string; mime: string; expected_c: number; status: string; reason: string | null; created_at: string; decided_at: string | null };

/**
 * The receipts a client sent (CON-298), newest first. A receipt proves nothing by itself: it can be
 * edited or used twice, so the card says to look at the account, then a person confirms or refuses.
 */
export async function ReceiptsCard({ rows, leftC, canDecide, today }: { rows: ReceiptRow[]; leftC: number; canDecide: boolean; today: string }) {
  if (!rows.length) return null;
  const t = await adminT();
  const links = await receiptLinks(rows.map((r) => r.path));
  return (
    <section className="card stack" aria-labelledby="receipts-title" id="recus" data-receipts={rows.length}>
      <h2 id="receipts-title">{t("Reçus envoyés par le client")}</h2>
      <ul className="req-files">
        {rows.map((r) => {
          const src = links.get(r.path);
          const picture = src && r.mime !== "application/pdf" && r.mime !== "image/heic";
          return (
            <li key={r.id} className="req-file" data-receipt={r.status}>
              <div className="req-file__pic">
                {picture
                  // eslint-disable-next-line @next/next/no-img-element -- a signed link to a private file
                  ? <a href={src} target="_blank" rel="noopener noreferrer"><img src={src} alt={t("Reçu du {date}", { date: formatDateTime(r.created_at) })} /></a>
                  : <span className="req-file__kind">{r.mime === "application/pdf" ? "PDF" : "HEIC"}</span>}
              </div>
              <div className="req-file__body">
                <p><strong>{t("Montant attendu : {amount}", { amount: formatMAD(r.expected_c) })}</strong></p>
                <p className="meta">{t("Envoyé le {date}", { date: formatDateTime(r.created_at) })}</p>
                {src && <p><a className="link" href={src} target="_blank" rel="noopener noreferrer">{t("Ouvrir le reçu")}</a></p>}
                {r.status === "confirmed" && <p><span className="pill pill-ok">{t("Paiement confirmé")}</span></p>}
                {r.status === "refused" && <p><span className="pill pill-bad">{t("Refusé")}</span> {r.reason}</p>}
                {r.status === "waiting" && (canDecide
                  ? <DecideReceipt id={r.id} suggestedC={Math.min(r.expected_c, leftC)} today={today} />
                  : <p className="pill pill-brass">{t("À vérifier")}</p>)}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
