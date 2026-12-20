"use client";
import { Hash, Phone } from "lucide-react";
import { useActionState } from "react";
import { FieldBox } from "@/components/request/RequestFields";
import { type FindState, findOrder } from "@/app/[lang]/commande/retrouver/actions";
import { findWords } from "@/lib/shop/copy/find";
import type { Locale } from "@/lib/site";
import { WaLinked } from "./CartView";

/** a client who lost the link: the number and the phone open the order again (CON-297) */
export function FindOrder({ lang, whatsapp }: { lang: Locale; whatsapp: string | null }) {
  const c = findWords[lang];
  const [state, act, busy] = useActionState<FindState, FormData>(findOrder, null);
  return (
    <form action={act} className="contact-form" data-find-order key={state ? `${state.ref}|${state.phone}` : "new"}>
      <input type="hidden" name="lang" value={lang} />
      <label><span>{c.ref}</span><FieldBox icon={Hash}><input name="ref" required maxLength={40} autoComplete="off" autoCapitalize="characters" placeholder="INT-…" defaultValue={state?.ref} aria-describedby={state ? "find-error" : undefined} /></FieldBox></label>
      <label><span>{c.phone}</span><FieldBox icon={Phone}><input name="phone" type="tel" required maxLength={30} autoComplete="tel" defaultValue={state?.phone} aria-describedby={state ? "find-error" : undefined} /></FieldBox></label>
      {state && <p id="find-error" className="form-error" role="alert"><WaLinked text={c[state.error]} href={whatsapp} /></p>}
      <button className="btn btn--primary" disabled={busy}>{busy ? c.going : c.go}</button>
    </form>
  );
}
