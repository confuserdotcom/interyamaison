"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Locale } from "@/lib/site";
import { Btn } from "@/components/site/Btn";
import { productWords } from "@/lib/shop/copy/product";

/**
 * Phone bar: name, price and the "buy" action stay at the bottom while the main button is out of sight, above or below,
 * so the price is on the first screen as it is on a computer. It hangs on <body>: inside the product block, which has its
 * own layer, the text of the next blocks was drawn over it (CON-167).
 */
export function StickyBuy({ name, price, lang, action = productWords[lang].buy }: { name: string; price: string; lang: Locale; action?: string }) {
  const [on, setOn] = useState<boolean | null>(null);

  useEffect(() => {
    const target = document.querySelector<HTMLElement>(".buy-now");
    if (!target) return;
    const io = new IntersectionObserver(([e]) => setOn(!e.isIntersecting), { rootMargin: "0px 0px -84px 0px" });
    io.observe(target);
    return () => io.disconnect();
  }, []);

  if (on === null) return null;
  return createPortal(
    <div className="sticky-buy" data-on={on || undefined} aria-hidden={!on}>
      <p className="sticky-buy-text"><span className="sticky-buy-name">{name}</span><span className="sticky-buy-price">{price}</span></p>
      <Btn onClick={() => document.querySelector<HTMLElement>(".buy-now")?.click()}>{action}</Btn>
    </div>,
    document.body,
  );
}
