"use client";

import { type FormEvent, useId, useRef } from "react";
import { proCopy } from "@/lib/proCopy";
import { requestCopy } from "@/lib/requestCopy";
import { BUDGETS, BUSINESSES, DEADLINES } from "@/lib/requests/brief";
import type { Locale } from "@/lib/site";
import { WaFollow } from "./ContactForm";
import { Building2, CalendarClock, Hash, Store, Wallet } from "lucide-react";
import { Consent, ContactFields, FieldBox, SentHeading, readContact } from "./request/RequestFields";
import { FilesField, useFiles } from "./request/Files";
import { useRequest } from "./request/useRequest";
import { useEarlyTaps } from "./useEarlyTaps";

/**
 * The professional project form: who, what kind of place, how many pieces,
 * when, what budget, and up to five files (plans, photos, cutting files).
 * Files go straight to storage on one-time links, then the request names them.
 */
/** `business` picks the type of establishment in advance: the clinic page opens on "clinic" (CON-120) */
export function ProForm({ email, lang, whatsapp = null, business = "" }: { email: string; lang: Locale; whatsapp?: string | null; business?: (typeof BUSINESSES)[number] | "" }) {
  const r = requestCopy[lang], c = proCopy[lang];
  const form = useRef<HTMLFormElement>(null);
  const { state, send, reset, bad } = useRequest(form);
  useEarlyTaps(form);
  const att = useFiles(lang);
  const businessId = useId();

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const who = readContact(f);
    const v = (k: string) => String(f.get(k) ?? "").trim();
    const brief = { business: v("business"), company: v("company"), pieces: v("pieces"), deadline: v("deadline") || null, budget: v("budget") || null };
    const mail = () => {
      const lines = [
        `${r.name} : ${who.name}`, who.phone && `${r.phone} : ${who.phone}`, who.email && `${r.email} : ${who.email}`,
        who.city && `${r.city} : ${who.city}`, brief.company && `${c.company} : ${brief.company}`,
        brief.business && `${c.business} : ${c.businesses[brief.business as keyof typeof c.businesses] ?? ""}`,
        brief.pieces && `${c.pieces} : ${brief.pieces}`,
      ].filter(Boolean);
      window.location.href = `mailto:${email}?subject=${encodeURIComponent(c.topic)}&body=${encodeURIComponent(`${lines.join("\n")}\n\n${v("message")}`)}`;
    };
    // files are sent only when the form looks complete, so a missing field does not leave them behind
    const looksComplete = who.name && (who.phone || who.email) && brief.business && v("message") && who.consent;
    send(
      { source: "pro", lang, ...who, topic: proCopy.fr.topic, message: v("message"), brief },
      mail,
      att.files.length && looksComplete ? att.upload : undefined,
    );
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
  const optional = <em className="field-optional"> ({r.optional})</em>;
  return (
    <form ref={form} data-early="" className="contact-form pro-form" onSubmit={submit} noValidate data-pro-form>
      <ContactFields c={r} bad={bad} />
      <div className="field-row">
        <label>
          <span>{c.company}{optional}</span>
          <FieldBox icon={Building2}><input name="company" autoComplete="organization" maxLength={120} /></FieldBox>
        </label>
        <label>
          <span>{c.business}</span>
          <FieldBox icon={Store} select>
            <select name="business" defaultValue={business} aria-invalid={bad("business") || undefined} aria-describedby={bad("business") ? businessId : undefined}>
              <option value="" disabled>{c.choose}</option>
              {BUSINESSES.map((k) => <option key={k} value={k}>{c.businesses[k]}</option>)}
            </select>
          </FieldBox>
          {bad("business") && <small id={businessId} className="form-error">{c.businessError}</small>}
        </label>
      </div>
      <div className="field-row field-row--3">
        <label>
          <span>{c.pieces}{optional}</span>
          <FieldBox icon={Hash}><input name="pieces" type="number" inputMode="numeric" min={1} max={10000} step={1} /></FieldBox>
        </label>
        <label>
          <span>{c.deadline}{optional}</span>
          <FieldBox icon={CalendarClock} select>
            <select name="deadline" defaultValue="">
              <option value="">{c.choose}</option>
              {DEADLINES.map((k) => <option key={k} value={k}>{c.deadlines[k]}</option>)}
            </select>
          </FieldBox>
        </label>
        <label>
          <span>{c.budget}{optional}</span>
          <FieldBox icon={Wallet} select>
            <select name="budget" defaultValue="">
              <option value="">{c.choose}</option>
              {BUDGETS.map((k) => <option key={k} value={k}>{c.budgets[k]}</option>)}
            </select>
          </FieldBox>
        </label>
      </div>
      <label>
        <span>{c.message}</span>
        <textarea
          name="message" rows={5} placeholder={c.messageHint}
          aria-invalid={bad("message") || undefined} aria-describedby={bad("message") ? "pro-message-error" : undefined}
        />
        {bad("message") && <small id="pro-message-error" className="form-error">{r.errors.message}</small>}
      </label>
      <FilesField att={att} lang={lang} busy={busy} />
      <Consent c={r} lang={lang} bad={bad} />
      {state.phase === "invalid" && (
        <p className="form-error" role="alert">
          {state.fields[0] === "business" ? c.businessError : r.errors[state.fields[0] as keyof typeof r.errors] ?? r.errors.name}
        </p>
      )}
      {state.phase === "error" && <p className="form-error" role="alert">{state.kind === "upload" ? c.uploadFailed : state.kind === "rate" ? r.rate : r.failed}</p>}
      <button className="btn btn--primary" type="submit" disabled={busy}>
        {state.phase === "uploading" ? c.uploading : state.phase === "sending" ? r.sending : r.send}
      </button>
      <p className="form-note">{r.note}</p>
    </form>
  );
}
