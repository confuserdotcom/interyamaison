"use client";

import { type CSSProperties, useEffect, useRef } from "react";
import { blob, ellipse, line, rect, sun } from "@/lib/sketch";
import { approach, frameDt, scrollProgress } from "@/lib/scrollScene";
import { WALL_STEPS, wallTargets } from "@/lib/wallFill";
import { Sk } from "./Sk";

/**
 * A living-room wall above a sofa. While the drawing scrolls through the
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
      let moving = false;
      t.forEach((v, i) => { shown[i] = approach(shown[i], v, dt, 0.22); if (shown[i] !== v) moving = true; });
      paint();
      el.dataset.done = shown.every((k) => k === 1) ? "1" : "0";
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
    <section ref={ref} className="page-block wallfill" data-done="0">
      <div className="wrap">
        <div className="wallfill-copy">
          <h2>{h2}</h2>
          <p className="lede">{sub}</p>
          <a className="btn" href={href}>{cta}</a>
        </div>
        <svg ref={svgRef} viewBox="0 0 480 360" className="wallfill-svg" role="img" aria-label={label}>
          {/* the room: wall, skirting, floor, sofa */}
          <rect x="0" y="0" width="480" height="360" rx="18" className="wallfill-wall" />
          <Sk pts={line([0, 306], [480, 306])} seed={1} w={1.6} double={false} c="var(--muted)" />
          <Sk pts={rect(240, 268, 300, 58, 14, 48)} closed seed={2} fill="var(--sage)" solid w={2.2} />
          <Sk pts={rect(240, 240, 262, 26, 10, 40)} closed seed={3} fill="var(--sage)" solid w={2} />
          <Sk pts={rect(160, 254, 52, 26, 8, 30)} closed seed={4} fill="var(--blush)" solid w={1.8} />
          <Sk pts={rect(320, 254, 52, 26, 8, 30)} closed seed={5} fill="var(--butter)" solid w={1.8} />
          <Sk pts={line([106, 297], [102, 312])} seed={6} w={2} double={false} />
          <Sk pts={line([374, 297], [378, 312])} seed={7} w={2} double={false} />
          <Sk pts={ellipse(436, 290, 16, 14, 30)} closed seed={8} fill="var(--linen)" solid w={1.8} />
          <Sk pts={blob(436, 254, 20, 30, 30, 4)} closed seed={9} fill="var(--sage)" w={1.6} />

          {/* 1: the sunburst mirror, in the middle */}
          <g className="wallfill-piece" style={{ "--k": "var(--k0)" } as CSSProperties}>
            <Sk pts={sun(240, 132, 46)} closed seed={10} fill="var(--brass)" solid w={2.2} />
            <Sk pts={ellipse(240, 132, 27, 27, 40)} closed seed={11} fill="var(--sky)" solid w={2} />
            <path d="M226,124 L238,112 M230,138 L248,120" className="wallfill-glint" />
          </g>
          {/* 2 and 3: a painting on each side */}
          <g className="wallfill-piece" style={{ "--k": "var(--k1)" } as CSSProperties}>
            <Sk pts={rect(162, 140, 44, 60, 2, 30)} closed seed={12} fill="var(--butter)" solid w={2.2} />
            <Sk pts={blob(162, 140, 12, 16, 24, 3)} closed seed={13} fill="var(--blush)" w={1.4} />
          </g>
          <g className="wallfill-piece" style={{ "--k": "var(--k2)" } as CSSProperties}>
            <Sk pts={rect(318, 140, 44, 60, 2, 30)} closed seed={14} fill="var(--sky)" solid w={2.2} />
            <Sk pts={line([304, 154], [318, 128])} seed={15} w={1.4} double={false} />
            <Sk pts={line([318, 128], [332, 154])} seed={16} w={1.4} double={false} />
          </g>
          {/* 4: the guides from the tips */}
          <g className="wallfill-piece wallfill-guides" style={{ "--k": "var(--k3)" } as CSSProperties}>
            <path d="M140,200H340 M140,194V206 M340,194V206" className="wallfill-guide" />
            <text x="240" y="221" textAnchor="middle" className="wallfill-label">{sofa}</text>
            <path d="M470,306V132 M464,132H476 M464,306H476" className="wallfill-guide" />
            <path d="M290,132H462" className="wallfill-guide wallfill-dash" />
            <text x="466" y="118" textAnchor="end" className="wallfill-label">{height}</text>
          </g>
        </svg>
      </div>
    </section>
  );
}
