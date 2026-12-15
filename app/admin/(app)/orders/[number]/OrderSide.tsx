"use client";
import { useT } from "@/app/admin/Providers";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * The order's standing facts (client, tracking link, review, step, manager) in one place (CON-131).
 * On a wide screen they are a side column next to the tabs, always open. On a phone they fold
 * into one "Détails" row above the tabs, so each tab shows only its own work. The header menu's
 * "#suivi" and "#gerant" links open the fold first, so they still land on their form.
 */
export function OrderSide({ summary, children }: { summary: string; children: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = (hash: string) => (hash.length > 1 ? body.current?.querySelector(`#${CSS.escape(hash.slice(1))}`) : null);
    if (target(location.hash)) setOpen(true);
    // a click on "#suivi" when the address already ends in #suivi fires no hashchange: listen to the click
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
      const el = a && target(a.getAttribute("href")!);
      if (!el) return;
      setOpen(true);
      requestAnimationFrame(() => el.scrollIntoView({ block: "start" }));
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return (
    <aside className="order-side" data-order-side data-open={open ? "" : undefined} aria-label={t("Détails de la commande")}>
      <button type="button" className="order-side-toggle" aria-expanded={open} aria-controls="order-side-body"
        onClick={() => setOpen((x) => !x)} data-order-side-toggle>
        <span className="order-side-label">
          <strong>{t("Détails")}</strong>
          <span className="meta">{summary}</span>
        </span>
        <ChevronDown aria-hidden="true" strokeWidth={1.75} />
      </button>
      <div id="order-side-body" className="stack order-side-body" ref={body}>{children}</div>
    </aside>
  );
}
