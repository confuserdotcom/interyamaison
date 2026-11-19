"use client";
import { Copy, CreditCard, MessageCircle, X } from "lucide-react";
import { useActionState, useCallback, useEffect, useState, useTransition } from "react";
import { formatDateTime } from "@/lib/admin/time";
import { formatMAD, toInput } from "@/lib/money";
import { PAY_KIND } from "@/lib/quotes/labels";
import { payLinkMessage } from "@/lib/quotes/message";
import { Alert } from "../../../Alert";
import { type ActState, type LinkState, cancelPayLink, createPayLink, logOrderReply } from "../actions";

export type OpenLink = { id: string; url: string; kind: string; amount_c: number; expires_at: string };
type Msg = { lang: string; client: string; atelier: string; number: string };

/**
 * Card payment by a link (CMI): the link to send, and a new one for the deposit,
 * the balance or another amount. Off, it says what the atelier still needs.
 */
export function PayLinks({ id, on, left, depositLeft, link, phone, msg }: {
  id: string; on: boolean; left: number; depositLeft: number; link: OpenLink | null;
  /** the client's WhatsApp number in digits, or null */
  phone: string | null;
  msg: Msg;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (left <= 0) return null;
  if (!on) {
    return <p className="meta" data-paylink-off>Paiement par carte en ligne : pas encore branché. Il faut d&apos;abord le compte marchand CMI de l&apos;atelier.</p>;
  }
  return (
    <div className="stack" data-paylinks>
      {link && <LinkToSend id={id} link={link} phone={phone} msg={msg} />}
      <div className="row">
        <button type="button" className="btn btn-quiet" data-paylink aria-expanded={open} onClick={() => setOpen(!open)}>
          <CreditCard aria-hidden="true" strokeWidth={1.75} />{link ? "Faire un autre lien de paiement" : "Lien de paiement par carte"}
        </button>
      </div>
      {open && <NewLink id={id} left={left} depositLeft={depositLeft} onDone={close} hasOpen={!!link} />}
    </div>
  );
}

function SendButtons({ id, url, kind, amount, phone, msg }: { id: string; url: string; kind: string; amount: number; phone: string | null; msg: Msg }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string>();
  const [, run] = useTransition();
  const text = payLinkMessage({ ...msg, amount, kind, url });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError("Le lien n'a pas pu être copié : sélectionnez-le à la main.");
    }
  };
  return (
    <>
      <input className="paylink-url" readOnly value={url} aria-label="Lien de paiement" onFocus={(e) => e.currentTarget.select()} data-paylink-url />
      <div className="reply-bar">
        {phone && (
          <a className="btn btn-wa" href={`https://wa.me/${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener" data-paylink-send
            onClick={() => run(async () => setError((await logOrderReply(id, "whatsapp", `Lien de paiement par carte : ${formatMAD(amount)}`)).error))}>
            <MessageCircle aria-hidden="true" strokeWidth={1.75} />Envoyer sur WhatsApp
          </a>
        )}
        <button type="button" className="btn btn-quiet" onClick={copy} data-paylink-copy>
          <Copy aria-hidden="true" strokeWidth={1.75} />{copied ? "Copié" : "Copier le lien"}
        </button>
      </div>
      {error && <Alert kind="bad">{error}</Alert>}
    </>
  );
}

function LinkToSend({ id, link, phone, msg }: { id: string; link: OpenLink; phone: string | null; msg: Msg }) {
  const [state, act, busy] = useActionState<ActState, FormData>(cancelPayLink, { seq: 0 });
  return (
    <div className="panel stack" data-paylink-open={link.amount_c}>
      <p>
        <strong>Lien de paiement ouvert : {formatMAD(link.amount_c)}</strong> <span className="meta">({PAY_KIND[link.kind as keyof typeof PAY_KIND].toLowerCase()}), valable jusqu&apos;au {formatDateTime(link.expires_at)}.</span>
      </p>
      <SendButtons id={id} url={link.url} kind={link.kind} amount={link.amount_c} phone={phone} msg={msg} />
      <form action={act} className="row">
        <input type="hidden" name="link" value={link.id} />
        <input type="hidden" name="seq" value={state.seq} />
        <button className="btn btn-quiet btn-small" disabled={busy} data-paylink-cancel><X aria-hidden="true" strokeWidth={1.75} />{busy ? "Annulation…" : "Annuler ce lien"}</button>
      </form>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
    </div>
  );
}

function NewLink({ id, left, depositLeft, onDone, hasOpen }: { id: string; left: number; depositLeft: number; onDone: () => void; hasOpen: boolean }) {
  const [state, act, busy] = useActionState<LinkState, FormData>(createPayLink, { seq: 0 });
  const [kind, setKind] = useState(depositLeft > 0 ? "deposit" : "balance");
  const [amount, setAmount] = useState(toInput(depositLeft > 0 ? depositLeft : left));
  const pick = (k: string) => {
    setKind(k);
    setAmount(toInput(k === "deposit" ? depositLeft || left : left));
  };
  // the new link shows above, in place of the old one, once the page reloads
  useEffect(() => { if (state.url) onDone(); }, [state, onDone]);
  return (
    <form action={act} className="panel stack" data-paylink-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="seq" value={state.seq} />
      <fieldset className="stack-s">
        <legend>Pour quoi ?</legend>
        <div className="choices">
          {(["deposit", "balance", "other"] as const).filter((k) => k !== "deposit" || depositLeft > 0).map((k) => (
            <label key={k} className="choice">
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => pick(k)} />
              <span>{PAY_KIND[k]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid-2">
        <label className="field">
          <span>Montant (MAD)</span>
          <input name="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          <small className="meta">Reste à payer : {formatMAD(left)}</small>
        </label>
        <label className="field">
          <span>Valable</span>
          <select name="days" defaultValue="7">
            <option value="3">3 jours</option>
            <option value="7">7 jours</option>
            <option value="14">14 jours</option>
          </select>
        </label>
      </div>
      {hasOpen && <p className="meta">Le lien déjà ouvert sera annulé : le client n&apos;en aura qu&apos;un.</p>}
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn" disabled={busy}>{busy ? "Création…" : "Créer le lien"}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>Annuler</button>
      </div>
    </form>
  );
}
