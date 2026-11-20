"use client";

import { type FormEvent, useRef } from "react";
import { requestCopy } from "@/lib/requestCopy";
import { siteMessage } from "@/lib/whatsapp/messages";
import type { Locale } from "@/lib/site";
import { Consent, ContactFields, SentHeading, readContact } from "./request/RequestFields";
import { useRequest } from "./request/useRequest";

type Copy = {
  formH: string; topic: string; topics: string[];
  message: string; messageHint: string; reply: string; replies: string[]; subject: string;
};

/** the reply options, in the order of `replies` */
const REPLY_BY = ["phone", "email"] as const;

/**
 * Sends the request straight to the atelier's inbox. On a site without the
 * database yet, or if sending fails, it writes the e-mail for the visitor.
 */
export function ContactForm({ c, email, lang, whatsapp = null }: { c: Copy; email: string; lang: Locale; whatsapp?: string | null }) {
  const r = requestCopy[lang];
  const form = useRef<HTMLFormElement>(null);
  const { state, send, reset, bad } = useRequest(form);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const who = readContact(f);
    const v = (k: string) => String(f.get(k) ?? "").trim();
    const replyBy = REPLY_BY[c.replies.indexOf(v("reply"))] ?? "phone";
    const mail = () => {
      const head = [
        `${r.name} : ${who.name}`, who.phone && `${r.phone} : ${who.phone}`, who.email && `${r.email} : ${who.email}`,
        who.city && `${r.city} : ${who.city}`, `${c.topic} : ${v("topic")}`, `${c.reply} : ${v("reply")}`,
      ].filter(Boolean);
      window.location.href = `mailto:${email}?subject=${encodeURIComponent(`${c.subject} : ${v("topic")}`)}&body=${encodeURIComponent(`${head.join("\n")}\n\n${v("message")}`)}`;
    };
    send({ source: "contact", lang, ...who, topic: v("topic"), message: v("message"), replyBy }, mail);
  };

  if (state.phase === "sent") {
    return (
      <div className="contact-form card tint-0 request-sent" role="status" data-request-sent={state.number ?? ""}>
        <SentHeading>{r.sentH}</SentHeading>
        <p className="lede">{r.sent(state.number)}</p>
        <WaFollow whatsapp={whatsapp} number={state.number} lang={lang} />
        <button type="button" className="btn btn-line" onClick={reset}>{r.again}</button>
      </div>
    );
  }

  return (
    <form ref={form} className="contact-form card tint-0" onSubmit={submit} noValidate>
      <h2>{c.formH}</h2>
      <ContactFields c={r} bad={bad} city="Oujda" />
      <label>
        <span>{c.topic}</span>
        <select name="topic" defaultValue={c.topics[0]}>
          {c.topics.map((x) => <option key={x}>{x}</option>)}
        </select>
      </label>
      <label>
        <span>{c.message}</span>
        <textarea
          name="message" rows={6} placeholder={c.messageHint}
          aria-invalid={bad("message") || undefined} aria-describedby={bad("message") ? "contact-message-error" : undefined}
        />
        {bad("message") && <small id="contact-message-error" className="form-error">{r.errors.message}</small>}
      </label>
      <fieldset className="field-choice">
        <legend>{c.reply}</legend>
        {c.replies.map((x, i) => (
          <label key={x}><input type="radio" name="reply" value={x} defaultChecked={i === 0} /> {x}</label>
        ))}
      </fieldset>
      <Consent c={r} lang={lang} bad={bad} />
      {state.phase === "invalid" && <p id="contact-error" className="form-error" role="alert">{r.errors[state.fields[0] as keyof typeof r.errors] ?? r.errors.name}</p>}
      {state.phase === "error" && <p className="form-error" role="alert">{state.kind === "rate" ? r.rate : r.failed}</p>}
      <button className="btn btn-big" type="submit" disabled={state.phase === "sending"}>
        {state.phase === "sending" ? r.sending : r.send}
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
      <a className="btn" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(siteMessage({ lang, number }))}`} target="_blank" rel="noopener" data-wa-follow>{r.waFollow}</a>
      <p>{r.waFollowNote}</p>
    </div>
  );
}
