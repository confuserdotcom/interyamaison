"use client";

import { useEffect, useRef, useState } from "react";
import { blob, ellipse, line, rect } from "@/lib/sketch";
import { scrollProgress, scrollTargets, toneColor, toneIndex } from "@/lib/lightsOn";
import { approach, frameDt } from "@/lib/scrollScene";
import { Sk } from "./Sk";

/**
 * A bathroom drawing that starts in the dark. While the drawing scrolls
 * through the screen the backlit mirror switches on, then its light moves
 * from cool to warm. Not pinned. The three tones are buttons: picking one
 * lights the mirror in that tone and keeps it, whatever the scroll does, and
 * the main button opens the configurator in the tone shown.
 */
export function LightsOn({ h2, sub, tones, hrefs, cta, label }: {
  h2: string; sub: string; tones: string[]; hrefs: string[]; cta: string; label: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  /** a tone the reader picked; null while the scroll decides */
  const picked = useRef<number | null>(null);
  const kick = useRef<() => void>(() => {});
  const [tone, setTone] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current, svg = svgRef.current;
    if (!el || !svg) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const shown = { on: reduce ? 1 : 0, tone: reduce ? 1 : 0 };
    let raf = 0, lastIdx = -1, last = 0;
    const paint = () => {
      el.style.setProperty("--on", shown.on.toFixed(3));
      el.style.setProperty("--glow", `rgb(${toneColor(shown.tone).join(",")})`);
      const idx = picked.current ?? toneIndex(shown.tone);
      if (idx !== lastIdx) { lastIdx = idx; setTone(idx); }
    };
    const target = () => {
      const r = svg.getBoundingClientRect();
      const t = reduce ? { on: 1, tone: 1 } : scrollTargets(scrollProgress(r.top, r.height, innerHeight));
      if (picked.current !== null) return { on: 1, tone: picked.current / 2 };
      return t;
    };
    const frame = (now: number) => {
      raf = 0;
      const dt = last ? frameDt(now, last) : 1 / 60;
      last = now;
      const t = target();
      if (reduce) { shown.on = t.on; shown.tone = t.tone; }
      else { shown.on = approach(shown.on, t.on, dt); shown.tone = approach(shown.tone, t.tone, dt); }
      paint();
      if (shown.on !== t.on || shown.tone !== t.tone) raf = requestAnimationFrame(frame); else last = 0;
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
    kick.current = wake;
    addEventListener("scroll", wake, { passive: true });
    addEventListener("resize", wake);
    paint();
    wake();
    return () => { removeEventListener("scroll", wake); removeEventListener("resize", wake); cancelAnimationFrame(raf); };
  }, []);

  const pick = (i: number) => {
    picked.current = i;
    setChosen(i);
    setTone(i);
    kick.current();
  };

  return (
    <section ref={ref} className="page-block lights">
      <div className="wrap">
        <div className="lights-copy">
          <h2>{h2}</h2>
          <p className="lede">{sub}</p>
          <div className="lights-tones" role="group" aria-label={h2}>
            {tones.map((t, i) => (
              <button
                key={t} type="button" onClick={() => pick(i)} aria-pressed={chosen === i}
                className={`lights-tone${i === tone ? " on" : ""}`}
              >
                <span className={`lights-dot t${i}`} aria-hidden="true" />{t}
              </button>
            ))}
          </div>
          <a className="btn" href={hrefs[tone]}>{cta} · {tones[tone]}</a>
        </div>
        <svg ref={svgRef} viewBox="0 0 480 360" className="lights-svg" role="img" aria-label={label}>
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
