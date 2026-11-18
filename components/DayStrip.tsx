"use client";

import { useCallback, useEffect, useRef } from "react";
import { dayProgress, hands, holdFor, hourAt, hourLabel, trackShift } from "@/lib/atelierDay";
import type { Locale } from "@/lib/site";
import { Rise } from "./Rise";
import { atelierArt } from "./atelierArt";
import { useScrollScene } from "./useScrollScene";

const target = (r: DOMRect, _vw: number, vh: number) => [dayProgress(r.top, r.height, vh)];

/**
 * "A day at the atelier": the six scenes in a film strip that slides
 * sideways as the page scrolls, while a clock runs from 8 h to 18 h. The
 * strip is held on screen only as long as the slide takes (about a screen of
 * scroll on a computer), so every scene is seen whole. Without scripts, or
 * with reduced motion, it is a row the reader can swipe through, and the
 * clock shows the end of the day.
 */
export function DayStrip({ h2, items, lang }: { h2: string; items: { t: string; d: string }[]; lang: Locale }) {
  const root = useRef<HTMLElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLOListElement>(null);
  const hourHand = useRef<SVGLineElement>(null);
  const minuteHand = useRef<SVGLineElement>(null);
  const label = useRef<HTMLSpanElement>(null);

  const paint = useCallback(([p]: number[], still?: boolean) => {
    const s = root.current, v = view.current, t = track.current;
    // reduced motion: leave the strip as a row to swipe through, the clock at the end of the day
    if (!s || !v || !t || still) return;
    // hold the strip on screen for as long as it takes to slide past
    const hold = `${Math.round(holdFor(t.scrollWidth, v.clientWidth))}px`;
    if (s.style.getPropertyValue("--hold") !== hold) s.style.setProperty("--hold", hold);
    s.dataset.driven = "1";
    t.style.transform = `translate3d(${trackShift(p, t.scrollWidth, v.clientWidth).toFixed(1)}px,0,0)`;
    const h = hourAt(p), a = hands(h);
    hourHand.current?.setAttribute("transform", `rotate(${a.hour.toFixed(1)} 40 40)`);
    minuteHand.current?.setAttribute("transform", `rotate(${a.minute.toFixed(1)} 40 40)`);
    if (label.current) label.current.textContent = hourLabel(h, lang);
    v.dataset.p = p.toFixed(3);
  }, [lang]);

  useScrollScene(root, target, paint, 0.25);

  // draw all six scenes as the strip arrives, so none slides past half drawn
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      el.querySelectorAll(".draw").forEach((d) => d.classList.add("in"));
      io.disconnect();
    }, { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const end = hands(18);
  return (
    <section ref={root} className="page-block tone-cream daystrip">
      <div className="daystrip-stage">
      <div className="wrap daystrip-head">
        <Rise text={h2} />
        <div className="daystrip-clock" aria-hidden="true">
          <svg viewBox="0 0 80 80">
            <circle cx="40" cy="40" r="34" className="daystrip-face" />
            {Array.from({ length: 12 }, (_, i) => (
              <line key={i} x1="40" y1="9" x2="40" y2={i % 3 ? 13 : 16} transform={`rotate(${i * 30} 40 40)`} className="daystrip-tick" />
            ))}
            <line ref={hourHand} x1="40" y1="40" x2="40" y2="22" className="daystrip-hour" transform={`rotate(${end.hour} 40 40)`} />
            <line ref={minuteHand} x1="40" y1="40" x2="40" y2="13" className="daystrip-minute" transform={`rotate(${end.minute} 40 40)`} />
            <circle cx="40" cy="40" r="3.2" className="daystrip-pin" />
          </svg>
          <span ref={label} className="hand daystrip-time">{hourLabel(18, lang)}</span>
        </div>
      </div>
      <div ref={view} className="daystrip-view">
        <ol ref={track} className="daystrip-track">
          {items.map((it, i) => (
            <li key={it.t} className="daystrip-frame">
              <div className="draw day-art">
                <svg viewBox="0 0 480 340" aria-hidden="true">{atelierArt[i]}</svg>
              </div>
              <h3><span className="hand page-n">{i + 1}</span> {it.t}</h3>
              <p>{it.d}</p>
            </li>
          ))}
        </ol>
      </div>
      </div>
    </section>
  );
}
