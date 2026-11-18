"use client";

import { track } from "@vercel/analytics";
import { type FormEvent, useState } from "react";

type Copy = {
  formH: string; name: string; phone: string; city: string; topic: string; topics: string[];
  message: string; messageHint: string; reply: string; replies: string[];
  send: string; sendNote: string; required: string; subject: string;
};

/**
 * Until the request inbox exists, the form writes the email for the
 * visitor: nothing is sent or stored by the site itself.
 */
export function ContactForm({ c, email }: { c: Copy; email: string }) {
  const [error, setError] = useState(false);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? "").trim();
    if (!v("name") || !v("message")) { setError(true); return; }
    setError(false);
    const head = [
      `${c.name} : ${v("name")}`,
      v("phone") && `${c.phone} : ${v("phone")}`,
      v("city") && `${c.city} : ${v("city")}`,
      `${c.topic} : ${v("topic")}`,
      `${c.reply} : ${v("reply")}`,
    ].filter(Boolean);
    const body = `${head.join("\n")}\n\n${v("message")}`;
    track("request_sent", { topic: v("topic") });
    window.location.href = `mailto:${email}?subject=${encodeURIComponent(`${c.subject} : ${v("topic")}`)}&body=${encodeURIComponent(body)}`;
  };

  return (
    <form className="contact-form card tint-0" onSubmit={submit} noValidate>
      <h2>{c.formH}</h2>
      <div className="field-row">
        <label>
          <span>{c.name}</span>
          <input name="name" autoComplete="name" required />
        </label>
        <label>
          <span>{c.phone}</span>
          <input name="phone" type="tel" autoComplete="tel" inputMode="tel" />
        </label>
      </div>
      <div className="field-row">
        <label>
          <span>{c.city}</span>
          <input name="city" autoComplete="address-level2" defaultValue="Oujda" />
        </label>
        <label>
          <span>{c.topic}</span>
          <select name="topic" defaultValue={c.topics[0]}>
            {c.topics.map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
      </div>
      <label>
        <span>{c.message}</span>
        <textarea name="message" rows={6} placeholder={c.messageHint} required aria-describedby={error ? "contact-error" : undefined} />
      </label>
      <fieldset className="field-choice">
        <legend>{c.reply}</legend>
        {c.replies.map((x, i) => (
          <label key={x}><input type="radio" name="reply" value={x} defaultChecked={i === 0} /> {x}</label>
        ))}
      </fieldset>
      {error && <p id="contact-error" className="form-error" role="alert">{c.required}</p>}
      <button className="btn btn-big" type="submit">{c.send}</button>
      <p className="form-note">{c.sendNote}</p>
    </form>
  );
}
