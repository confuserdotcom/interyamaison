"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { type Pt, arch, blob, ellipse, line, mix, rect, scale, spline, jitter, sun, translate } from "@/lib/sketch";
import type { FrameId, GlassId, ShapeId } from "@/lib/site";
import { Sk } from "./Sk";

const CX = 260, CY = 300;

const SHAPES: Record<ShapeId, Pt[]> = {
  arch: arch(CX, CY, 270, 400),
  round: ellipse(CX, CY, 168, 168),
  rect: rect(CX, CY, 270, 400, 22),
  oval: ellipse(CX, CY, 138, 206),
  organic: blob(CX, CY, 152, 190),
  sun: sun(CX, CY, 152),
};

const FRAME: Record<FrameId | "none", string> = {
  brass: "var(--brass)", oak: "#C9A77C", walnut: "#7A5238", black: "var(--ink)", none: "transparent",
};
const GLASS: Record<GlassId, string> = {
  clear: "var(--sky)", bronze: "#E6CBAA", smoked: "#BDB7B2",
};

// What each path does with the shared outline points.
const paths = (pts: Pt[], boil: number) => ({
  fill: spline(jitter(translate(pts, 7, 9), 2.2, 5 + boil * 17), true),
  halo: spline(jitter(scale(pts, 1.12, CX, CY), 2.4, 4 + boil * 3), true),
  o1: spline(jitter(pts, 1.5, 1 + boil * 13), true),
  o2: spline(jitter(pts, 2.2, 2 + boil * 29), true),
  frame: spline(jitter(scale(pts, 0.9, CX, CY), 1.3, 3 + boil * 7), true),
});

type Props = {
  shape: ShapeId;
  frame?: FrameId | "none";
  glass?: GlassId;
  led?: boolean;
  /** keeps the lines alive: redraws them a few times a second */
  alive?: boolean;
  label: string;
  children?: ReactNode;
};

export function MirrorSketch({ shape, frame = "brass", glass = "clear", led = false, alive = true, label, children }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [first] = useState(() => paths(SHAPES[shape], 0));
  const cur = useRef<Pt[]>(SHAPES[shape]);
  const boil = useRef(0);
  const aliveRef = useRef(alive);
  useEffect(() => { aliveRef.current = alive; }, [alive]);

  const render = () => {
    const el = svg.current;
    if (!el) return;
    const d = paths(cur.current, boil.current);
    for (const k of Object.keys(d) as (keyof typeof d)[])
      el.querySelector(`[data-p="${k}"]`)?.setAttribute("d", d[k]);
  };

  // Morph to the new shape, with a little jelly overshoot.
  useEffect(() => {
    const to = SHAPES[shape];
    const from = cur.current;
    if (from === to) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      cur.current = to;
      render();
      return;
    }
    const s = { t: 0 };
    let tw: { kill: () => void } | undefined;
    let dead = false;
    // gsap loads on demand, so it never sits in a page's first-load JavaScript
    import("gsap").then(({ default: gsap }) => {
      if (dead) return;
      tw = gsap.to(s, {
        t: 1, duration: 1.3, ease: "elastic.out(1, 0.6)",
        onUpdate: () => { cur.current = mix(from, to, s.t); render(); },
        onComplete: () => { cur.current = to; },
      });
    });
    return () => { dead = true; tw?.kill(); };
  }, [shape]);

  // The "boil": the same drawing, redrawn by a slightly different hand.
  useEffect(() => {
    const el = svg.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let seen = false;
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; });
    io.observe(el);
    const id = setInterval(() => {
      if (!seen || !aliveRef.current || document.hidden) return;
      boil.current = (boil.current + 1) % 4;
      render();
    }, 170);
    return () => { clearInterval(id); io.disconnect(); };
  }, []);

  return (
    <svg
      ref={svg} className="mirror" viewBox="0 0 520 600" role="img" aria-label={label}
      style={{ "--frame": FRAME[frame], "--glass": GLASS[glass] } as CSSProperties}
    >
      {children}
      <path data-p="halo" className={`mirror-halo${led ? " on" : ""}`} d={first.halo} />
      <path data-p="fill" className="mirror-glass sk-fill" d={first.fill} />
      <g className="mirror-glints">
        <Sk pts={line([205, 232], [262, 176])} seed={41} w={2} c="#fff" double={false} i={7} />
        <Sk pts={line([222, 262], [300, 184])} seed={42} w={3} c="#fff" double={false} i={8} />
      </g>
      <path data-p="frame" className="mirror-frame sk-line" pathLength={1} d={first.frame} style={{ "--i": 4 } as CSSProperties} />
      <path data-p="o1" className="sk-line" pathLength={1} stroke="var(--ink)" strokeWidth={2.6} fill="none" d={first.o1} style={{ "--i": 0 } as CSSProperties} />
      <path data-p="o2" className="sk-line sk-line2" pathLength={1} stroke="var(--ink)" strokeWidth={2} fill="none" d={first.o2} style={{ "--i": 2 } as CSSProperties} />
    </svg>
  );
}
