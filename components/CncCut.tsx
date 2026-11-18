"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { type Pt, arch, blob, ellipse, spline, sun } from "@/lib/sketch";

/** the shapes the machine cuts, one after the other, centred on the sheet */
const SHAPES: Pt[][] = [
  arch(240, 186, 120, 170, 90),
  blob(240, 190, 78, 86, 90, 7),
  sun(240, 190, 80, 120),
  ellipse(240, 190, 62, 94, 90),
];
const CYCLE = 5200; // ms per shape
const PHASES = [0.16, 0.74, 0.9]; // file shown, cut done, piece lifted

/**
 * A CNC machine drawing: the file appears as a dashed line, the spindle
 * follows it while the cut line grows, then the piece lifts out of the
 * sheet. Plays only while on screen; under reduced motion it shows the
 * finished piece.
 */
export function CncCut({ steps, label }: { steps: string[]; label: string }) {
  const root = useRef<SVGSVGElement>(null);
  const cutRef = useRef<SVGPathElement>(null);
  const [shape, setShape] = useState(0);
  const [phase, setPhase] = useState(2);
  const paths = useMemo(() => SHAPES.map((pts) => spline(pts, true)), []);

  useEffect(() => {
    const svg = root.current, cut = cutRef.current;
    if (!svg || !cut) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      svg.style.setProperty("--p", "1"); svg.style.setProperty("--lift", "1"); svg.style.setProperty("--file", "1");
      return;
    }
    let raf = 0, seen = false, start = performance.now(), lastShape = -1;
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (seen) { start = performance.now() - 0; raf = requestAnimationFrame(tick); } else cancelAnimationFrame(raf);
    });
    const spindle = svg.querySelector<SVGGElement>(".cnc-spindle")!;
    const gantry = svg.querySelector<SVGGElement>(".cnc-gantry")!;
    const ease = (x: number) => x * x * (3 - 2 * x);
    function tick(now: number) {
      const el = now - start;
      const n = Math.floor(el / CYCLE) % SHAPES.length;
      const t = (el % CYCLE) / CYCLE;
      if (n !== lastShape) { lastShape = n; setShape(n); }
      const len = cut!.getTotalLength();
      const file = Math.min(1, t / PHASES[0]);
      const p = t < PHASES[0] ? 0 : Math.min(1, (t - PHASES[0]) / (PHASES[1] - PHASES[0]));
      const lift = t < PHASES[1] ? 0 : t < PHASES[2] ? ease((t - PHASES[1]) / (PHASES[2] - PHASES[1])) : 1;
      const out = t > 0.95 ? (t - 0.95) / 0.05 : 0;
      svg!.style.setProperty("--file", String(file * (1 - out)));
      svg!.style.setProperty("--p", String(p));
      svg!.style.setProperty("--lift", String(lift * (1 - out)));
      svg!.style.setProperty("--fade", String(1 - out));
      const pt = cut!.getPointAtLength(len * (p || 0.0001));
      const home = { x: 410, y: 70 };
      const at = p > 0 && p < 1 ? pt : t < PHASES[0] ? home : { x: pt.x + (home.x - pt.x) * lift, y: pt.y + (home.y - pt.y) * lift };
      spindle.setAttribute("transform", `translate(${at.x},${at.y})`);
      gantry.setAttribute("transform", `translate(0,${at.y})`);
      setPhase(t < PHASES[0] ? 0 : t < PHASES[1] ? 1 : 2);
      if (seen) raf = requestAnimationFrame(tick);
    }
    io.observe(svg);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  const d = paths[shape];
  return (
    <figure className="cnc">
      <svg ref={root} viewBox="0 0 480 360" role="img" aria-label={label} className="cnc-svg">
        {/* the bed and the sheet */}
        <rect x="40" y="40" width="400" height="300" rx="14" className="cnc-bed" />
        <rect x="70" y="60" width="340" height="260" rx="6" className="cnc-sheet" />
        {Array.from({ length: 7 }, (_, k) => <line key={k} x1="80" x2="400" y1={84 + k * 36} y2={84 + k * 36 + 6} className="cnc-grain" />)}
        {/* the file, the cut, the piece */}
        <path d={d} className="cnc-file" />
        <path ref={cutRef} d={d} pathLength={1} className="cnc-cut" />
        <path d={d} className="cnc-hole" />
        <g className="cnc-piece">
          <path d={d} className="cnc-piece-shadow" />
          <path d={d} className="cnc-piece-glass" />
          <path d="M210,150 L236,124 M218,170 L256,132" className="cnc-glint" />
        </g>
        {/* the machine */}
        <g className="cnc-gantry"><rect x="24" y="-9" width="432" height="18" rx="9" /></g>
        <g className="cnc-spindle">
          <rect x="-15" y="-60" width="30" height="44" rx="7" className="cnc-motor" />
          <rect x="-4" y="-18" width="8" height="18" className="cnc-bit" />
          <circle r="5" className="cnc-tip" />
          <g className="cnc-dust">
            <circle cx="10" cy="4" r="2" /><circle cx="-9" cy="7" r="1.6" /><circle cx="4" cy="11" r="1.4" />
          </g>
        </g>
      </svg>
      <ol className="cnc-steps" aria-hidden="true">
        {steps.map((s, i) => <li key={s} className={i === phase ? "on" : undefined}><span className="hand">{i + 1}</span> {s}</li>)}
      </ol>
    </figure>
  );
}
