"use client";

import { useEffect, useRef, useState } from "react";
import { scrollProgress, scrollTargets, toneColor, toneIndex } from "@/lib/lightsOn";
import { approach, frameDt } from "@/lib/scrollScene";
import { Btn } from "@/components/site/Btn";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import "./roomDemos.css";

/**
 * A bathroom that starts in the dark (clean shapes, Galerie tokens). While the drawing scrolls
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
  const choices = useRef<HTMLDivElement>(null);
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
      const t = target(), was = { ...shown };
      if (reduce) { shown.on = t.on; shown.tone = t.tone; }
      else { shown.on = approach(shown.on, t.on, dt); shown.tone = approach(shown.tone, t.tone, dt); }
      if (shown.on !== was.on || shown.tone !== was.tone) paint();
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

  // after the effect above: a tone picked early needs the lamp running
  useEarlyTaps(choices);

  const pick = (i: number) => {
    picked.current = i;
    setChosen(i);
    setTone(i);
    kick.current();
  };

  return (
    <section ref={ref} className="pg-block lights">
      <div className="wrap">
        <div className="lights-copy">
          <h2>{h2}</h2>
          <p className="lede">{sub}</p>
          <div ref={choices} data-early="" className="lights-tones" role="group" aria-label={h2}>
            {tones.map((t, i) => (
              <button
                key={t} type="button" onClick={() => pick(i)} aria-pressed={chosen === i}
                className={`lights-tone${i === tone ? " on" : ""}`}
              >
                <span className={`lights-dot t${i}`} aria-hidden="true" />{t}
              </button>
            ))}
          </div>
          <Btn plain href={hrefs[tone]}>{cta} · {tones[tone]}</Btn>
        </div>
        <svg ref={svgRef} viewBox="0 0 480 360" className="lights-svg" role="img" aria-label={label}>
          <defs>
            <filter id="lights-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22" /></filter>
          </defs>
          {/* the room: wall, tiles, a vanity with its basin and tap, a plant pot */}
          <rect x="0" y="0" width="480" height="360" className="lights-wall" />
          {Array.from({ length: 5 }, (_, k) => <line key={`h${k}`} x1="0" x2="480" y1={60 + k * 50} y2={60 + k * 50} className="lights-tile" />)}
          {Array.from({ length: 7 }, (_, k) => <line key={`v${k}`} x1={60 + k * 60} x2={60 + k * 60} y1="0" y2="260" className="lights-tile" />)}
          <rect x="90" y="258" width="300" height="102" className="lights-vanity" />
          <ellipse cx="240" cy="262" rx="74" ry="13" className="lights-basin" />
          <path d="M240 234 V252 M240 234 H254" className="lights-tap" />
          <rect x="408" y="214" width="34" height="78" className="lights-pot" />
          <path d="M425 214 V176 M425 196 L410 180 M425 188 L440 172" className="lights-tap" />
          {/* the dark */}
          <rect x="0" y="0" width="480" height="360" className="lights-night" />
          {/* the light behind the mirror, then the mirror */}
          <ellipse cx="240" cy="124" rx="112" ry="118" className="lights-glow" filter="url(#lights-blur)" />
          <path d="M166 200 V112 A74 74 0 0 1 314 112 V200 Z" className="lights-mirror" />
          <path d="M184 190 V114 A56 56 0 0 1 296 114 V190 Z" className="lights-sheen" />
        </svg>
      </div>
    </section>
  );
}
