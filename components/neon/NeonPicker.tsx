"use client";

import { neonText } from "@/lib/neon/spacing";
import { useId, useState } from "react";
import {
  type NeonColor, RGB, TUBES, colorLabel, hueHex, hueOf, isTube, nearestLed, neonHex, parseNeonColor, tube,
} from "@/lib/neon/spectrum";

import type { NeonFont } from "@/lib/neon/fonts";
import { neonCssFont } from "./faces";
import "./neon.css";

type Lang = "fr" | "en";
export type Preset = { id: NeonColor; label: string; swatch: string; extra?: string };

const COPY = {
  fr: {
    color: "Couleur", presets: "Couleurs les plus demandées", more: "Toutes les couleurs", hue: "Teinte", hex: "Code couleur",
    hexHelp: "6 chiffres ou lettres, ex. ff4fa0", tubes: "Tubes LED", near: "Tube LED le plus proche", tube: "Tube LED",
    far: "teinte ajustée à l’atelier", take: "Prendre ce tube", glow: "Luminosité", day: "Jour", night: "Soir", light: "Éclairage de la pièce",
  },
  en: {
    color: "Colour", presets: "Most asked-for colours", more: "All colours", hue: "Hue", hex: "Colour code",
    hexHelp: "6 digits or letters, e.g. ff4fa0", tubes: "LED tubes", near: "Nearest LED tube", tube: "LED tube",
    far: "tint adjusted at the atelier", take: "Use this tube", glow: "Brightness", day: "Day", night: "Evening", light: "Room light",
  },
};

/** the tube presets every neon picker starts with: the most asked-for tubes and the colour-changing one */
export function tubePresets(ids: readonly NeonColor[], lang: Lang): Preset[] {
  return ids.map((id) => ({ id, label: colorLabel(id, lang), swatch: id === "rgb" ? RGB.swatch : neonHex(id) }));
}

/**
 * The neon colour picker, the same on a product page and in the studio: a row of
 * presets, then every tube, a hue wheel and a typed colour code; under it the real
 * LED tube the sign will be made with. Brightness and day/evening show only where
 * there is a preview to change.
 */
export function NeonPicker({ lang, value, onChange, presets, name = "ncolor", title, glow, onGlow, evening, onEvening, preview, font = "script" }: {
  lang: Lang;
  value: NeonColor;
  onChange: (c: NeonColor) => void;
  presets: Preset[];
  name?: string;
  /** the picker's title, when it is not the sign's one colour (a two-colour sign's second line) */
  title?: string;
  glow?: number;
  onGlow?: (n: number) => void;
  evening?: boolean;
  onEvening?: (on: boolean) => void;
  /** words shown lit in a small swatch of wall, when the page has no 3D view */
  preview?: string;
  /** the lettering those words are written in */
  font?: NeonFont;
}) {
  const t = COPY[lang];
  const id = useId();
  const inPresets = presets.some((p) => p.id === value);
  const [open, setOpen] = useState(!inPresets);
  const [draft, setDraft] = useState<string | null>(null);
  const hex = neonHex(value);
  const hue = hueOf(value);
  const near = value === "rgb" ? null : nearestLed(value);
  const own = isTube(value) ? tube(value)! : null;

  const commitHex = () => {
    if (draft === null) return;
    const c = parseNeonColor(draft);
    setDraft(null);
    if (c) onChange(c);
  };
  const light = onEvening && (
    <div className="chips np-light" role="radiogroup" aria-label={t.light}>
      <label className="chip"><input type="radio" name={`${name}-light`} checked={!evening} onChange={() => onEvening(false)} /><span>{t.day}</span></label>
      <label className="chip"><input type="radio" name={`${name}-light`} checked={!!evening} onChange={() => onEvening(true)} /><span>{t.night}</span></label>
    </div>
  );
  const hueText = (h: number) => `${t.hue} ${h}°, ${t.near[0].toLowerCase()}${t.near.slice(1)} : ${nearestLed(hueHex(h)).tube.label[lang]}`;

  return (
    <div className="neon-picker" data-neon-picker>
      <fieldset className="np-presets">
        <legend>{title ?? t.color} : <b data-neon-label>{colorLabel(value, lang)}</b></legend>
        <div className="np-row" role="radiogroup" aria-label={t.presets}>
          {presets.map((p) => (
            <label key={p.id} className="np-swatch" title={p.label}>
              <input type="radio" name={name} checked={value === p.id} onChange={() => onChange(p.id)} aria-label={p.extra ? `${p.label} (${p.extra})` : p.label} />
              <span style={{ background: p.swatch }} />
            </label>
          ))}
        </div>
      </fieldset>

      <details className="np-more" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>{t.more}</summary>
        <div className="np-body">
          <div className="np-row np-tubes" role="radiogroup" aria-label={t.tubes}>
            {TUBES.map((x) => (
              <label key={x.id} className="np-swatch np-small" title={x.label[lang]}>
                <input type="radio" name={`${name}-all`} checked={value === x.id} onChange={() => onChange(x.id)} aria-label={x.label[lang]} />
                <span style={{ background: x.hex }} />
              </label>
            ))}
          </div>
          <label className="np-hue">
            <span>{t.hue}</span>
            <input
              type="range" min={0} max={359} step={1} value={hue}
              aria-valuetext={hueText(hue)}
              onChange={(e) => onChange(parseNeonColor(hueHex(+e.target.value)) ?? value)}
            />
          </label>
          <label className="np-hex">
            <span>{t.hex}</span>
            <span className="np-hex-field">
              <i style={{ background: hex }} aria-hidden="true" />
              <span aria-hidden="true">#</span>
              <input
                type="text" inputMode="text" maxLength={7} spellCheck={false} autoComplete="off"
                aria-describedby={`${id}-hexhelp`}
                value={draft ?? hex.slice(1)}
                aria-invalid={draft !== null && draft.length >= 6 && !parseNeonColor(draft)}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commitHex}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commitHex(); } if (e.key === "Escape") setDraft(null); }}
              />
            </span>
            <small id={`${id}-hexhelp`}>{t.hexHelp}</small>
          </label>
        </div>
      </details>

      {near && (
        <p className="np-tube" data-nearest={near.tube.id} data-far={near.far || undefined} aria-live="polite">
          <i style={{ background: near.tube.hex }} aria-hidden="true" />
          <span>
            {own ? t.tube : t.near} : <b>{near.tube.label[lang]}</b>{near.tube.kelvin ? ` · ${near.tube.kelvin} K` : ""}
            {!own && near.far && <em> ({t.far})</em>}
          </span>
          {!own && <button type="button" className="text-btn" onClick={() => onChange(near.tube.id as NeonColor)}>{t.take}</button>}
        </p>
      )}

      {preview !== undefined ? (
        // the words lit on a swatch of wall, with the day/evening switch in its corner
        <div className="np-stage">
          <div className="np-preview" data-night={evening || undefined} aria-hidden="true">
            <span style={{ font: neonCssFont(font, "clamp(2.5rem, 7vw, 3.75rem)/1.15"), color: value === "rgb" ? undefined : hex, ["--np-glow" as string]: hex, opacity: 0.35 + 0.65 * ((glow ?? 100) / 100) }} data-rgb={value === "rgb" || undefined}>{neonText(font, preview)}</span>
          </div>
          {light}
        </div>
      ) : light}

      {onGlow && glow !== undefined && (
        <div className="slider">
          <label>
            <span>{t.glow}</span>
            <input type="range" min={20} max={100} step={5} value={glow} onChange={(e) => onGlow(+e.target.value)} />
          </label>
          <output>{glow} %</output>
        </div>
      )}

    </div>
  );
}
