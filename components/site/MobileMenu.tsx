"use client";
import Link from "@/components/site/Link";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/locales";
import { LangSwitch } from "./LangSwitch";

type Item = { href: string; label: string; current?: boolean };

/** Full-screen menu below 900px. Escape closes and returns focus to the button; the page behind is locked. */
export function MobileMenu({ items, lang, path, langLabel, openLabel, whatsapp }: {
  items: Item[]; lang: Locale; path: string; langLabel: string; openLabel: string; whatsapp?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEarlyTaps(btn);
  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) btn.current?.focus();
  }, []);

  useEffect(() => {
    const header = btn.current?.closest<HTMLElement>("[data-site-header]");
    if (!open) { header?.removeAttribute("data-menu-open"); return; }
    header?.setAttribute("data-menu-open", "");
    header?.removeAttribute("data-hidden");
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("a")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { close(); return; }
      if (e.key !== "Tab") return;
      // wordmark, cart, close button, then the menu: everything focusable in the header, in page order
      const f = [...(header?.querySelectorAll<HTMLElement>("a[href], button") ?? [])].filter((el) => el.getClientRects().length > 0);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const mq = window.matchMedia("(min-width: 900px)");
    const onMq = () => { if (mq.matches) close(false); };
    document.addEventListener("keydown", onKey);
    mq.addEventListener("change", onMq);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onMq);
    };
  }, [open, close]);

  return (
    <>
      <button ref={btn} type="button" className="menu-btn" data-early="" aria-expanded={open} aria-controls="mobile-menu" aria-label={openLabel} onClick={() => (open ? close() : setOpen(true))}>
        <span className="menu-btn-bars" aria-hidden="true" />
      </button>
      <div id="mobile-menu" ref={panel} className="site-menu" data-open={open || undefined} inert={!open}>
        <nav aria-label={openLabel}>
          {items.map((it) => (
            <Link key={it.href} href={it.href} aria-current={it.current ? "page" : undefined} onClick={() => close(false)}>{it.label}</Link>
          ))}
        </nav>
        <div className="menu-foot">
          {/* switching language navigates; close the menu, as the menu links do */}
          <LangSwitch lang={lang} label={langLabel} path={path} onNavigate={() => close(false)} />
          {whatsapp && <a className="link" href={whatsapp}>WhatsApp</a>}
        </div>
      </div>
    </>
  );
}
