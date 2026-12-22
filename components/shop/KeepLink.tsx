"use client";
import { useEffect, useState } from "react";
import { keepWords } from "@/lib/shop/copy/keep";
import { type Locale, SITE_URL } from "@/lib/site";

/** the order's own address, to keep (CON-297): copy it, or send it to oneself on WhatsApp */
export function KeepLink({ lang, refId, mailed }: { lang: Locale; refId: string; mailed: boolean }) {
  const c = keepWords[lang];
  const url = `${SITE_URL}/${lang}/commande/${refId}`;
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  useEffect(() => {
    if (copied !== "yes") return;
    const id = setTimeout(() => setCopied(null), 4000);
    return () => clearTimeout(id);
  }, [copied]);
  const copy = () => navigator.clipboard.writeText(url).then(() => setCopied("yes"), () => setCopied("no"));
  return (
    <section className="keep-link" aria-labelledby="keep-h" data-keep-link>
      <h2 id="keep-h" className="done-h">{c.title}</h2>
      <p className="done-note">{c.why}{mailed ? ` ${c.mailed}` : ""}</p>
      {/* a field, so the link can be selected by hand where copying is not allowed */}
      <input className="keep-link-url" readOnly value={url} aria-label={c.title} onFocus={(e) => e.currentTarget.select()} />
      <div className="keep-link-ways">
        <button type="button" className="btn btn--secondary" onClick={copy}>{c.copy}</button>
        <a className="btn btn--secondary" href={`https://wa.me/?text=${encodeURIComponent(`${c.message(refId)}\n${url}`)}`} target="_blank" rel="noopener">{c.whatsapp}</a>
      </div>
      <p className="done-note" role="status">{copied === "yes" ? c.copied : copied === "no" ? c.byHand : ""}</p>
    </section>
  );
}
