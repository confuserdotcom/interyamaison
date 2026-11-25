"use client";

import type { ReactNode } from "react";

export const SWATCH: Record<string, string> = {
  brass: "var(--brass)", oak: "#C9A77C", walnut: "#7A5238", black: "var(--ink)", none: "transparent",
  clear: "var(--sky)", bronze: "#E6CBAA", smoked: "#BDB7B2",
  warm: "#ffd49a", neutral: "#fff0dc", cool: "#dfeeff",
};

export function Choice<T extends string>({ name, ids, value, label, swatch, onPick }: {
  name: string; ids: readonly T[]; value: T; label: (id: T) => string; swatch?: (id: T) => string; onPick: (id: T) => void;
}) {
  return (
    <div className="chips">
      {ids.map((id) => (
        <label key={id} className="chip">
          <input type="radio" name={name} checked={value === id} onChange={() => onPick(id)} />
          <span>{swatch && <b style={{ background: swatch(id) }} />}{label(id)}</span>
        </label>
      ))}
    </div>
  );
}

export function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <label className="chip">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function Slider({ label, value, min, max, step = 1, unit = "cm", onChange }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (n: number) => void;
}) {
  return (
    <label className="slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} disabled={min >= max} onChange={(e) => onChange(+e.target.value)} />
      <output>{value}{unit && ` ${unit}`}</output>
    </label>
  );
}

/**
 * A panel group. A `zoom` group (frame and glass, lighting) asks for the
 * close-up when it opens or when something in it is picked; it is let go
 * when no zoom group is left open. Opening any other group asks for the room.
 */
export function Group({ title, open = false, zoom = false, onZoom, children }: {
  title: string; open?: boolean; zoom?: boolean; onZoom?: (on: boolean) => void; children: ReactNode;
}) {
  return (
    <details
      className="group" open={open} data-zoom={zoom || undefined}
      onChangeCapture={zoom ? () => onZoom?.(true) : undefined}
      onToggle={(e) => {
        const d = e.currentTarget as HTMLDetailsElement;
        if (zoom) onZoom?.(!!d.parentElement?.querySelector("details[data-zoom][open]"));
        else if (d.open) onZoom?.(false);
      }}
    >
      <summary>{title}</summary>
      <div className="group-body">{children}</div>
    </details>
  );
}
