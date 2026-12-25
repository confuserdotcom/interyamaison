"use client";
import { useEffect, useState } from "react";
import type { Locale } from "@/lib/site";
import { Btn } from "@/components/site/Btn";
import { productWords } from "@/lib/shop/copy/product";

/** phone bar: once the main "buy" button has scrolled up out of sight, name, price and the same action stay at the bottom */
export function StickyBuy({ name, price, lang, action = productWords[lang].buy }: { name: string; price: string; lang: Locale; action?: string }) {
  const [on, setOn] = useState(false);

  useEffect(() => {
    const target = document.querySelector<HTMLElement>(".buy-now");
    if (!target) return;
    const io = new IntersectionObserver(([e]) => setOn(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(target);
    return () => io.disconnect();
  }, []);

  return (
    <div className="sticky-buy" data-on={on || undefined} aria-hidden={!on}>
      <p className="sticky-buy-text"><span className="sticky-buy-name">{name}</span><span className="sticky-buy-price">{price}</span></p>
      <Btn onClick={() => document.querySelector<HTMLElement>(".buy-now")?.click()}>{action}</Btn>
    </div>
  );
}
