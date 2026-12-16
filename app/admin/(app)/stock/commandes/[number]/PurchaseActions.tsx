"use client";
import { useT } from "@/app/admin/Providers";
import { Mail, MessageCircle } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert } from "../../../../Alert";
import { PdfButtons } from "../../../quotes/PdfButtons";
import { cancelPurchase, sendPurchase } from "../actions";

/** send the PDF to the supplier, then mark it sent (manager) */
export function SendPanel({ number, draft, pdf, whatsapp, mail }: {
  number: string; draft: boolean; pdf: { href: string; name: string }; whatsapp: string | null; mail: string | null;
}) {
  const t = useT();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const markSent = () => start(async () => {
    const r = await sendPurchase(number);
    setError(r.error);
   
  });
  return (
    <section className="card stack" aria-labelledby="h-send" id="envoyer" data-send-panel>
      <h2 id="h-send">{draft ? t("Envoyer au fournisseur") : t("Renvoyer au fournisseur")}</h2>
      <p className="meta">{t("Joignez le PDF : il porte les prix. Le message ne donne que les quantités.")}</p>
      <PdfButtons href={pdf.href} name={pdf.name} onShared={draft ? markSent : undefined} />
      <div className="reply-bar">
        {whatsapp && <a className="btn btn-quiet" href={whatsapp} target="_blank" rel="noopener" data-send-whatsapp><MessageCircle aria-hidden="true" strokeWidth={1.75} />WhatsApp</a>}
        {mail && <a className="btn btn-quiet" href={mail} data-send-mail><Mail aria-hidden="true" strokeWidth={1.75} />E-mail</a>}
      </div>
      {draft && (
        <div className="row">
          <button type="button" className="btn btn-quiet" onClick={markSent} disabled={pending} data-mark-sent>{pending ? t("Enregistrement…") : t("Marquer comme envoyé")}</button>
        </div>
      )}
      {error && <Alert kind="bad">{t(error)}</Alert>}
    </section>
  );
}

export function CancelPurchase({ number }: { number: string }) {
  const t = useT();
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div className="stack-s" id="annuler" data-cancel>
      {!sure ? (
        <button type="button" className="btn btn-danger btn-small" onClick={() => setSure(true)} data-cancel-open>{t("Annuler le bon")}</button>
      ) : (
        <div className="panel stack-s">
          <p>{t("Le reste ne sera plus attendu. Ce qui est déjà reçu reste en stock.")}</p>
          <div className="row">
            <button type="button" className="btn btn-danger" disabled={pending} data-cancel-confirm
              onClick={() => start(async () => { const r = await cancelPurchase(number); setError(r.error); })}>
              {pending ? t("Annulation…") : t("Oui, annuler le bon")}
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setSure(false)}>{t("Garder le bon")}</button>
          </div>
        </div>
      )}
      {error && <Alert kind="bad">{t(error)}</Alert>}
    </div>
  );
}
