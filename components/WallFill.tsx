"use client";

import { type CSSProperties, useEffect, useRef } from "react";
import { approach, frameDt, scrollProgress } from "@/lib/scrollScene";
import { WALL_STEPS, wallTargets } from "@/lib/wallFill";
import { Btn } from "@/components/site/Btn";
import "./roomDemos.css";

/** sixteen rays round the sunburst, as [x1, y1, x2, y2] */
const RAYS = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
  const [r1, r2] = i % 2 ? [31, 41] : [31, 47];
  return [240 + c * r1, 132 + s * r1, 240 + c * r2, 132 + s * r2].map((v) => +v.toFixed(1));
});

/**
 * A living-room wall above a sofa (clean shapes, Galerie tokens). While the drawing scrolls through the
 * screen the pieces go up one after the other: the sunburst mirror in the
 * middle, a painting on each side, then the two measuring guides from the
 * tips. Not pinned; each piece eases into place, so a fast flick still shows
 * them arrive. Under reduced motion the wall is shown finished.
 */
export function WallFill({ h2, sub, cta, href, label, sofa, height }: {
  h2: string; sub: string; cta: string; href: string; label: string; sofa: string; height: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = ref.current, svg = svgRef.current;
    if (!el || !svg) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const shown: number[] = WALL_STEPS.map(() => (reduce ? 1 : 0));
    const paint = () => shown.forEach((k, i) => el.style.setProperty(`--k${i}`, k.toFixed(3)));
    if (reduce) { paint(); el.dataset.done = "1"; return; }
    let raf = 0, last = 0;
    const frame = (now: number) => {
      raf = 0;
      const dt = last ? frameDt(now, last) : 1 / 60;
      last = now;
      const r = svg.getBoundingClientRect();
      const t = wallTargets(scrollProgress(r.top, r.height, innerHeight), innerWidth < 600);
      let moving = false, changed = false;
      t.forEach((v, i) => { const was = shown[i]; shown[i] = approach(was, v, dt, 0.22); if (shown[i] !== v) moving = true; if (shown[i] !== was) changed = true; });
      // most of a page's scroll goes by with the wall already as it should be: nothing to write then
      if (changed) { paint(); el.dataset.done = shown.every((k) => k === 1) ? "1" : "0"; }
      if (moving) raf = requestAnimationFrame(frame); else last = 0;
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
    addEventListener("scroll", wake, { passive: true });
    addEventListener("resize", wake);
    paint();
    wake();
    return () => { removeEventListener("scroll", wake); removeEventListener("resize", wake); cancelAnimationFrame(raf); };
  }, []);

  return (
    <section ref={ref} className="pg-block wallfill" data-done="0">
      <div className="wrap">
        <div className="wallfill-copy">
          <h2>{h2}</h2>
          <p className="lede">{sub}</p>
          <Btn plain href={href}>{cta}</Btn>
        </div>
        <svg ref={svgRef} viewBox="0 0 480 360" className="wallfill-svg" role="img" aria-label={label}>
          {/* the room: wall, skirting, floor, sofa, a plant */}
          <rect x="0" y="0" width="480" height="360" className="wallfill-wall" />
          <rect x="0" y="306" width="480" height="54" className="wallfill-floor" />
          <rect x="90" y="232" width="300" height="72" rx="14" className="wallfill-sofa" />
          <rect x="108" y="212" width="264" height="40" rx="12" className="wallfill-sofa wallfill-back" />
          <rect x="134" y="240" width="52" height="26" rx="6" className="wallfill-cushion" />
          <rect x="294" y="240" width="52" height="26" rx="6" className="wallfill-cushion" />
          <rect x="424" y="274" width="24" height="32" className="wallfill-pot" />
          <path d="M436 274 V240 M436 258 L424 246 M436 252 L448 240" className="wallfill-stem" />

          {/* 1: the sunburst mirror, in the middle */}
          <g className="wallfill-piece" style={{ "--k": "var(--k0)" } as CSSProperties}>
            {RAYS.map(([x1, y1, x2, y2], i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="wallfill-ray" />)}
            <circle cx="240" cy="132" r="27" className="wallfill-glass" />
            <path d="M226 124 L238 112" className="wallfill-glint" />
          </g>
          {/* 2 and 3: a painting on each side */}
          <g className="wallfill-piece" style={{ "--k": "var(--k1)" } as CSSProperties}>
            <rect x="140" y="110" width="44" height="60" className="wallfill-frame" />
            <circle cx="162" cy="138" r="11" className="wallfill-art" />
          </g>
          <g className="wallfill-piece" style={{ "--k": "var(--k2)" } as CSSProperties}>
            <rect x="296" y="110" width="44" height="60" className="wallfill-frame" />
            <path d="M304 160 L318 128 L332 160 Z" className="wallfill-art" />
          </g>
          {/* 4: the guides from the tips */}
          <g className="wallfill-piece wallfill-guides" style={{ "--k": "var(--k3)" } as CSSProperties}>
            <path d="M140,186H340 M140,180V192 M340,180V192" className="wallfill-guide" />
            <text x="240" y="207" textAnchor="middle" className="wallfill-label">{sofa}</text>
            <path d="M470,306V132 M464,132H476 M464,306H476" className="wallfill-guide" />
            <path d="M290,132H462" className="wallfill-guide wallfill-dash" />
            <text x="466" y="118" textAnchor="end" className="wallfill-label">{height}</text>
          </g>
        </svg>
      </div>
    </section>
  );
}
