"use client";
import dynamic from "next/dynamic";
import { MessageCircle } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import type { ShopCopy } from "@/lib/shop/copy";
import type { Locale } from "@/lib/site";

// the conversation is fetched when the visitor reaches for the button, not with the page (CON-352)
const load = () => import("./AssistantPanel");
const AssistantPanel = dynamic(load, { ssr: false });

/** the advisor, docked at the bottom corner of shop pages */
export function Assistant({ lang, copy, whatsapp, page }: { lang: Locale; copy: ShopCopy["assistant"]; whatsapp: string | null; page: string }) {
  const [open, setOpen] = useState(false);
  // once opened, the panel stays mounted so closing it keeps the conversation
  const [used, setUsed] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const shut = useCallback(() => { setOpen(false); toggle.current?.focus(); }, []);
  // a finger on the way, a mouse over it, a Tab onto it: start the download before the tap lands
  const warm = () => { void load(); };

  return (
    <div className="ai" data-open={open || undefined}>
      {used && <AssistantPanel open={open} onClose={shut} toggle={toggle} lang={lang} copy={copy} whatsapp={whatsapp} page={page} />}
      <button ref={toggle} type="button" className="ai-open" onClick={() => { setUsed(true); setOpen((o) => !o); }}
        onPointerEnter={warm} onPointerDown={warm} onFocus={warm} aria-expanded={open} aria-label={copy.open}>
        <MessageCircle aria-hidden="true" strokeWidth={1.25} /><span>{copy.open}</span>
      </button>
    </div>
  );
}
