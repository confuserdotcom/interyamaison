"use client";
import Link from "@/components/site/Link";
import { Box } from "lucide-react";
import { useId, useState } from "react";
import type { Choices } from "@/lib/shop/choices";
import { productWords } from "@/lib/shop/copy/product";
import { mad } from "@/lib/shop/money";
import { ownSize, ownSizeLimits } from "@/lib/shop/ownSize";
import type { Priced, Rates } from "@/lib/shop/pricing";
import type { Locale } from "@/lib/site";
import { useDeal } from "./Deal";

/** "Other dimensions" (CON-295): the client types a size, sees its price, and goes on in the 3D studio */
export function OwnSize({ p, lang, rates, chosen }: { p: Priced; lang: Locale; rates: Rates; chosen: { variant: string; finish?: string; choices?: Choices; qty?: number } }) {
  const t = productWords[lang].own;
  const deal = useDeal();
  const id = useId();
  const [w, setW] = useState("");
  const [h, setH] = useState("");
  const lim = ownSizeLimits(p);
  if (!lim) return null;
  const typed = w !== "" && (lim.single || h !== "");
  const o = typed ? ownSize(p, { width: Number(w), height: Number(h) }, chosen, rates, deal) : null;
  const size = o && (lim.single ? `Ø ${o.width} cm` : `${o.width} × ${o.height} cm`);
  const moved = o && (o.width !== Number(w) || (!lim.single && o.height !== Number(h)));
  const field = (label: string, value: string, set: (v: string) => void, [a, b]: readonly [number, number]) => (
    <label className="field">
      <span>{label}</span>
      <input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={3} placeholder={`${a}–${b}`} value={value}
        onChange={(e) => set(e.target.value.replace(/\D/g, ""))} aria-describedby={`${id}-say`} aria-invalid={typed && !o ? true : undefined} />
    </label>
  );
  return (
    <details className="own-size">
      <summary>{t.open}</summary>
      <div className="own-size-in">
        <div className="own-size-fields">
          {field(lim.single ? t.diameter : t.width, w, setW, lim.width)}
          {!lim.single && field(t.height, h, setH, lim.height)}
        </div>
        <p id={`${id}-say`} className={typed && !o ? "form-error" : "buy-note"} role="status">
          {!typed ? t.hint : !o ? (lim.single ? t.outOne(lim.width) : t.out(lim.width, lim.height)) : `${moved ? t.nearest(size!) : size} : ${o.quote.low !== o.quote.high ? "≈ " : ""}${mad(o.quote.unit, lang)}`}
        </p>
        {o && <Link className="btn btn--secondary" href={`/${lang}/configurateur?${o.query}`}><Box aria-hidden="true" strokeWidth={1.25} /> {t.go}</Link>}
      </div>
    </details>
  );
}
