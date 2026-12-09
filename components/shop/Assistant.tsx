"use client";
import Link from "next/link";
import { MessageCircle, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { track } from "@vercel/analytics";
import type { Card } from "@/app/api/assistant/route";
import type { ShopCopy } from "@/lib/shop/copy";
import type { Locale } from "@/lib/site";
import { Price } from "./Price";

type Msg = { role: "user" | "assistant"; content: string; cards?: Card[] };

/** the advisor, docked at the bottom corner of shop pages */
export function Assistant({ lang, copy: t, whatsapp, page }: { lang: Locale; copy: ShopCopy["assistant"]; whatsapp: string | null; page: string }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [off, setOff] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const shut = () => { setOpen(false); toggle.current?.focus(); };

  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" }); }, [msgs, busy]);
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { shut(); return; }
      if (e.key !== "Tab") return;
      // a simple trap: Tab and Shift+Tab stay inside the panel
      const f = [...(panel.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), textarea") ?? [])];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (panel.current?.contains(t) || toggle.current?.contains(t)) return;
      shut();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [open]);

  const send = async (text: string) => {
    const next: Msg[] = [...msgs, { role: "user", content: text }];
    setMsgs(next);
    setBusy(true);
    if (msgs.length === 0) track("assistant_start", { page });
    try {
      const r = await fetch("/api/assistant", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang, page, messages: next.slice(-20).map(({ role, content }) => ({ role, content })) }),
      });
      if (r.status === 503) { setOff(true); return; }
      const j = await r.json();
      setMsgs([...next, { role: "assistant", content: j.text || t.error, cards: j.cards }]);
    } catch {
      setMsgs([...next, { role: "assistant", content: t.error }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ai" data-open={open || undefined}>
      {open && (
        <section ref={panel} className="ai-panel" role="dialog" aria-modal="true" aria-label={t.title}>
          <header>
            <p className="tag">{t.title}</p>
            <button type="button" onClick={shut} aria-label={t.close}><X aria-hidden="true" strokeWidth={1.25} /></button>
          </header>
          <ol ref={list} className="ai-list" aria-live="polite">
            <li className="ai-msg ai-a">{off ? t.off : t.hello}</li>
            {msgs.map((m, i) => (
              <li key={i} className={`ai-msg ${m.role === "user" ? "ai-u" : "ai-a"}`}>
                {m.content}
                {m.cards?.length ? (
                  <span className="ai-cards">
                    {m.cards.map((c) => c.kind === "product" ? (
                      <Link key={c.slug} href={`/${lang}/produit/${c.slug}`} className="ai-card">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={c.image} alt="" width={56} height={70} />
                        <span><b>{c.name}</b><i><Price unit={c.price} was={c.was} lang={lang} /></i></span>
                      </Link>
                    ) : (
                      <Link key={c.href} href={c.href} className="ai-card ai-card-3d"><span><b>{c.label}</b><i><Price unit={c.price} was={c.was} approx lang={lang} /></i></span></Link>
                    ))}
                  </span>
                ) : null}
              </li>
            ))}
            {busy && <li className="ai-msg ai-a ai-typing" aria-label="…"><i /><i /><i /></li>}
          </ol>
          {off ? null : (
            <form className="ai-form" onSubmit={(e) => {
              e.preventDefault();
              const v = input.current?.value.trim();
              if (!v || busy) return;
              input.current!.value = "";
              send(v);
            }}>
              <textarea ref={input} rows={1} maxLength={1500} placeholder={t.placeholder} aria-label={t.placeholder}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
              <button disabled={busy} aria-label={t.send}><Send aria-hidden="true" strokeWidth={1.25} /></button>
            </form>
          )}
          {whatsapp && <a className="ai-human" href={whatsapp}>{t.human}</a>}
        </section>
      )}
      <button ref={toggle} type="button" className="ai-open" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={t.open}>
        <MessageCircle aria-hidden="true" strokeWidth={1.25} /><span>{t.open}</span>
      </button>
    </div>
  );
}
