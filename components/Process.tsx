"use client";

import { useEffect, useRef, useState } from "react";
import { Rise } from "./Rise";
import { stepArt } from "./pageArt";

type Step = { t: string; d: string };

/**
 * How a mirror is made, in four drawn steps. On wide screens the section
 * holds still while you scroll: each step draws itself in as it comes up,
 * and the list on the side follows. On phones the steps simply stack.
 */
export function Process({ h2, sub, steps, id = "fabrication", thread }: { h2: string; sub: string; steps: Step[]; id?: string; thread?: string }) {
  const root = useRef<HTMLElement>(null);
  const [on, setOn] = useState(0);
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    // gsap loads on demand, so it never sits in a page's first-load JavaScript
    let mm: { revert: () => void } | undefined;
    let dead = false;
    Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([{ default: gsap }, { ScrollTrigger }]) => {
      if (dead) return;
      gsap.registerPlugin(ScrollTrigger);
      const m = gsap.matchMedia();
      m.add("(min-width: 901px) and (prefers-reduced-motion: no-preference)", () => {
        setPinned(true);
        const st = ScrollTrigger.create({
          trigger: el, start: "top top", end: "bottom bottom",
          onUpdate: (s) => setOn(Math.min(steps.length - 1, Math.floor(s.progress * steps.length))),
        });
        return () => { st.kill(); setPinned(false); };
      });
      mm = m;
    });
    return () => { dead = true; mm?.revert(); };
  }, [steps.length]);

  // on phones, each drawing draws itself the first time it is seen
  useEffect(() => {
    const el = root.current;
    if (!el || pinned) return;
    const arts = el.querySelectorAll<HTMLElement>(".process-art");
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }, { threshold: 0.3 });
    arts.forEach((a) => io.observe(a));
    return () => io.disconnect();
  }, [pinned]);

  return (
    <section ref={root} id={id} className={`process${pinned ? " is-pinned" : ""}`} style={{ "--steps": steps.length } as React.CSSProperties}>
      {thread && (
        <>
          <i className="mark" data-thread={thread} style={{ left: "98.5%", top: "1%" }} />
          <i className="mark" data-thread={thread} style={{ left: "98.5%", top: "97%" }} />
        </>
      )}
      <div className="process-stage">
        <div className="wrap process-grid">
          <div className="process-copy">
            <Rise text={h2} />
            <p className="lede">{sub}</p>
            <ol className="process-list">
              {steps.map((s, i) => (
                <li key={s.t} className={pinned && i === on ? "on" : undefined} aria-current={pinned && i === on ? "step" : undefined}>
                  <span className="hand process-n">{i + 1}</span>
                  <div>
                    <h3>{s.t}</h3>
                    <p>{s.d}</p>
                  </div>
                  {!pinned && (
                    <svg className="process-art draw" viewBox="0 0 320 300" aria-hidden="true">{stepArt[i]}</svg>
                  )}
                </li>
              ))}
            </ol>
          </div>
          {pinned && (
            <div className="process-canvas" aria-hidden="true">
              {stepArt.slice(0, steps.length).map((art, i) => (
                <svg key={i} viewBox="0 0 320 300" className={`process-art draw${i === on ? " in" : ""}`}>{art}</svg>
              ))}
              <p className="hand process-count">{on + 1} / {steps.length}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
