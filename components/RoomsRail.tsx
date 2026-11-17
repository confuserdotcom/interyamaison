"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { Dict } from "@/lib/site";
import { DrawOnView } from "./DrawOnView";
import { Rise } from "./Rise";
import { roomsArt } from "./roomsArt";

gsap.registerPlugin(ScrollTrigger);

/**
 * The three drawn rooms. On wide screens the section holds still and the
 * rooms slide past sideways as you scroll; on phones they simply stack.
 */
export function RoomsRail({ rooms }: { rooms: Dict["rooms"] }) {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = section.current, rail = track.current;
    if (!el || !rail) return;
    const mm = gsap.matchMedia();
    mm.add("(min-width: 901px) and (prefers-reduced-motion: no-preference)", () => {
      el.classList.add("is-pinned");
      const distance = () => Math.max(0, rail.scrollWidth - window.innerWidth);
      const tl = gsap.timeline({
        scrollTrigger: { trigger: el, start: "top top", end: "bottom bottom", scrub: 0.8, invalidateOnRefresh: true },
      });
      tl.to(rail, { x: () => -distance(), ease: "none" }, 0);
      if (bar.current) tl.fromTo(bar.current, { scaleX: 0 }, { scaleX: 1, ease: "none" }, 0);
      // each room tilts gently as it passes the middle of the screen
      rail.querySelectorAll<HTMLElement>(".room svg").forEach((svg, i) => {
        tl.fromTo(svg, { rotate: i % 2 ? 2.5 : -2.5, y: 24 }, { rotate: 0, y: 0, ease: "sine.inOut", duration: 0.5 }, i * 0.25);
      });
      return () => el.classList.remove("is-pinned");
    });
    return () => mm.revert();
  }, []);

  return (
    <section ref={section} className="rooms" id="pieces">
      <i className="mark" data-thread="page" style={{ left: "98.5%", top: "2%" }} />
      <i className="mark" data-thread="page" style={{ left: "98.5%", top: "80%" }} />
      <i className="mark" data-thread="page" data-loop style={{ left: "52%", top: "96%" }} />
      <div className="rooms-stage">
        <div className="wrap rooms-head">
          <Rise text={rooms.h2} />
          <span className="rooms-progress" aria-hidden="true"><span ref={bar} /></span>
        </div>
        <div ref={track} className="rooms-track">
          {rooms.items.map((it, i) => (
            <DrawOnView key={it.t} className="room">
              <svg viewBox="0 0 360 380" aria-hidden="true">{roomsArt[i]}</svg>
              <div className="room-text">
                <span className="hand room-n">{i + 1} / {rooms.items.length}</span>
                <h3>{it.t}</h3>
                <p>{it.d}</p>
              </div>
            </DrawOnView>
          ))}
        </div>
      </div>
    </section>
  );
}
