"use client";
import { ChevronDown, type LucideIcon, Mail, MapPin, Phone, UserRound } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import type { RequestCopy } from "@/lib/requestCopy";
import type { Locale } from "@/lib/site";

type Bad = (field: string) => boolean;

/**
 * A field's box with its icon on the left, so each field says at a glance what it asks for; a
 * dropdown also gets the same chevron in every browser instead of the browser's own arrow.
 */
export function FieldBox({ icon: I, select = false, children }: { icon?: LucideIcon; select?: boolean; children: ReactNode }) {
  return (
    <span className={`field-box${I ? " field-box--icon" : ""}${select ? " field-box--select" : ""}`}>
      {I && <I className="field-icon" aria-hidden="true" strokeWidth={1.5} />}
      {children}
      {select && <ChevronDown className="field-chevron" aria-hidden="true" strokeWidth={1.5} />}
    </span>
  );
}

/** one labelled input with its error tied to it */
function Input({ name, label, error, bad, type = "text", icon, ...rest }: {
  name: string; label: ReactNode; error?: string; bad: boolean; type?: string; icon?: LucideIcon;
  autoComplete?: string; inputMode?: "tel" | "email"; defaultValue?: string; hint?: string;
}) {
  const id = useId();
  const { hint, ...input } = rest;
  const described = [hint && `${id}-h`, bad && error && `${id}-e`].filter(Boolean).join(" ") || undefined;
  return (
    <label>
      <span>{label}</span>
      <FieldBox icon={icon}><input name={name} type={type} aria-invalid={bad || undefined} aria-describedby={described} {...input} /></FieldBox>
      {hint && <small id={`${id}-h`} className="field-hint">{hint}</small>}
      {bad && error && <small id={`${id}-e`} className="form-error">{error}</small>}
    </label>
  );
}

/** who is asking and how to answer them: shared by the contact page and the configurator */
export function ContactFields({ c, bad, city }: { c: RequestCopy; bad: Bad; city?: string }) {
  const optional = <em className="field-optional"> ({c.optional})</em>;
  return (
    <>
      <div className="field-row">
        <Input name="name" icon={UserRound} label={c.name} autoComplete="name" bad={bad("name")} error={c.errors.name} />
        <Input
          name="phone" icon={Phone} type="tel" inputMode="tel" autoComplete="tel" label={c.phone}
          bad={bad("phone") || bad("contact")} error={bad("phone") ? c.errors.phone : c.errors.contact} hint={c.contactHint}
        />
      </div>
      <div className="field-row">
        <Input name="email" icon={Mail} type="email" inputMode="email" autoComplete="email" label={<>{c.email}{optional}</>} bad={bad("email")} error={c.errors.email} />
        <Input name="city" icon={MapPin} autoComplete="address-level2" defaultValue={city} label={<>{c.city}{optional}</>} bad={false} />
      </div>
      {/* people never see this field; robots fill it */}
      <div className="hp" aria-hidden="true">
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
    </>
  );
}

/** the law 09-08 consent: a real tick, with the privacy page one tap away */
export function Consent({ c, lang, bad }: { c: RequestCopy; lang: Locale; bad: Bad }) {
  const consentId = useId();
  return (
      <div className="field-consent">
        <label>
          <input type="checkbox" name="consent" aria-invalid={bad("consent") || undefined} aria-describedby={bad("consent") ? consentId : undefined} />
          <span>{c.consent} <a href={`/${lang}/legal/confidentialite`} target="_blank" rel="noopener">{c.privacy}</a></span>
        </label>
        {bad("consent") && <small id={consentId} className="form-error">{c.errors.consent}</small>}
      </div>
  );
}

/** the fields every request sends, read from the form */
export function readContact(f: FormData) {
  const v = (k: string) => String(f.get(k) ?? "").trim();
  return { name: v("name"), phone: v("phone"), email: v("email"), city: v("city"), website: v("website"), consent: f.get("consent") === "on" };
}

/** the thank-you heading takes the focus, so keyboard and screen-reader users land on it */
export function SentHeading({ children }: { children: ReactNode }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); }, []);
  return <h2 ref={h} tabIndex={-1} className="sent-heading">{children}</h2>;
}
