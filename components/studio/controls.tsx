"use client";

import { type CSSProperties, type ReactNode, useRef, useState } from "react";

export const SWATCH: Record<string, string> = {
  brass: "var(--brass)", silver: "#c9ccd0", oak: "#C9A77C", walnut: "#7A5238", white: "#f2eee6", black: "var(--ink)", none: "transparent",
  clear: "var(--sky)", bronze: "#E6CBAA", smoked: "#BDB7B2",
  warm: "#ffd49a", neutral: "#fff0dc", cool: "#dfeeff",
};

export function Choice<T extends string>({ name, ids, value, label, swatch, icon, face, tiles, onPick }: {
  name: string; ids: readonly T[]; value: T; label: (id: T) => string; swatch?: (id: T) => string;
  /** a small picture before the label, e.g. a frame's outline (decorative: the label names it) */
  icon?: (id: T) => ReactNode;
  /** writes the label in the look it names, e.g. a lettering in its own hand */
  face?: (id: T) => CSSProperties;
  /** a grid of small pictures with their names under them, instead of a row of words */
  tiles?: boolean;
  onPick: (id: T) => void;
}) {
  return (
    <div className={tiles ? "chips tiles" : "chips"}>
      {ids.map((id) => (
        <label key={id} className="chip">
          <input type="radio" name={name} checked={value === id} onChange={() => onPick(id)} />
          <span>{swatch && <b style={{ background: swatch(id) }} />}{icon?.(id)}{face ? <i className="chip-face" style={face(id)}>{label(id)}</i> : label(id)}</span>
        </label>
      ))}
    </div>
  );
}

export function Toggle({ on, label, short, icon, onChange }: {
  on: boolean; label: string;
  /** on a phone, over the view: a picture and a shorter word, so the controls fit one row; the full label is still what is read */
  short?: string; icon?: ReactNode;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="chip">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {icon}
        {short ? <><i className="t-long">{label}</i><i className="t-short" aria-hidden="true">{short}</i></> : label}
      </span>
    </label>
  );
}

export function Slider({ label, value, min, max, step = 1, unit = "cm", typed = false, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string; typed?: boolean; onChange: (n: number) => void;
}) {
  return (
    <div className="slider">
      <label>
        {/* the unit is part of the name too: Chrome ignores aria-valuetext on a native slider, Safari reads it */}
        <span>{label}{unit && <span className="sr-only"> ({unit})</span>}</span>
        <input
          type="range" min={min} max={max} step={step} value={value} disabled={min >= max}
          aria-valuetext={unit ? `${value} ${unit}` : undefined} onChange={(e) => onChange(+e.target.value)}
        />
      </label>
      {/* a screen reader hears the value from the slider itself; the printed one would repeat it */}
      {typed ? <CmInput label={label} value={value} min={min} max={max} unit={unit} onChange={onChange} /> : <output aria-hidden="true">{value}{unit && ` ${unit}`}</output>}
    </div>
  );
}

/** a number typed in cm: applied on Enter or when the field is left, kept inside its range */
function CmInput({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit: string; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const apply = () => {
    if (draft === null) return;
    const n = Math.round(Number(draft.replace(",", ".")));
    setDraft(null);
    if (Number.isFinite(n) && draft.trim() !== "") onChange(Math.min(max, Math.max(min, n)));
  };
  return (
    <span className="cm-input">
      <input
        type="text" inputMode="numeric" aria-label={`${label} (${unit})`} value={draft ?? String(value)}
        onChange={(e) => setDraft(e.target.value)} onBlur={apply}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } if (e.key === "Escape") setDraft(null); }}
      />
      <span aria-hidden="true">{unit}</span>
    </span>
  );
}

/** a family of choices: a small title, then its drop-downs one under the other */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="opts" aria-label={title}>
      <p className="tag" aria-hidden="true">{title}</p>
      {children}
    </section>
  );
}

/** on a desk the page scrolls: clear of the site's header, and of the price bar at the foot */
const DESK_TOP = 90, DESK_FOOT = 96;

/**
 * Another drop-down closing above moves the one just opened up: it is brought back into view once both have
 * settled. On a phone the panel scrolls inside its sheet, and only it: the page under it stays where it is.
 */
function bringUp(d: HTMLDetailsElement) {
  const title = d.querySelector("summary")!, sheet = d.closest<HTMLElement>(".studio-panel");
  const own = sheet && getComputedStyle(sheet).overflowY === "auto" ? sheet : null;
  const steps = sheet?.querySelector(".tab-list");
  /** how far the title is from its place: under the steps in a phone's sheet, anywhere in sight on a desk */
  const far = () => {
    const { top, bottom } = title.getBoundingClientRect();
    const under = steps?.getBoundingClientRect().bottom;
    if (own) return top - (under ?? own.getBoundingClientRect().top);
    // the steps stick under the header there
    const clear = Math.max(DESK_TOP, under ?? 0);
    return top < clear ? top - clear : Math.max(0, bottom - (window.innerHeight - DESK_FOOT));
  };
  // Aimed again on every frame: the drop-down that closes meanwhile moves this one, and a smooth scroll of
  // the browser's, aimed once, ended with the title behind the steps or off the screen (CON-457)
  const ms = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 400;
  const end = performance.now() + ms, stop = new AbortController();
  // the visitor's own scroll or tap wins
  for (const e of ["pointerdown", "wheel", "touchmove", "keydown"]) window.addEventListener(e, () => stop.abort(), { signal: stop.signal, passive: true });
  let last = performance.now(), frames = 0;
  const step = () => {
    if (stop.signal.aborted || !d.open) { stop.abort(); return; }
    const now = performance.now(), left = end - now;
    const part = left <= 16 ? 1 : Math.min(1, (3 * (now - last)) / left);
    last = now;
    (own ?? window).scrollBy({ top: far() * part, behavior: "instant" });
    // in place, and nothing opens or closes any more: on a slow phone those movements can start late
    const moving = document.getAnimations().some((a) => (a.effect as KeyframeEffect | null)?.pseudoElement === "::details-content");
    if (part < 1 || moving || ++frames < 3) requestAnimationFrame(step); else keep();
  };
  // A slow phone can draw several still frames before the drop-down above has closed: the title then went up
  // behind the steps and stayed there. Any change of size in the next seconds puts it back (CON-460)
  const keep = () => {
    const sizes = new ResizeObserver(() => { if (d.open) (own ?? window).scrollBy({ top: far(), behavior: "instant" }); });
    for (const f of d.closest(".tab-panel")?.querySelectorAll("details") ?? []) sizes.observe(f);
    const timer = window.setTimeout(() => stop.abort(), 5000);
    stop.signal.addEventListener("abort", () => { sizes.disconnect(); window.clearTimeout(timer); });
  };
  requestAnimationFrame(step);
}

/**
 * One choice as a drop-down: its name, what is chosen now, and the ways to change it once open.
 * Closed, the panel reads as the piece's own description. The drop-downs of a step share a `name`, so
 * the browser closes one when another opens. A `zoom` one (frame, glass, light) asks for the close-up
 * when it opens or when something in it is picked; the room comes back when none is left open.
 */
export function Fold({ id, step = "piece", title, value, swatch, open = false, zoom = false, onZoom, children }: {
  id: string; step?: string; title: string; value: ReactNode; swatch?: string; open?: boolean; zoom?: boolean; onZoom?: (on: boolean) => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details
      ref={ref} className="fold" name={`fold-${step}`} open={open} data-fold={id} data-zoom={zoom || undefined}
      onChangeCapture={zoom ? () => onZoom?.(true) : undefined}
      onToggle={(e) => {
        const d = e.currentTarget as HTMLDetailsElement;
        if (zoom) onZoom?.(!!d.closest(".tab-panel")?.querySelector("details[data-zoom][open]"));
        else if (d.open) onZoom?.(false);
      }}
    >
      <summary onClick={() => window.setTimeout(() => { if (ref.current?.open) bringUp(ref.current); }, 0)}>
        <span className="fold-t">{title}</span>
        <span className="fold-v">{swatch && <b style={{ background: swatch }} />}<span>{value}</span></span>
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}

/**
 * Tabs in task order. Every panel stays in the page (hidden when not shown), so what the visitor
 * set in one is never lost; arrows, Home and End move between tabs, as screen readers expect.
 */
export function Tabs<T extends string>({ label, tabs, value, onPick }: {
  label: string; tabs: { id: T; title: string; icon?: ReactNode; body: ReactNode }[]; value: T; onPick: (id: T) => void;
}) {
  const go = (i: number) => {
    const t = tabs[(i + tabs.length) % tabs.length];
    onPick(t.id);
    document.getElementById(`tab-${t.id}`)?.focus();
  };
  const at = tabs.findIndex((t) => t.id === value);
  return (
    <div className="tabs">
      <div role="tablist" aria-label={label} className="tab-list">
        {tabs.map((t) => (
          <button
            key={t.id} id={`tab-${t.id}`} type="button" role="tab" className="tab"
            aria-selected={t.id === value} aria-controls={`tabpanel-${t.id}`} tabIndex={t.id === value ? 0 : -1}
            onClick={() => onPick(t.id)}
            onKeyDown={(e) => {
              const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
              if (to === undefined) return;
              e.preventDefault();
              go(to);
            }}
          >
            {t.icon}<span className="tab-name">{t.title}</span>
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} id={`tabpanel-${t.id}`} role="tabpanel" aria-labelledby={`tab-${t.id}`} className="tab-panel" hidden={t.id !== value}>
          {t.body}
        </div>
      ))}
    </div>
  );
}
