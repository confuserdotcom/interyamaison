"use client";
import { useActionState, useEffect, useRef } from "react";
import { type CardPayState, startCardPay } from "@/app/[lang]/commande/[ref]/actions";
import { payInfoWords } from "@/lib/shop/copy/payInfo";
import type { Locale } from "@/lib/site";

/**
 * The card Pay button (CON-213). The page holds only the order number: pressing Pay asks the
 * server for the signed CMI form, which carries the client's e-mail and phone, and posts it to
 * CMI straight away. Without JavaScript the form comes back with the page and a second press
 * sends it.
 */
export function CardPay({ lang, refId, label }: { lang: Locale; refId: string; label: string }) {
  const pi = payInfoWords[lang];
  const [state, ask, asking] = useActionState<CardPayState, FormData>(startCardPay, null);
  const cmi = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) cmi.current?.submit(); }, [state]);
  // Two keys, so the CMI form is a new <form> element. Reusing the asking form's element would
  // keep the hidden $ACTION_* inputs the server rendered into it, post them to CMI and break
  // the signature (CON-229).

  if (state?.ok) {
    return (
      <form key="cmi" ref={cmi} method="post" action={state.action} className="card-pay" data-card-pay="ready">
        {Object.entries(state.fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <p className="done-note" role="status">{pi.cardGoing}</p>
        <button className="btn btn--primary">{pi.cardContinue}</button>
      </form>
    );
  }
  return (
    <form key="ask" action={ask} className="card-pay" data-card-pay={state ? state.error : "idle"}>
      <input type="hidden" name="ref" value={refId} />
      <input type="hidden" name="lang" value={lang} />
      <button className="btn btn--primary" disabled={asking} aria-busy={asking}>{label}</button>
      {state && <p className="form-error" role="alert">{pi.cardError[state.error]}</p>}
    </form>
  );
}
