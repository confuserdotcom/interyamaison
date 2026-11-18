"use client";

import Image from "next/image";
import { useCallback, useRef } from "react";
import { archClip, archProgress } from "@/lib/archReveal";
import { Rise } from "./Rise";
import { useScrollScene } from "./useScrollScene";

const target = (r: DOMRect, _vw: number, vh: number) => [archProgress(r.top, vh)];

/**
 * "Through the arch": the showroom photo seen through an arch that widens as
 * the page scrolls, until it fills the screen. Not pinned. Under reduced
 * motion, or before scripts run, the photo is shown whole.
 */
export function ArchReveal({ h2, sub, src, alt, w, h }: { h2: string; sub: string; src: string; alt: string; w: number; h: number }) {
  const fig = useRef<HTMLElement>(null);
  const img = useRef<HTMLDivElement>(null);

  const paint = useCallback(([p]: number[]) => {
    const f = fig.current, i = img.current;
    if (!f || !i) return;
    const c = archClip(p, f.clientWidth, f.clientHeight);
    f.style.clipPath = c.css;
    i.style.transform = `scale(${c.scale.toFixed(4)})`;
    Object.assign(f.dataset, { p: p.toFixed(3), side: c.side.toFixed(1), top: c.top.toFixed(1), radius: c.radius.toFixed(1) });
  }, []);

  useScrollScene(fig, target, paint, 0.16);

  return (
    <section className="page-block arch-reveal">
      <div className="wrap arch-reveal-copy">
        <Rise text={h2} />
        <p className="lede">{sub}</p>
      </div>
      <figure ref={fig} className="arch-reveal-photo">
        <div ref={img} className="arch-reveal-img">
          <Image src={src} alt={alt} width={w} height={h} sizes="100vw" />
        </div>
      </figure>
    </section>
  );
}
