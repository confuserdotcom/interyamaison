"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { type Pt, arch, blob, ellipse, jitter, line, mix, poly, rect, rotate, sparkle, spline, translate } from "@/lib/sketch";
import { type Locale, dicts } from "@/lib/site";
import { Sk } from "./Sk";

gsap.registerPlugin(ScrollTrigger);

// One outline, four lives: a sheet of paper, a sheet of glass, a mirror, a mirror on its wall.
const MAIN: Pt[][] = [
  rotate(rect(300, 300, 300, 380, 6), -6, 300, 300),
  rect(300, 300, 400, 460, 4),
  arch(300, 300, 300, 440),
  arch(300, 205, 200, 290),
];
const FRAME: Pt[][] = [arch(300, 300, 334, 474), arch(300, 205, 226, 316)];
const FILLS = ["#FFFFFF", "#D6E6EF", "#C5DCEA", "#C5DCEA"];

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (n: number) => n * n * (3 - 2 * n);

export function Journey({ lang }: { lang: Locale }) {
  const t = dicts[lang].journey;
  const root = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const q = <T extends Element>(s: string) => el.querySelector<T>(s)!;
    const o1 = q<SVGPathElement>("[data-j=o1]"), o2 = q<SVGPathElement>("[data-j=o2]");
    const fill = q<SVGPathElement>("[data-j=fill]");
    const f1 = q<SVGPathElement>("[data-j=frame]");
    const groups = [0, 1, 2, 3].map((i) => el.querySelectorAll<SVGGElement>(`[data-g="${i}"]`));
    const colour = gsap.utils.interpolate(FILLS);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const state = { pos: 0 };
    let boil = 0, last = -1;

    const paint = () => {
      const pos = state.pos;
      const i = Math.min(2, Math.floor(pos));
      // rest on each drawing, move between them
      const k = smooth(clamp((pos - i - 0.18) / 0.64));
      const pts = mix(MAIN[i], MAIN[i + 1], k);
      o1.setAttribute("d", spline(jitter(pts, 1.5, 1 + boil * 13), true));
      o2.setAttribute("d", spline(jitter(pts, 2.2, 2 + boil * 29), true));
      fill.setAttribute("d", spline(jitter(translate(pts, 7, 9), 2.2, 5 + boil * 17), true));
      fill.style.fill = colour((i + k) / 3);
      const fk = i < 2 ? 0 : k;
      f1.setAttribute("d", spline(jitter(mix(FRAME[0], FRAME[1], fk), 1.4, 3 + boil * 7), true));
      const fv = clamp((pos - 1.45) / 0.4);
      f1.style.opacity = `${fv > 0 ? 1 : 0}`;
      f1.style.strokeDashoffset = `${1 - fv}`;
      groups.forEach((set, g) => {
        const v = clamp(1 - Math.abs(pos - g) / 0.5);
        set.forEach((n) => {
          n.style.opacity = `${Math.min(1, v * 3)}`;
          n.style.strokeDashoffset = `${1 - v}`;
        });
      });
      const s = Math.round(pos);
      if (s !== last) { last = s; setStep(s); }
    };

    paint();
    const tween = gsap.to(state, {
      pos: 3, ease: "none", onUpdate: paint,
      scrollTrigger: { trigger: el, start: "top top", end: "bottom bottom", scrub: reduce ? true : 0.6 },
    });
    const id = reduce ? 0 : window.setInterval(() => {
      if (!ScrollTrigger.isInViewport(el) || document.hidden) return;
      boil = (boil + 1) % 4;
      paint();
    }, 170);
    return () => { clearInterval(id); tween.scrollTrigger?.kill(); tween.kill(); };
  }, []);

  return (
    <section ref={root} className="journey" id="atelier">
      <div className="journey-pin">
        <div className="wrap journey-grid">
          <div className="journey-copy">
            <h2>{t.h2}</h2>
            <ol>
              {t.steps.map((s, i) => (
                <li key={s.t} className={i === step ? "on" : ""} aria-current={i === step ? "step" : undefined}>
                  <span className="hand num">{i + 1}</span>
                  <div>
                    <h3>{s.t}</h3>
                    <p>{s.d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <svg className="journey-stage" viewBox="0 0 600 600" role="img" aria-label={t.alt}>
            {/* 4 · the wall behind the mirror */}
            <g data-g="3">
              <Sk pts={blob(300, 255, 232, 214, 72, 4)} fill="var(--blush)" w={0} />
            </g>

            <path data-j="fill" className="sk-fill j-fill" />
            <path data-j="frame" className="j-frame" pathLength={1} />
            <path data-j="o1" className="j-line" />
            <path data-j="o2" className="j-line sk-line2" />

            {/* 1 · the sketch on paper */}
            <g data-g="0" transform="rotate(-6 300 300)">
              <Sk pts={arch(300, 295, 130, 200, 40)} closed seed={31} c="var(--brass-ink)" w={2} />
              <Sk pts={line([392, 198], [392, 394])} seed={32} w={1.4} double={false} c="var(--muted)" />
              <Sk pts={line([384, 198], [400, 198])} seed={33} w={1.4} double={false} c="var(--muted)" />
              <Sk pts={line([384, 394], [400, 394])} seed={34} w={1.4} double={false} c="var(--muted)" />
              <Sk pts={line([236, 420], [364, 420])} seed={35} w={1.4} double={false} c="var(--muted)" />
              <text className="hand" x="404" y="304" fontSize="26">180</text>
              <text className="hand" x="286" y="452" fontSize="26">80</text>
              <Sk pts={line([424, 506], [498, 428])} seed={36} w={11} c="var(--butter)" double={false} />
              <Sk pts={line([424, 506], [498, 428])} seed={36} w={1.6} c="var(--ink)" amp={2.4} />
              <Sk pts={line([413, 517], [424, 506])} seed={37} w={5} double={false} />
            </g>

            {/* 2 · the cut */}
            <g data-g="1">
              <Sk pts={arch(300, 300, 300, 440)} closed dashed seed={41} c="var(--brass-ink)" w={2.2} />
              <Sk pts={line([138, 176], [186, 128])} seed={42} w={2.4} c="#fff" double={false} />
              <Sk pts={line([150, 212], [226, 136])} seed={43} w={3.4} c="#fff" double={false} />
              <Sk pts={ellipse(452, 300, 11, 11, 16)} closed seed={44} amp={0.6} fill="var(--butter)" />
              <Sk pts={line([461, 291], [532, 226])} seed={45} w={7} c="var(--brass)" double={false} />
              <Sk pts={sparkle(478, 356, 11)} closed seed={46} amp={0.5} w={1.6} double={false} />
              <Sk pts={sparkle(438, 250, 7)} closed seed={47} amp={0.4} w={1.6} double={false} />
            </g>

            {/* 3 · the frame */}
            <g data-g="2">
              <Sk pts={line([210, 232], [262, 180])} seed={51} w={2.4} c="#fff" double={false} />
              <Sk pts={line([226, 268], [306, 188])} seed={52} w={3.4} c="#fff" double={false} />
              <Sk pts={sparkle(92, 150, 20)} closed seed={53} amp={0.7} fill="var(--butter)" w={1.8} double={false} />
              <Sk pts={sparkle(520, 214, 14)} closed seed={54} amp={0.5} fill="var(--blush)" w={1.8} double={false} />
              <Sk pts={sparkle(506, 470, 18)} closed seed={55} amp={0.6} fill="var(--sage)" w={1.8} double={false} />
              <Sk pts={sparkle(84, 430, 11)} closed seed={56} amp={0.5} w={1.6} double={false} />
            </g>

            {/* 4 · on the wall, above the console */}
            <g data-g="3">
              <Sk pts={line([258, 152], [288, 122])} seed={61} w={2} c="#fff" double={false} />
              <Sk pts={line([266, 180], [310, 136])} seed={62} w={3} c="#fff" double={false} />
              <Sk pts={line([136, 430], [464, 430])} seed={63} />
              <Sk pts={line([144, 445], [456, 445])} seed={64} double={false} />
              <Sk pts={line([170, 446], [163, 546])} seed={65} />
              <Sk pts={line([430, 446], [437, 546])} seed={66} />
              <Sk pts={line([48, 547], [552, 547])} seed={67} c="var(--muted)" w={1.6} />
              <Sk pts={rect(214, 420, 76, 17, 3, 28)} closed seed={68} amp={0.8} fill="var(--sage)" solid w={1.8} double={false} />
              <Sk pts={rect(208, 404, 58, 14, 3, 24)} closed seed={69} amp={0.8} fill="var(--sky)" solid w={1.8} double={false} />
              <Sk pts={poly([[400, 376], [388, 330]])} seed={70} w={1.6} double={false} />
              <Sk pts={poly([[400, 376], [404, 316]])} seed={71} w={1.6} double={false} />
              <Sk pts={poly([[400, 376], [416, 338]])} seed={72} w={1.6} double={false} />
              <Sk pts={ellipse(387, 324, 8, 8, 12)} closed seed={73} amp={0.6} fill="var(--blush)" solid w={1.6} double={false} />
              <Sk pts={ellipse(404, 309, 8, 8, 12)} closed seed={74} amp={0.6} fill="var(--butter)" solid w={1.6} double={false} />
              <Sk pts={ellipse(418, 332, 7, 7, 12)} closed seed={75} amp={0.6} fill="var(--blush)" solid w={1.6} double={false} />
              <Sk pts={blob(400, 402, 19, 28, 24, 6)} closed seed={76} amp={0.7} fill="var(--butter)" solid />
            </g>
          </svg>
        </div>
      </div>
    </section>
  );
}
