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
const PHASES = [0.14, 0.7, 0.86]; // file shown, cut done, piece lifted (share of one shape's scroll)
const HOME = { x: 410, y: 70 };

/**
 * A CNC machine drawing driven by the scroll: the section is pinned while
 * the reader scrolls through four cuts. For each one the file appears as a
 * dashed line, the spindle follows it while the cut line grows, then the
 * piece lifts out of the sheet. Scrolling back runs it backwards. Under
 * reduced motion the section is not pinned and shows the finished piece.
 */
export function CncCut({ steps, label }: { steps: string[]; label: string }) {
  const root = useRef<SVGSVGElement>(null);
  const cutRef = useRef<SVGPathElement>(null);
  const [shape, setShape] = useState(0);
  const [phase, setPhase] = useState(2);
  const paths = useMemo(() => SHAPES.map((pts) => spline(pts, true)), []);

  useEffect(() => {
    const svg = root.current, cut = cutRef.current;
    const track = svg?.closest<HTMLElement>(".cnc-section");
    if (!svg || !cut || !track) return;
    const finished = () => {
      for (const [k, v] of [["--file", "1"], ["--p", "1"], ["--lift", "1"], ["--fade", "1"]]) svg.style.setProperty(k, v);
    };
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) { finished(); return; }

    const spindle = svg.querySelector<SVGGElement>(".cnc-spindle")!;
    const gantry = svg.querySelector<SVGGElement>(".cnc-gantry")!;
    const ease = (x: number) => x * x * (3 - 2 * x);
    let raf = 0, lastShape = -1, lastPhase = -1, lastT = -1;

    function draw() {
      raf = 0;
      const r = track!.getBoundingClientRect();
      const run = r.height - innerHeight; // scroll distance while pinned
      const total = run > 0 ? Math.min(1, Math.max(0, -r.top / run)) : 1;
      if (total === lastT) return;
      lastT = total;
      // the last shape ends exactly at the bottom, finished
      const x = Math.min(total * SHAPES.length, SHAPES.length - 1e-6);
      const n = Math.floor(x);
      const t = x - n;
      if (n !== lastShape) { lastShape = n; setShape(n); }

      const file = Math.min(1, t / PHASES[0]);
      const p = t < PHASES[0] ? 0 : Math.min(1, (t - PHASES[0]) / (PHASES[1] - PHASES[0]));
      const lift = t < PHASES[1] ? 0 : t < PHASES[2] ? ease((t - PHASES[1]) / (PHASES[2] - PHASES[1])) : 1;
      svg!.style.setProperty("--file", String(file));
      svg!.style.setProperty("--p", String(p));
      svg!.style.setProperty("--lift", String(lift));
      svg!.style.setProperty("--fade", "1");
      svg!.style.setProperty("--n", String(n));
      svg!.style.setProperty("--total", String(total));

      const len = cut!.getTotalLength();
      const pt = cut!.getPointAtLength(len * (p || 0.0001));
      const at = p > 0 && p < 1 ? pt : t < PHASES[0] ? HOME : { x: pt.x + (HOME.x - pt.x) * lift, y: pt.y + (HOME.y - pt.y) * lift };
      spindle.setAttribute("transform", `translate(${at.x},${at.y})`);
      gantry.setAttribute("transform", `translate(0,${at.y})`);
      const ph = t < PHASES[0] ? 0 : t < PHASES[1] ? 1 : 2;
      if (ph !== lastPhase) { lastPhase = ph; setPhase(ph); }
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(draw); };
    // the path is swapped by React when the shape changes; redraw once it is in the DOM
    const mo = new MutationObserver(() => { lastT = -1; onScroll(); });
    mo.observe(cut, { attributes: true, attributeFilter: ["d"] });
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    onScroll();
    return () => { mo.disconnect(); removeEventListener("scroll", onScroll); removeEventListener("resize", onScroll); cancelAnimationFrame(raf); };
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
      <div className="cnc-meta" aria-hidden="true">
        <ol className="cnc-steps">
          {steps.map((s, i) => <li key={s} className={i === phase ? "on" : undefined}><span className="hand">{i + 1}</span> {s}</li>)}
        </ol>
        <ol className="cnc-count">
          {SHAPES.map((_, i) => <li key={i} className={i < shape ? "done" : i === shape ? "on" : undefined} />)}
        </ol>
      </div>
    </figure>
  );
}
