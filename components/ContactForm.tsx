"use client";

import { type FormEvent, useRef } from "react";
import Link from "@/components/site/Link";
import { proCopy } from "@/lib/proCopy";
import { findWords } from "@/lib/shop/copy/find";
import { requestCopy } from "@/lib/requestCopy";
import { siteMessage } from "@/lib/whatsapp/messages";
import type { Locale } from "@/lib/site";
import { Hash, MessageCircleQuestion } from "lucide-react";
import { Consent, ContactFields, FieldBox, SentHeading, readContact } from "./request/RequestFields";
import { FilesField, useFiles } from "./request/Files";
import { useRequest } from "./request/useRequest";
import { useEarlyTaps } from "./useEarlyTaps";

type Copy = {
  formH: string; order: string; orderHint: string; topic: string; topics: string[];
  message: string; messageHint: string; reply: string; replies: string[]; subject: string;
};

/** the reply options, in the order of `replies` */
const REPLY_BY = ["phone", "email"] as const;

/**
 * A problem with an order, or a question about one (CON-294): its number, what it is about, photos.
 * Sends the request straight to the atelier's inbox. On a site without the
 * database yet, or if sending fails, it writes the e-mail for the visitor.
 */
export function ContactForm({ c, email, lang, whatsapp = null }: { c: Copy; email: string; lang: Locale; whatsapp?: string | null }) {
  const r = requestCopy[lang];
  const form = useRef<HTMLFormElement>(null);
  const { state, send, reset, bad } = useRequest(form);
  useEarlyTaps(form);
  const att = useFiles(lang);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const who = readContact(f);
    const v = (k: string) => String(f.get(k) ?? "").trim();
    const replyBy = REPLY_BY[c.replies.indexOf(v("reply"))] ?? "phone";
    // the order number leads the message, so the team sees it first wherever the request is read
    const message = v("message") && v("order") ? `${c.order} : ${v("order")}\n\n${v("message")}` : v("message");
    const mail = () => {
      const head = [
        `${r.name} : ${who.name}`, who.phone && `${r.phone} : ${who.phone}`, who.email && `${r.email} : ${who.email}`,
        who.city && `${r.city} : ${who.city}`, `${c.topic} : ${v("topic")}`, `${c.reply} : ${v("reply")}`,
      ].filter(Boolean);
      window.location.href = `mailto:${email}?subject=${encodeURIComponent(`${c.subject} : ${v("topic")}`)}&body=${encodeURIComponent(`${head.join("\n")}\n\n${message}`)}`;
    };
    send({ source: "contact", lang, ...who, topic: v("topic"), message, replyBy }, mail,
      // files are sent only when the form looks complete, so a missing field does not leave them behind
      att.files.length && who.name && (who.phone || who.email) && message && who.consent ? att.upload : undefined);
  };

  if (state.phase === "sent") {
    return (
      <div className="contact-form request-sent" role="status" data-request-sent={state.number ?? ""}>
        <SentHeading>{r.sentH}</SentHeading>
        <p className="lede">{r.sent(state.number)}</p>
        <WaFollow whatsapp={whatsapp} number={state.number} lang={lang} />
        <button type="button" className="btn btn--secondary" onClick={() => { att.clear(); reset(); }}>{r.again}</button>
      </div>
    );
  }

  const busy = state.phase === "sending" || state.phase === "uploading";
  return (
    <form ref={form} data-early="" className="contact-form" onSubmit={submit} noValidate>
      <h2>{c.formH}</h2>
      <p><Link className="link link--tap" href={`/${lang}/commande/retrouver`}>{findWords[lang].link}</Link></p>
      <ContactFields c={r} bad={bad} city="Oujda" />
      <label>
        <span>{c.order}<em className="field-optional"> ({r.optional})</em></span>
        <FieldBox icon={Hash}><input name="order" maxLength={40} autoComplete="off" placeholder={c.orderHint} /></FieldBox>
      </label>
      <label>
        <span>{c.topic}</span>
        <FieldBox icon={MessageCircleQuestion} select>
          <select name="topic" defaultValue={c.topics[0]}>
            {c.topics.map((x) => <option key={x}>{x}</option>)}
          </select>
        </FieldBox>
      </label>
      <label>
        <span>{c.message}</span>
        <textarea
          name="message" rows={6} placeholder={c.messageHint}
          aria-invalid={bad("message") || undefined} aria-describedby={bad("message") ? "contact-message-error" : undefined}
        />
        {bad("message") && <small id="contact-message-error" className="form-error">{r.errors.message}</small>}
      </label>
      <FilesField att={att} lang={lang} busy={busy} />
      <fieldset className="field-choice">
        <legend>{c.reply}</legend>
        {c.replies.map((x, i) => (
          <label key={x}><input type="radio" name="reply" value={x} defaultChecked={i === 0} /> {x}</label>
        ))}
      </fieldset>
      <Consent c={r} lang={lang} bad={bad} />
      {state.phase === "invalid" && <p id="contact-error" className="form-error" role="alert">{r.errors[state.fields[0] as keyof typeof r.errors] ?? r.errors.name}</p>}
      {state.phase === "error" && <p className="form-error" role="alert">{state.kind === "upload" ? proCopy[lang].uploadFailed : state.kind === "rate" ? r.rate : r.failed}</p>}
      <button className="btn btn--primary" type="submit" disabled={busy}>
        {state.phase === "uploading" ? proCopy[lang].uploading : busy ? r.sending : r.send}
      </button>
      <p className="form-note">{r.note}</p>
    </form>
  );
}

/** after a request: the client opens WhatsApp with its number ready, which opens the free 24 h window */
export function WaFollow({ whatsapp, number, lang }: { whatsapp: string | null; number: string | null; lang: Locale }) {
  if (!whatsapp || !number) return null;
  const r = requestCopy[lang];
  return (
    <div className="wa-follow">
      <a className="btn btn--primary" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(siteMessage({ lang, number }))}`} target="_blank" rel="noopener" data-wa-follow>{r.waFollow}</a>
      <p>{r.waFollowNote}</p>
    </div>
  );
}
