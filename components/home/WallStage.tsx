"use client";

import { useEffect, useRef, useState } from "react";

type Words = { label: string; width: string; height: string; lightSwitch: string };

/**
 * The wall and its switch. The switch is the only thing that turns the light on or off.
 * Sent lit, so the picture is complete without scripts; once they run, and while the wall is still
 * off screen, the light goes off and waits for the visitor. A wall already on screen stays lit:
 * a light that goes out by itself in front of someone looks broken.
 */
export function WallStage({ words: w }: { words: Words }) {
  const stage = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState(true);
  useEffect(() => {
    const top = stage.current?.getBoundingClientRect().top ?? 0;
    if (top <= innerHeight) return;
    const id = requestAnimationFrame(() => setLit(false));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div ref={stage} className="wall-stage" data-lit={lit} data-reveal>
      {/* the picture is one image for a screen reader; the switch stays outside it, or it could not be reached */}
      <div className="wall-picture" role="img" aria-label={w.label}>
        <svg className="wall-lines" viewBox="0 0 320 250" aria-hidden="true">
          {/* width, above the mirror */}
          <line x1="120" y1="38" x2="200" y2="38" />
          <line x1="120" y1="33" x2="120" y2="43" />
          <line x1="200" y1="33" x2="200" y2="43" />
          {/* height of the centre above the floor */}
          <line x1="232" y1="90" x2="232" y2="240" />
          <line x1="227" y1="90" x2="237" y2="90" />
          <line x1="227" y1="240" x2="237" y2="240" />
          <line x1="204" y1="90" x2="224" y2="90" />
        </svg>
        <div className="wall-piece">
          <span className="wall-mirror" />
          <span className="wall-label wall-label-w">{w.width}</span>
          <span className="wall-label wall-label-h">{w.height}</span>
        </div>
        <div className="wall-dim" />
        <div className="piece-glow" />
      </div>
      <button type="button" className="wall-switch" role="switch" aria-checked={lit} aria-label={w.lightSwitch} onClick={() => setLit((on) => !on)}>
        <span className="wall-switch-key" aria-hidden="true" />
      </button>
    </div>
  );
}
