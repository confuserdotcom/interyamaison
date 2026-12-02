"use client";

import { useState } from "react";
import { DAY_HOUR, EVENING_HOUR, daylight } from "@/lib/daylight";
import { LIMITS, isRound, sizeLimits, thicknessIds, toneIds } from "@/lib/mirror";
import { widthRange } from "@/lib/customOutline";
import { type Locale, dicts, shapeName } from "@/lib/site";
import {
  PIECE_LIMITS, artFrames, neonBackings, neonFonts, paperColors, patterns, woodStyles, woods,
  WOOD_HEX, PAPER_HEX, ART_FRAME_HEX,
} from "@/lib/shop/pieces";
import { PRESETS } from "@/lib/neon/spectrum";
import { NeonPicker, tubePresets } from "@/components/neon/NeonPicker";
import { Choice, Group, SWATCH, Slider, Toggle } from "./controls";
import { CustomShape } from "./CustomShape";
import { PL } from "./studioCopy";
import type { StudioState } from "./useStudioState";
import { NO_OPTIONS_OFF, type OptionsOff, allowed } from "@/lib/shop/options";

/** what the piece is: its words or picture, size, finish and light (tab 1, "Pièce") */
export function PiecePanel({ lang, st, off = NO_OPTIONS_OFF }: { lang: Locale; st: StudioState; off?: OptionsOff }) {
  const t = dicts[lang];
  const s = t.studio;
  const pl = PL[lang];
  const { piece, setPiece, spec, set, view, show, setClose } = st;
  const round = isRound(spec.shape);
  // "Votre dessin" picked before any design exists: the import and the draw pad show
  const [ownOpen, setOwnOpen] = useState(false);
  // a mirror no wider or taller than this wall leaves room for
  const fit = sizeLimits(spec);
  // the visitor's own design: the widths it can be made at
  const designWidths = spec.shape === "custom" && spec.custom ? widthRange(spec.custom, fit) : null;

  if (piece?.kind === "neon") {
    return (
      <>
        <Group title={pl.groups.piece} open onZoom={setClose}>
          {!piece.image && (
            <label className="text-field">
              <span>{pl.neon.text}</span>
              <textarea rows={2} maxLength={PIECE_LIMITS.neon.text} value={piece.text} onChange={(e) => setPiece({ text: e.target.value.slice(0, PIECE_LIMITS.neon.text) || " " })} />
              <small>{pl.neon.textHelp}</small>
            </label>
          )}
          {piece.image && <p className="studio-note">{pl.neon.drawing}</p>}
          {!piece.image && (
            <fieldset>
              <legend>{pl.neon.font}</legend>
              <Choice name="font" ids={neonFonts} value={piece.font} label={(id) => pl.neon.fonts[id]} onPick={(font) => setPiece({ font })} />
            </fieldset>
          )}
          <NeonPicker
            lang={lang} value={piece.color} presets={tubePresets([...PRESETS, "rgb"], lang)} onChange={(color) => setPiece({ color })}
            glow={piece.glow} onGlow={(glow) => setPiece({ glow })} evening={daylight(view.hour).evening} onEvening={(evening) => show({ hour: evening ? EVENING_HOUR : DAY_HOUR })}
          />
        </Group>
        <Group title={pl.groups.size} open onZoom={setClose}>
          <Slider label={s.width} value={piece.width} min={PIECE_LIMITS.neon.width[0]} max={PIECE_LIMITS.neon.width[1]} step={5} onChange={(width) => setPiece({ width })} />
          <fieldset>
            <legend>{pl.neon.backing}</legend>
            <Choice name="backing" ids={neonBackings} value={piece.backing} label={(id) => pl.neon.backings[id]} onPick={(backing) => setPiece({ backing })} />
            <div className="chips gap-top"><Toggle on={piece.outdoor} label={pl.neon.outdoor} onChange={(outdoor) => setPiece({ outdoor })} /></div>
          </fieldset>
        </Group>
      </>
    );
  }

  if (piece?.kind === "art") {
    return (
      <Group title={pl.groups.piece} open onZoom={setClose}>
        <Slider label={s.width} value={piece.width} min={PIECE_LIMITS.art.width[0]} max={PIECE_LIMITS.art.width[1]} step={5} onChange={(width) => setPiece({ width })} />
        <Slider label={s.height} value={piece.height} min={PIECE_LIMITS.art.height[0]} max={PIECE_LIMITS.art.height[1]} step={5} onChange={(height) => setPiece({ height })} />
        <button type="button" className="text-btn" onClick={() => setPiece({ width: piece.height, height: piece.width })}>{s.rotate}</button>
        <fieldset>
          <legend>{pl.art.frame}</legend>
          <Choice name="aframe" ids={artFrames} value={piece.frame} label={(id) => pl.art.frames[id]} swatch={(id) => ART_FRAME_HEX[id]} onPick={(frame) => setPiece({ frame })} />
        </fieldset>
      </Group>
    );
  }

  if (piece?.kind === "wood") {
    return (
      <Group title={pl.groups.piece} open onZoom={setClose}>
        <fieldset>
          <legend>{pl.wood.style}</legend>
          <Choice name="wstyle" ids={woodStyles} value={piece.style} label={(id) => pl.wood.styles[id]} onPick={(style) => setPiece({ style })} />
        </fieldset>
        <fieldset>
          <legend>{pl.wood.wood}</legend>
          <Choice name="wood" ids={woods} value={piece.wood} label={(id) => pl.wood.woods[id]} swatch={(id) => WOOD_HEX[id]} onPick={(wood) => setPiece({ wood })} />
        </fieldset>
        <Slider label={s.width} value={piece.width} min={PIECE_LIMITS.wood.width[0]} max={PIECE_LIMITS.wood.width[1]} step={10} onChange={(width) => setPiece({ width })} />
        <Slider label={s.height} value={piece.height} min={PIECE_LIMITS.wood.height[0]} max={PIECE_LIMITS.wood.height[1]} step={10} onChange={(height) => setPiece({ height })} />
        {piece.style === "slats" && <div className="chips gap-top"><Toggle on={piece.led} label={pl.wood.led} onChange={(led) => setPiece({ led })} /></div>}
      </Group>
    );
  }

  if (piece?.kind === "wallpaper") {
    return (
      <Group title={pl.groups.piece} open onZoom={setClose}>
        <fieldset>
          <legend>{pl.paper.pattern}</legend>
          <Choice name="pattern" ids={piece.image ? patterns : patterns.filter((x) => x !== "custom")} value={piece.pattern} label={(id) => pl.paper.patterns[id]} onPick={(pattern) => setPiece({ pattern })} />
        </fieldset>
        {piece.pattern !== "custom" && (
          <fieldset>
            <legend>{pl.paper.color}</legend>
            <Choice name="pcolor" ids={paperColors} value={piece.color} label={(id) => pl.paper.colors[id]} swatch={(id) => PAPER_HEX[id]} onPick={(color) => setPiece({ color })} />
          </fieldset>
        )}
        <Slider label={pl.paper.area} value={piece.area} min={PIECE_LIMITS.wallpaper.area[0]} max={PIECE_LIMITS.wallpaper.area[1]} unit="m²" onChange={(area) => setPiece({ area })} />
        <div className="chips gap-top"><Toggle on={piece.hanging} label={pl.paper.hanging} onChange={(hanging) => setPiece({ hanging })} /></div>
      </Group>
    );
  }

  // the mirror
  return (
    <>
      <Group title={s.groups.shape} open onZoom={setClose}>
        <fieldset>
          <legend>{t.config.shape}</legend>
          <Choice
            name="shape" ids={allowed("shape", off)} value={ownOpen && !spec.custom ? "custom" : spec.shape} label={(id) => shapeName(t, id)}
            onPick={(shape) => {
              // the visitor's own design: picked again if there is one, else the way to make one opens
              setOwnOpen(shape === "custom");
              if (shape !== "custom" || spec.custom) set({ shape });
            }}
          />
        </fieldset>
        {(spec.shape === "custom" || ownOpen) && (
          <fieldset>
            <legend>{s.custom.legend}</legend>
            <CustomShape s={s.custom} width={spec.width} limits={fit} onShape={(custom, width) => set({ shape: "custom", custom, width })} />
          </fieldset>
        )}
        <fieldset>
          <legend>{s.dimensions}</legend>
          {designWidths ? (
            <>
              {/* a design keeps its proportions: the height follows the width */}
              <Slider label={s.width} value={spec.width} min={designWidths[0]} max={designWidths[1]} step={1} onChange={(width) => set({ width })} />
              <p className="custom-height">{s.height} : {spec.height} cm</p>
            </>
          ) : (
            <>
              <Slider label={round ? s.diameterLabel : s.width} value={spec.width} min={fit.width[0]} max={fit.width[1]} step={LIMITS.step} onChange={(width) => set({ width })} />
              {!round && <Slider label={s.height} value={spec.height} min={fit.height[0]} max={fit.height[1]} step={LIMITS.step} onChange={(height) => set({ height })} />}
            </>
          )}
          {!round && (
            <button
              type="button" className="text-btn"
              onClick={() => set(designWidths && spec.custom
                // a design turns a quarter round: its corners swap axes
                ? { custom: { mm: spec.custom.mm.map(([x, y]) => [-y, x] as [number, number]) }, width: spec.height }
                : { width: spec.height, height: spec.width })}
            >{s.rotate}</button>
          )}
        </fieldset>
        <fieldset>
          <legend>{s.qty}</legend>
          <Slider label={s.qtyLabel} value={spec.qty} min={LIMITS.qty[0]} max={LIMITS.qty[1]} unit="" onChange={(qty) => set({ qty })} />
        </fieldset>
      </Group>

      <Group title={s.groups.finish} zoom onZoom={setClose}>
        <fieldset>
          <legend>{t.config.frame}</legend>
          <Choice
            name="frame" ids={allowed("frame", off)} value={spec.frame} swatch={(id) => SWATCH[id]}
            label={(id) => (id === "none" ? s.noFrame : t.config.frames[id])} onPick={(frame) => set({ frame })}
          />
        </fieldset>
        {spec.frame !== "none" && (
          <fieldset>
            <legend>{s.thickness}</legend>
            <Choice name="thickness" ids={thicknessIds} value={spec.thickness} label={(id) => s.thicknesses[id]} onPick={(thickness) => set({ thickness })} />
          </fieldset>
        )}
        <fieldset>
          <legend>{t.config.glass}</legend>
          <Choice name="glass" ids={allowed("glass", off)} value={spec.glass} label={(id) => t.config.glasses[id]} swatch={(id) => SWATCH[id]} onPick={(glass) => set({ glass })} />
          <div className="chips gap-top">
            <Toggle on={spec.bevel} label={s.bevel} onChange={(bevel) => set({ bevel })} />
            <Toggle on={spec.antifog} label={t.config.fog} onChange={(antifog) => set({ antifog })} />
            <Toggle on={view.steam} label={s.steam} onChange={(steam) => show({ steam })} />
          </div>
        </fieldset>
      </Group>

      <Group title={s.groups.light} zoom onZoom={setClose}>
        <fieldset>
          <legend>{t.config.led}</legend>
          <Choice name="led" ids={allowed("led", off)} value={spec.led} label={(id) => s.leds[id]} onPick={(led) => set({ led })} />
        </fieldset>
        {spec.led !== "none" && (
          <fieldset>
            <legend>{s.tone}</legend>
            <Choice name="tone" ids={toneIds} value={spec.tone} label={(id) => s.tones[id]} swatch={(id) => SWATCH[id]} onPick={(tone) => set({ tone })} />
          </fieldset>
        )}
      </Group>
    </>
  );
}
