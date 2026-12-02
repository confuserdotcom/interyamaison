"use client";

import { type FormEvent, useId, useRef, useState } from "react";
import { prepareUploads } from "@/app/actions/request";
import { proCopy } from "@/lib/proCopy";
import { requestCopy } from "@/lib/requestCopy";
import { ACCEPT, MAX_BYTES, MAX_FILES, extOf } from "@/lib/requests/files";
import { BUDGETS, BUSINESSES, DEADLINES } from "@/lib/requests/brief";
import type { UploadedFile } from "@/lib/requests/parse";
import type { Locale } from "@/lib/site";
import { WaFollow } from "./ContactForm";
import { Consent, ContactFields, SentHeading, readContact } from "./request/RequestFields";
import { useRequest } from "./request/useRequest";

const size = (n: number, lang: Locale) => {
  const [k, m] = lang === "fr" ? ["Ko", "Mo"] : ["KB", "MB"];
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} ${k}` : `${(n / 1024 / 1024).toFixed(1)} ${m}`;
};

/**
 * The professional project form: who, what kind of place, how many pieces,
 * when, what budget, and up to five files (plans, photos, cutting files).
 * Files go straight to storage on one-time links, then the request names them.
 */
export function ProForm({ email, lang, whatsapp = null }: { email: string; lang: Locale; whatsapp?: string | null }) {
  const r = requestCopy[lang], c = proCopy[lang];
  const form = useRef<HTMLFormElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const { state, send, reset, bad } = useRequest(form);
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  // files already sent for this list: a second try (a typo in the phone) does not send them again
  const sent = useRef<{ key: string; files: UploadedFile[] } | null>(null);
  const ids = { files: useId(), filesHint: useId(), fileError: useId(), business: useId() };

  const add = (picked: FileList | null) => {
    if (!picked?.length) return;
    const next = [...files];
    let err: string | null = null;
    for (const f of Array.from(picked)) {
      if (!extOf(f.name)) { err = c.fileErrors.type(f.name); continue; }
      if (f.size > MAX_BYTES || f.size === 0) { err = c.fileErrors.size(f.name); continue; }
      if (next.length >= MAX_FILES) { err = c.fileErrors.count; break; }
      if (!next.some((x) => x.name === f.name && x.size === f.size)) next.push(f);
    }
    setFiles(next);
    setFileError(err);
    if (picker.current) picker.current.value = "";
  };
  const removeAt = (i: number) => { setFiles(files.filter((_, j) => j !== i)); setFileError(null); };

  const upload = async (): Promise<{ files: UploadedFile[] } | null> => {
    const key = files.map((f) => `${f.name}:${f.size}:${f.lastModified}`).join("|");
    if (sent.current?.key === key) return { files: sent.current.files };
    const prep = await prepareUploads(files.map((f) => ({ name: f.name, size: f.size })));
    if (!prep.ok) return null;
    const ok = await Promise.all(prep.slots.map((s, i) =>
      fetch(s.url, { method: "PUT", body: files[i], headers: { "content-type": s.mime } }).then((x) => x.ok, () => false)));
    if (ok.some((x) => !x)) return null;
    const out = prep.slots.map((s, i) => ({ path: s.path, name: files[i].name }));
    sent.current = { key, files: out };
    return { files: out };
  };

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
      files.length && looksComplete ? upload : undefined,
    );
  };

  if (state.phase === "sent") {
    return (
      <div className="contact-form request-sent" role="status" data-request-sent={state.number ?? ""}>
        <SentHeading>{r.sentH}</SentHeading>
        <p className="lede">{r.sent(state.number)}</p>
        <WaFollow whatsapp={whatsapp} number={state.number} lang={lang} />
        <button type="button" className="btn btn--secondary" onClick={() => { setFiles([]); sent.current = null; reset(); }}>{r.again}</button>
      </div>
    );
  }

  const busy = state.phase === "sending" || state.phase === "uploading";
  const optional = <em className="field-optional"> ({r.optional})</em>;
  return (
    <form ref={form} className="contact-form pro-form" onSubmit={submit} noValidate data-pro-form>
      <ContactFields c={r} bad={bad} />
      <div className="field-row">
        <label>
          <span>{c.company}{optional}</span>
          <input name="company" autoComplete="organization" maxLength={120} />
        </label>
        <label>
          <span>{c.business}</span>
          <select name="business" defaultValue="" aria-invalid={bad("business") || undefined} aria-describedby={bad("business") ? ids.business : undefined}>
            <option value="" disabled>{c.choose}</option>
            {BUSINESSES.map((k) => <option key={k} value={k}>{c.businesses[k]}</option>)}
          </select>
          {bad("business") && <small id={ids.business} className="form-error">{c.businessError}</small>}
        </label>
      </div>
      <div className="field-row field-row--3">
        <label>
          <span>{c.pieces}{optional}</span>
          <input name="pieces" type="number" inputMode="numeric" min={1} max={10000} step={1} />
        </label>
        <label>
          <span>{c.deadline}{optional}</span>
          <select name="deadline" defaultValue="">
            <option value="">{c.choose}</option>
            {DEADLINES.map((k) => <option key={k} value={k}>{c.deadlines[k]}</option>)}
          </select>
        </label>
        <label>
          <span>{c.budget}{optional}</span>
          <select name="budget" defaultValue="">
            <option value="">{c.choose}</option>
            {BUDGETS.map((k) => <option key={k} value={k}>{c.budgets[k]}</option>)}
          </select>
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
      <div className="field-files" role="group" aria-labelledby={ids.files}>
        <span id={ids.files} className="field-files__label">{c.files}{optional}</span>
        <small id={ids.filesHint} className="field-hint">{c.filesHint}</small>
        {files.length > 0 && (
          <ul className="file-list" data-file-list>
            {files.map((f, i) => (
              <li key={`${f.name}-${f.size}`}>
                <span className="file-list__name">{f.name}</span>
                <span className="file-list__size">{size(f.size, lang)}</span>
                <button type="button" className="file-list__remove" onClick={() => removeAt(i)} aria-label={c.remove(f.name)} disabled={busy}>×</button>
              </li>
            ))}
          </ul>
        )}
        {files.length < MAX_FILES && (
          <label className="btn btn--secondary file-add">
            {c.addFiles}
            <input
              ref={picker} type="file" name="files" multiple accept={ACCEPT} className="file-add__input" disabled={busy}
              aria-describedby={[ids.filesHint, fileError && ids.fileError].filter(Boolean).join(" ")}
              onChange={(e) => add(e.currentTarget.files)}
            />
          </label>
        )}
        {fileError && <small id={ids.fileError} className="form-error" role="alert">{fileError}</small>}
      </div>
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
