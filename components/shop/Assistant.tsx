"use client";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import { pagePath } from "@/lib/pagePath";
import type { ShopCopy } from "@/lib/shop/copy";
import type { Locale } from "@/lib/site";

// the conversation is fetched when the visitor reaches for the button, not with the page (CON-352)
const load = () => import("./AssistantPanel");
const AssistantPanel = dynamic(load, { ssr: false });

/** the advisor, docked at the bottom corner of shop pages */
export function Assistant({ lang, copy, whatsapp, page }: { lang: Locale; copy: ShopCopy["assistant"]; whatsapp: string | null; page: string }) {
  // the shop frame is shared by the catalogue's pages: the address says which one is open (CON-425)
  const here = pagePath(lang, page, usePathname());
  const [open, setOpen] = useState(false);
  // once opened, the panel stays mounted so closing it keeps the conversation
  const [used, setUsed] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  useEarlyTaps(toggle);
  // focus goes back to the button once the panel has closed: on a phone the button is hidden while
  // the sheet is open, and a hidden button cannot take the focus
  const refocus = useRef(false);
  const shut = useCallback(() => { refocus.current = true; setOpen(false); }, []);
  useEffect(() => {
    if (open || !refocus.current) return;
    refocus.current = false;
    toggle.current?.focus();
  }, [open]);
  // a finger on the way, a mouse over it, a Tab onto it: start the download before the tap lands
  const warm = () => { void load(); };

  return (
    <div className="ai" data-open={open || undefined}>
      {used && <AssistantPanel open={open} onClose={shut} toggle={toggle} lang={lang} copy={copy} whatsapp={whatsapp} page={here} />}
      <button ref={toggle} data-early="" type="button" className="ai-open" onClick={() => { setUsed(true); setOpen((o) => !o); }}
        onPointerEnter={warm} onPointerDown={warm} onFocus={warm} aria-expanded={open} aria-label={copy.open}>
        <MessageCircle aria-hidden="true" strokeWidth={1.25} /><span>{copy.open}</span>
      </button>
    </div>
  );
}
