"use client";
import type { ReactNode } from "react";

/** a row of choices, one picked: the same look and keyboard as the wall's own choices (boiserie.css) */
export function Picks<T extends string>({ name, legend, list, names, value, look = "text", onPick, onSoon, draw }: {
  name: string; legend: string; list: readonly T[]; names: Record<string, string>; value: T; look?: "text" | "wood" | "shape" | "tone";
  onPick: (v: T) => void; /** the pointer is on it: a good time to fetch its picture */ onSoon?: (v: T) => void; draw?: (v: T) => ReactNode;
}) {
  return (
    <fieldset className="cp-group">
      <legend>{legend}{look !== "text" && <b>{names[value]}</b>}</legend>
      <div className="cp-row">
        {list.map((v) => (
          <label key={v} className={`cp-pick cp-pick--${look}`} title={look === "text" ? undefined : names[v]} onPointerEnter={() => onSoon?.(v)}>
            <input type="radio" name={name} value={v} checked={value === v} aria-label={names[v]} onChange={() => onPick(v)} />
            <span data-wood={look === "wood" ? v : undefined} data-tone={look === "tone" ? v : undefined}>{draw ? draw(v) : look === "text" ? names[v] : null}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
