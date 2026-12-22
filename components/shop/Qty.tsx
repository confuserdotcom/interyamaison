"use client";
import { Minus, Plus } from "lucide-react";
import { useId, useState } from "react";
import { productWords } from "@/lib/shop/copy/product";
import { MAX_QTY, readQty } from "@/lib/shop/qty";
import type { Locale } from "@/lib/site";

/**
 * How many: a number to type, with a button on each side (CON-290). What is typed counts as soon as
 * it is a quantity; an empty or wrong field goes back to the last one when it is left. With
 * `onRemove`, the minus button at 1 takes the line out of the order.
 */
export function Qty({ value, onChange, onRemove, name, lang }: { value: number; onChange: (n: number) => void; onRemove?: () => void; name: string; lang: Locale }) {
  const t = productWords[lang];
  const [text, setText] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const note = useId();
  const set = (n: number) => { setText(null); setOver(false); onChange(n); };
  const type = (raw: string) => {
    const r = readQty(raw);
    setText(r.over ? null : raw.replace(/\D/g, ""));
    setOver(r.over);
    if (r.qty) onChange(r.qty);
  };
  const last = value <= 1;
  return (
    <div className="qty-wrap">
      <div className="qty" role="group" aria-label={name}>
        <button type="button" disabled={last && !onRemove} onClick={() => (last ? onRemove?.() : set(value - 1))} aria-label={last && onRemove ? t.qtyRemove : t.qtyLess}><Minus aria-hidden="true" strokeWidth={1.25} /></button>
        <input
          type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={3} aria-label={name} aria-describedby={over ? note : undefined}
          value={text ?? String(value)} onFocus={(e) => e.currentTarget.select()} onChange={(e) => type(e.target.value)}
          onBlur={() => setText(null)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
        />
        <button type="button" disabled={value >= MAX_QTY} onClick={() => set(value + 1)} aria-label={t.qtyMore}><Plus aria-hidden="true" strokeWidth={1.25} /></button>
      </div>
      {/* always in the page, so a screen reader hears it when it is said */}
      <p id={note} className="qty-note" role="status">{over ? t.qtyMax(MAX_QTY) : ""}</p>
    </div>
  );
}
