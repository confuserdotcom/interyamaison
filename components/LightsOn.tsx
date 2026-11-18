"use client";

import { useEffect, useRef, useState } from "react";
import { blob, ellipse, line, rect } from "@/lib/sketch";
import { Sk } from "./Sk";

/** glow colour for cool, neutral and warm light */
const TONES: [number, number, number][] = [[198, 222, 255], [255, 241, 214], [255, 196, 120]];
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const clamp = (x: number) => Math.min(1, Math.max(0, x));

/**
 * A bathroom drawing that starts in the dark. As the section scrolls through
 * the screen the backlit mirror switches on, then its light moves from cool
 * to warm. Not pinned: it plays during the normal scroll past the section.
 */
export function LightsOn({ h2, sub, tones, hrefs, cta, label }: {
  h2: string; sub: string; tones: string[]; hrefs: string[]; cta: string; label: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const [tone, setTone] = useState(2);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = (on: number, t: number) => {
      const c = t < 0.5 ? mix(TONES[0], TONES[1], t * 2) : mix(TONES[1], TONES[2], (t - 0.5) * 2);
      el.style.setProperty("--on", on.toFixed(3));
      el.style.setProperty("--glow", `rgb(${c.join(",")})`);
      setTone(Math.round(t * 2));
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { apply(1, 1); return; }
    let raf = 0;
    const draw = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const p = clamp((innerHeight * 0.9 - r.top) / (r.height * 0.95));
      apply(clamp(p / 0.35), clamp((p - 0.42) / 0.45));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(draw); };
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    draw();
    return () => { removeEventListener("scroll", onScroll); removeEventListener("resize", onScroll); cancelAnimationFrame(raf); };
  }, []);

  return (
    <section ref={ref} className="page-block lights">
      <div className="wrap">
        <div className="lights-copy">
          <h2>{h2}</h2>
          <p className="lede">{sub}</p>
          <ol className="lights-tones" aria-hidden="true">
            {tones.map((t, i) => <li key={t} className={i === tone ? "on" : undefined}><span className={`lights-dot t${i}`} />{t}</li>)}
          </ol>
          <a className="btn" href={hrefs[tone]}>{cta} · {tones[tone]}</a>
        </div>
        <svg viewBox="0 0 480 360" className="lights-svg" role="img" aria-label={label}>
          <defs>
            <filter id="lights-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22" /></filter>
          </defs>
          {/* the room */}
          <rect x="0" y="0" width="480" height="360" rx="18" className="lights-wall" />
          {Array.from({ length: 5 }, (_, k) => <line key={`h${k}`} x1="0" x2="480" y1={60 + k * 50} y2={60 + k * 50} className="lights-tile" />)}
          {Array.from({ length: 7 }, (_, k) => <line key={`v${k}`} x1={60 + k * 60} x2={60 + k * 60} y1="0" y2="260" className="lights-tile" />)}
          <Sk pts={rect(240, 300, 300, 84, 8, 40)} closed seed={2} fill="var(--butter)" solid w={2.2} />
          <Sk pts={line([110, 300], [370, 300])} seed={3} w={1.4} double={false} c="var(--muted)" />
          <Sk pts={ellipse(240, 262, 74, 13, 40)} closed seed={4} fill="var(--paper)" solid w={2} />
          <Sk pts={line([240, 232], [240, 250])} seed={5} w={3} double={false} />
          <Sk pts={line([240, 232], [252, 232])} seed={6} w={3} double={false} />
          <Sk pts={rect(424, 200, 34, 92, 6, 30)} closed seed={7} fill="var(--blush)" solid w={2} />
          <Sk pts={line([400, 152], [448, 152])} seed={8} w={2.4} double={false} />
          {/* the dark */}
          <rect x="0" y="0" width="480" height="360" rx="18" className="lights-night" />
          {/* the light behind the mirror, then the mirror */}
          <ellipse cx="240" cy="124" rx="112" ry="118" className="lights-glow" filter="url(#lights-blur)" />
          <Sk pts={blob(240, 124, 84, 94, 60, 9)} closed seed={9} fill="var(--sky)" solid w={2.4} />
          <ellipse cx="240" cy="124" rx="70" ry="80" className="lights-sheen" />
          <path d="M200,86 L226,60 M206,108 L246,68" className="lights-glint" />
        </svg>
      </div>
    </section>
  );
}
