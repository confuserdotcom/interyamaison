"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { type Pt, jitter, spline } from "@/lib/sketch";

gsap.registerPlugin(ScrollTrigger);

/**
 * The brass pencil line that follows the scroll. It runs through every
 * element marked data-thread="<group>" inside its parent, in page order.
 * data-loop on a mark makes the line turn a loop there.
 */
export function Thread({ group, start = "top 60%", end = "bottom 80%" }: { group: string; start?: string; end?: string }) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = ref.current;
    const host = svg?.parentElement;
    if (!svg || !host) return;
    const path = svg.querySelector<SVGPathElement>(".thread-line")!;
    const tip = svg.querySelector<SVGGElement>(".thread-tip")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const state = { p: reduce ? 1 : 0 };
    let len = 0;

    const paint = () => {
      path.style.strokeDashoffset = `${len * (1 - state.p)}`;
      const at = path.getPointAtLength(len * state.p);
      tip.setAttribute("transform", `translate(${at.x} ${at.y})`);
      tip.style.opacity = state.p > 0.004 && state.p < 0.996 ? "1" : "0";
    };

    const build = () => {
      const hr = host.getBoundingClientRect();
      svg.setAttribute("viewBox", `0 0 ${hr.width} ${hr.height}`);
      const pts: Pt[] = [];
      host.querySelectorAll<HTMLElement>(`[data-thread="${group}"]`).forEach((a) => {
        const r = a.getBoundingClientRect();
        const x = r.left - hr.left + r.width / 2, y = r.top - hr.top + r.height / 2;
        if (a.dataset.loop !== undefined) {
          // one and a quarter turns, so the line leaves heading down
          const k = 30;
          for (let j = 0; j <= 10; j++) {
            const a = -Math.PI / 2 + (j / 8) * Math.PI * 2;
            pts.push([x + k * Math.cos(a), y + k + k * Math.sin(a)]);
          }
        } else pts.push([x, y]);
      });
      if (pts.length < 2) return;
      path.setAttribute("d", spline(jitter(pts, 2, 9)));
      len = path.getTotalLength();
      path.style.strokeDasharray = `${len}`;
      paint();
    };

    build();
    const tween = reduce
      ? null
      : gsap.to(state, {
          p: 1, ease: "none", onUpdate: paint,
          scrollTrigger: { trigger: host, start, end, scrub: 0.7 },
        });
    const ro = new ResizeObserver(() => { build(); ScrollTrigger.refresh(); });
    ro.observe(host);
    document.fonts?.ready.then(build);
    return () => { ro.disconnect(); tween?.scrollTrigger?.kill(); tween?.kill(); };
  }, [group, start, end]);

  return (
    <svg ref={ref} className="thread" aria-hidden="true" preserveAspectRatio="none">
      <path className="thread-line" fill="none" />
      <g className="thread-tip">
        <g transform="rotate(-52)">
          <path d="M0 0L12 -5V5Z" fill="var(--ink)" />
          <rect x="12" y="-5" width="40" height="10" rx="1.5" fill="var(--butter)" stroke="var(--ink)" strokeWidth="1.6" />
          <rect x="52" y="-5" width="9" height="10" rx="3" fill="var(--blush)" stroke="var(--ink)" strokeWidth="1.6" />
        </g>
      </g>
    </svg>
  );
}
