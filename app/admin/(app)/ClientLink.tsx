"use client";
import { useT } from "@/app/admin/Providers";
import { Copy, ExternalLink, MessageCircle } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { formatDateTime } from "@/lib/admin/time";
import { Alert } from "../Alert";
import { extendClientLink, type LinkActState, resetClientLink } from "./linkActions";
import { logOrderReply } from "./orders/actions";

const start: LinkActState = { seq: 0 };

/**
 * The client's private link: to copy, to open as the client sees it, and (on an
 * order) to send on WhatsApp with where the order stands. The manager can keep a
 * delivered client's link open longer, or replace a link that went astray.
 */
export function ClientLink({ link, path, manager, whatsapp, orderId }: {
  /** expired: worked out by the server, at the time the page was made */
  link: { id: string; url: string; expires_at: string | null; expired: boolean };
  /** the admin page this card sits on */
  path: string;
  manager: boolean;
  /** wa.me link with the message written in, or null */
  whatsapp?: string | null;
  /** the order the WhatsApp tap is noted on */
  orderId?: string;
}) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string>();
  const [, run] = useTransition();
  const expired = link.expired;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      setError(t("Le lien n'a pas pu être copié : sélectionnez-le à la main."));
    }
  };
  return (
    <section className="card stack" aria-labelledby="h-link" data-client-link>
      <h2 id="h-link">{t("Lien de suivi du client")}</h2>
      <p className="meta">
        {t("Le client y voit les étapes, le devis (avec le bouton pour l'accepter), ce qui est payé et ce qui reste. Ni noms de l'équipe, ni notes.")}{" "}
        {link.expires_at ? (expired ? t("Ce lien ne marche plus depuis le {date}.", { date: formatDateTime(link.expires_at) }) : t("Il marche jusqu'au {date}.", { date: formatDateTime(link.expires_at) })) : t("Il marche jusqu'à 90 jours après la livraison.")}
      </p>
      <input className="paylink-url" readOnly value={link.url} aria-label={t("Lien de suivi")} onFocus={(e) => e.currentTarget.select()} data-client-link-url />
      <div className="reply-bar link-bar">
        {whatsapp && (
          <a className="btn btn-wa" href={whatsapp} target="_blank" rel="noopener" data-client-link-send
            onClick={() => orderId && run(async () => setError((await logOrderReply(orderId, "whatsapp", "Lien de suivi envoyé")).error))}>
            <MessageCircle aria-hidden="true" strokeWidth={1.75} />{t("Envoyer sur WhatsApp")}
          </a>
        )}
        <button type="button" className="btn btn-quiet" onClick={copy} data-client-link-copy>
          <Copy aria-hidden="true" strokeWidth={1.75} />{copied ? t("Copié") : t("Copier le lien")}
        </button>
        <a className="btn btn-quiet" href={link.url} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden="true" strokeWidth={1.75} />{t("Voir comme le client")}</a>
      </div>
      {error && <Alert kind="bad">{t(error)}</Alert>}

      {manager && <ManagerLink link={link} path={path} />}
    </section>
  );
}

function ManagerLink({ link, path }: { link: { id: string; expires_at: string | null }; path: string }) {
  const t = useT();
  const [ext, extend, extending] = useActionState(extendClientLink, start);
  const [rst, reset, resetting] = useActionState(resetClientLink, start);
  const [sure, setSure] = useState(false);
  return (
    <div className="stack">
      <div className="row">
        {link.expires_at && (
          <form action={extend}>
            <input type="hidden" name="link" value={link.id} />
            <input type="hidden" name="path" value={path} />
            <button className="btn btn-quiet" disabled={extending} data-client-link-extend>{t("Prolonger de 90 jours")}</button>
          </form>
        )}
        {!sure ? (
          <button type="button" className="btn btn-quiet" onClick={() => setSure(true)} data-client-link-reset>{t("Remplacer le lien")}</button>
        ) : (
          <form action={reset} className="row">
            <input type="hidden" name="link" value={link.id} />
            <input type="hidden" name="path" value={path} />
            <span className="meta">{t("L'ancien lien cessera de marcher.")}</span>
            <button className="btn btn-quiet" disabled={resetting} data-client-link-reset-go>{t("Oui, remplacer")}</button>
            <button type="button" className="btn btn-quiet" onClick={() => setSure(false)}>{t("Annuler")}</button>
          </form>
        )}
      </div>
      {ext.ok && <Alert kind="ok">{t(ext.ok)}</Alert>}
      {ext.error && <Alert kind="bad">{t(ext.error)}</Alert>}
      {rst.ok && <Alert kind="ok">{t(rst.ok)}</Alert>}
      {rst.error && <Alert kind="bad">{t(rst.error)}</Alert>}
    </div>
  );
}
