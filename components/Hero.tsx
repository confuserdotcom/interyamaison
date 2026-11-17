"use client";

import { useEffect, useRef, useState } from "react";
import { blob, ellipse, sparkle } from "@/lib/sketch";
import { type Locale, dicts, shapeIds } from "@/lib/site";
import { MirrorSketch } from "./MirrorSketch";
import { Sk } from "./Sk";
import { Thread } from "./Thread";

export function Hero({ lang }: { lang: Locale }) {
  const t = dicts[lang];
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const root = useRef<HTMLElement>(null);

  // the hero is on screen from the start: draw it as soon as scripts run
  useEffect(() => { root.current?.classList.add("in"); }, []);

  useEffect(() => {
    if (paused || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setI((n) => (n + 1) % shapeIds.length), 3200);
    return () => clearInterval(id);
  }, [paused]);

  const shape = shapeIds[i];

  return (
    <section ref={root} className="hero draw">
      <Thread group="hero" start="top top" end="bottom 55%" />
      <div className="wrap hero-grid">
        <div className="hero-copy">
          <h1>
            {t.hero.h1[0]}
            <span className="scribbled">
              {t.hero.h1[1]}
              <svg viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true">
                <path className="sk-line" pathLength={1} d="M4 14C40 6 78 20 118 11S196 5 232 13S280 16 296 9" />
              </svg>
              <i data-thread="hero" />
            </span>
            {t.hero.h1[2]}
          </h1>
          <p className="lede">{t.hero.sub}</p>
          <div className="actions">
            <a className="btn" href="#sur-mesure">{t.hero.primary}</a>
            <a className="btn btn-line" href="#rendez-vous">{t.hero.secondary}</a>
          </div>
        </div>

        <div className="hero-art">
          <MirrorSketch shape={shape} alive={!paused} label={t.hero.alt}>
            <Sk pts={blob(285, 325, 212, 236, 72, 3)} fill="var(--blush)" w={0} i={3} />
            <Sk pts={ellipse(436, 96, 44, 44, 28)} fill="var(--butter)" w={0} amp={2} i={9} />
            <Sk pts={blob(92, 486, 66, 56, 40, 5)} fill="var(--sage)" w={0} i={10} />
            <Sk pts={sparkle(66, 150, 17)} closed seed={21} amp={0.6} w={1.8} double={false} i={11} />
            <Sk pts={sparkle(470, 262, 12)} closed seed={22} amp={0.5} w={1.8} double={false} i={12} />
            <Sk pts={sparkle(126, 74, 9)} closed seed={23} amp={0.4} w={1.6} double={false} i={13} />
          </MirrorSketch>
          <p className="hand hero-note" aria-hidden="true">
            <span key={shape}>{t.config.shapes[shape].toLowerCase()}&nbsp;?</span>
          </p>
          <button className="hero-pause hand" type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? t.hero.play : t.hero.pause}>
            {paused ? "▶" : "❙❙"}
          </button>
        </div>
      </div>
      <i className="mark" data-thread="hero" style={{ left: "44%", top: "60%" }} />
      <i className="mark" data-thread="hero" data-loop style={{ left: "52%", top: "68%" }} />
      <i className="mark" data-thread="hero" style={{ left: "43%", top: "88%" }} />
      <i className="mark" data-thread="hero" style={{ left: "50%", top: "100%" }} />
    </section>
  );
}
