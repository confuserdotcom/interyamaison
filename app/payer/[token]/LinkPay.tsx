"use client";
import { useActionState, useEffect, useRef } from "react";
import { type LinkPayState, startLinkPay } from "./actions";

type Words = { label: string; going: string; next: string; gone: string; off: string };

/**
 * The Pay button of a payment link (CON-229). The page holds only the link's token: pressing Pay
 * asks the server for the signed CMI form, which carries the client's e-mail and phone, and posts
 * it to CMI straight away. Without JavaScript the form comes back with the page and a second press
 * sends it.
 */
export function LinkPay({ token, w }: { token: string; w: Words }) {
  const [state, ask, asking] = useActionState<LinkPayState, FormData>(startLinkPay, null);
  const cmi = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) cmi.current?.submit(); }, [state]);
  // Two keys, so the CMI form is a new <form> element. Reusing the asking form's element would
  // keep the hidden $ACTION_* inputs the server rendered into it, post them to CMI and break
  // the signature (CON-229).

  if (state?.ok) {
    return (
      <form key="cmi" ref={cmi} method="post" action={state.action} data-pay-form data-link-pay="ready">
        {Object.entries(state.fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <p className="pay-note" role="status">{w.going}</p>
        <button className="btn btn-big">{w.next}</button>
      </form>
    );
  }
  return (
    <form key="ask" action={ask} data-link-pay={state ? state.error : "idle"}>
      <input type="hidden" name="token" value={token} />
      <button className="btn btn-big" disabled={asking} aria-busy={asking}>{w.label}</button>
      {state && <p className="pay-status pay-status-bad" role="alert">{state.error === "off" ? w.off : w.gone}</p>}
    </form>
  );
}
