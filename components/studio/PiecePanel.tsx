"use client";

import { useState } from "react";
import { DAY_HOUR, EVENING_HOUR, daylight } from "@/lib/daylight";
import {
  LIMITS, PANEL, type StudioOutlineId, fillIds, frameOutline, glassSize, hasPanel, isRound, isSquareOutline, sizeLimits, studioOutlineIds,
  thicknessIds, toneIds, withOutline,
} from "@/lib/mirror";
import { STEP, WORKS, type Wall, choose, finishColour, finishes, lights, offered, wallWords, why } from "@/lib/boiserie";
import { widthRange } from "@/lib/customOutline";
import { type Locale, dicts, shapeName } from "@/lib/site";
import {
  PIECE_LIMITS, artFrames, neonBackings, neonFonts, neonFx, madeOf, paperColors, patterns, woodOf, woodStyles, woods,
  WOOD_HEX, PAPER_HEX, ART_FRAME_HEX,
} from "@/lib/shop/pieces";
import { PRESETS } from "@/lib/neon/spectrum";
import { neonIconAts, neonIcons } from "@/lib/neon/icons";
import { neonCssFont } from "@/components/neon/faces";
import { NeonPicker, tubePresets } from "@/components/neon/NeonPicker";
import { Choice, Group, SWATCH, Slider, Toggle } from "./controls";
import { CustomShape } from "./CustomShape";
import { PL } from "./studioCopy";
import type { StudioState } from "./useStudioState";
import { NO_OPTIONS_OFF, type OptionsOff, allowed, wallOff } from "@/lib/shop/options";

/** the shape choices: none first, then the shapes (CON-266) */
const ICON_CHOICES = ["none", ...neonIcons] as const;

/** to the piece in hand, in the list: once it is drawn, which on a slow phone takes more than one frame */
const focusPiece = (tries = 60) => requestAnimationFrame(() => {
  const piece = document.querySelector<HTMLElement>('.onwall-piece[aria-pressed="true"]');
  if (piece) piece.focus();
  else if (tries > 0) focusPiece(tries - 1);
});

/** what the piece is: its words or picture, size, finish and light (tab 1, "Pièce") */
export function PiecePanel({ lang, st, off = NO_OPTIONS_OFF }: { lang: Locale; st: StudioState; off?: OptionsOff }) {
  const t = dicts[lang];
  const s = t.studio;
  const pl = PL[lang];
  const { piece, setPiece, spec, set, view, show, setClose } = st;
  // with a frame of its own outline (CON-71) the size is the panel's: one slider when it is as tall as wide
  const panel = hasPanel(spec);
  const round = panel ? isSquareOutline(spec.fo) : isRound(spec.shape);
  // "Votre dessin" picked before any design exists: the import and the draw pad show
  const [ownOpen, setOwnOpen] = useState(false);
  // a mirror no wider or taller than this wall leaves room for
  const fit = sizeLimits(spec);
  // the visitor's own design: the widths it can be made at
  const designWidths = !panel && spec.shape === "custom" && spec.custom ? widthRange(spec.custom, fit) : null;

  if (piece?.kind === "neon") {
    return (
      <>
        <Group title={pl.groups.piece} open onZoom={setClose}>
          {!piece.image && (
            <label className="text-field">
              <span>{pl.neon.text}</span>
              <textarea rows={3} maxLength={PIECE_LIMITS.neon.text} value={piece.text} onChange={(e) => setPiece({ text: e.target.value.slice(0, PIECE_LIMITS.neon.text) || " " })} />
              <small>{pl.neon.textHelp}</small>
            </label>
          )}
          {piece.image && <p className="studio-note">{pl.neon.drawing}</p>}
          {!piece.image && (
            <fieldset>
              <legend>{pl.neon.font}</legend>
              <Choice name="font" ids={neonFonts} value={piece.font} label={(id) => pl.neon.fonts[id]} face={(id) => ({ font: neonCssFont(id, "1.25rem/1.2") })} onPick={(font) => setPiece({ font })} />
            </fieldset>
          )}
          <NeonPicker
            lang={lang} value={piece.color} presets={tubePresets([...PRESETS, "rgb"], lang)} onChange={(color) => setPiece({ color })}
            glow={piece.glow} onGlow={(glow) => setPiece({ glow })} evening={daylight(view.hour).evening} onEvening={(evening) => show({ hour: evening ? EVENING_HOUR : DAY_HOUR })}
          />
          {/* a shape beside the words (CON-266): bent in the same tube */}
          {!piece.image && (
            <fieldset>
              <legend>{pl.neon.icon}</legend>
              <Choice name="icon" ids={ICON_CHOICES} value={piece.icon ?? "none"} label={(id) => pl.neon.icons[id]} onPick={(id) => setPiece({ icon: id === "none" ? undefined : id, ...(id === "none" ? { iconAt: undefined } : {}) })} />
              {piece.icon && (
                <div className="gap-top">
                  <Choice name="iconAt" ids={neonIconAts} value={piece.iconAt ?? "end"} label={(id) => pl.neon.iconAts[id]} onPick={(at) => setPiece({ iconAt: at === "start" ? "start" : undefined })} />
                </div>
              )}
            </fieldset>
          )}
          {/* a second colour, for the lines after the first (CON-264): only where it can be made */}
          {!piece.image && piece.color !== "rgb" && piece.text.includes("\n") && (
            <>
              <div className="chips"><Toggle on={!!piece.color2} label={pl.neon.two} onChange={(on) => setPiece({ color2: on ? (piece.color === "white" ? "pink" : "white") : undefined })} /></div>
              {piece.color2 && (
                <NeonPicker lang={lang} name="ncolor2" title={pl.neon.color2} value={piece.color2} presets={tubePresets(PRESETS, lang)} onChange={(color2) => setPiece({ color2 })} />
              )}
            </>
          )}
          <fieldset>
            <legend>{pl.neon.fx}</legend>
            <Choice name="fx" ids={neonFx} value={piece.fx} label={(id) => pl.neon.fxs[id]} onPick={(fx) => setPiece({ fx })} />
          </fieldset>
          {/* a view, not an option: the sign is ordered lit either way */}
          <div className="chips"><Toggle on={view.off} label={pl.neon.off} onChange={(off) => show({ off })} /></div>
        </Group>
        <Group title={pl.groups.size} open onZoom={setClose}>
          <Slider label={s.width} value={piece.width} min={PIECE_LIMITS.neon.width[0]} max={PIECE_LIMITS.neon.width[1]} step={5} onChange={(width) => setPiece({ width })} />
          <fieldset>
            <legend>{pl.neon.backing}</legend>
            <Choice name="backing" ids={neonBackings} value={piece.backing} label={(id) => pl.neon.backings[id]} onPick={(backing) => setPiece({ backing })} />
            <div className="chips gap-top">
              <Toggle on={piece.outdoor} label={pl.neon.outdoor} onChange={(outdoor) => { setPiece({ outdoor }); if (!outdoor) show({ facade: false }); }} />
              {/* a view, not an option (CON-267): the façade comes up at dusk, when a shop's sign is on */}
              {piece.outdoor && <Toggle on={view.facade} label={pl.neon.facade} onChange={(facade) => show(facade ? { facade, hour: EVENING_HOUR } : { facade })} />}
            </div>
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

  const made = piece?.kind === "wood" ? madeOf(piece) : null;
  if (made) {
    // the composed piece keeps its storage: here its style, its finish, its size and its light; the rest is chosen on the page it came from
    const w = wallWords(lang), info = WORKS[made.work], wall = wallOff(off);
    const change = (patch: Partial<Wall>) => setPiece(woodOf(choose(made, patch, wall).wall));
    return (
      <Group title={pl.groups.piece} open onZoom={setClose}>
        <fieldset>
          <legend>{pl.wood.style}</legend>
          <Choice name="mstyle" ids={offered("panel", wall).filter((v) => !why(made, "panel", v))} value={made.panel} label={(id) => w.panels[id]} onPick={(panel) => change({ panel })} />
        </fieldset>
        <fieldset>
          <legend>{lang === "fr" ? "Finition" : "Finish"}</legend>
          <Choice name="mfinish" ids={finishes(made, wall).filter((v) => !why(made, "wood", v))} value={made.wood} label={(id) => w.woods[id]} swatch={(id) => finishColour(id)} onPick={(wood) => change({ wood })} />
        </fieldset>
        <Slider label={s.width} value={made.width} min={info.width.min} max={info.width.max} step={STEP} onChange={(width) => change({ width })} />
        <Slider label={s.height} value={made.height} min={info.height.min} max={info.height.max} step={STEP} onChange={(height) => change({ height })} />
        <div className="chips gap-top">
          {lights.filter((l) => !why(made, "light", l)).map((l) => (
            <Toggle key={l} on={made.light.includes(l)} label={`LED, ${w.lights[l].toLocaleLowerCase(lang)}`} onChange={(on) => change({ light: on ? [...made.light, l] : made.light.filter((x) => x !== l) })} />
          ))}
        </div>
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
              <Slider label={round ? (panel && spec.fo === "square" ? s.width : s.diameterLabel) : s.width} value={spec.width} min={fit.width[0]} max={fit.width[1]} step={LIMITS.step} onChange={(width) => set({ width })} />
              {!round && <Slider label={s.height} value={spec.height} min={fit.height[0]} max={fit.height[1]} step={LIMITS.step} onChange={(height) => set({ height })} />}
            </>
          )}
          {panel && <GlassNote spec={spec} lang={lang} />}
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
          <Slider label={s.qtyLabel} value={spec.qty} min={LIMITS.qty[0]} max={Math.max(spec.qty, st.maxQty)} unit="" onChange={(qty) => set({ qty })} />
          {spec.qty > 1 && (
            <>
              {/* the set becomes as many pieces in the list above: the focus goes there, to the one now in hand */}
              <button
                type="button" className="btn btn--secondary" data-split aria-describedby="split-note" disabled={!st.canSplit}
                onClick={() => { st.split(); focusPiece(); }}
              >{pl.many.split}</button>
              <p id="split-note" className="studio-note">{st.canSplit ? pl.many.splitNote : pl.many.splitNot}</p>
            </>
          )}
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
        {spec.frame !== "none" && (
          <fieldset>
            <legend>{s.outline}</legend>
            <Choice
              name="outline" ids={studioOutlineIds} value={spec.fo} label={(id) => s.outlines[id]} icon={(id) => <OutlineIcon fo={id} />}
              // the glass keeps its size: the piece grows by the panel, or shrinks back to the glass
              onPick={(fo) => set(withOutline(spec, fo))}
            />
            {panel ? (
              <Slider
                label={s.panelMargin} value={spec.pm} step={PANEL.step} min={PANEL.margin[0]}
                max={Math.max(PANEL.margin[0], Math.min(PANEL.margin[1], Math.floor((Math.min(spec.width, spec.height) - PANEL.minGlass) / 2 / PANEL.step) * PANEL.step))}
                onChange={(pm) => set({ pm })}
              />
            ) : <small className="studio-note">{s.outlineHint}</small>}
          </fieldset>
        )}
        {/* frame extras (CON-84): what fills the panel, the glass raised on it, a second line */}
        {panel && (
          <fieldset>
            <legend>{s.fill}</legend>
            <Choice name="fill" ids={fillIds} value={spec.fill} label={(id) => s.fills[id]} onPick={(fill) => set({ fill })} />
          </fieldset>
        )}
        {spec.frame !== "none" && (
          <div className="chips gap-top">
            {panel && spec.fill === "panel" && <Toggle on={spec.raised} label={s.raised} onChange={(raised) => set({ raised })} />}
            <Toggle on={spec.double} label={s.double} onChange={(double) => set({ double })} />
          </div>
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
          <Choice name="led" ids={allowed("led", off)} value={spec.led} label={(id) => (panel ? s.ledsPanel : s.leds)[id]} onPick={(led) => set({ led })} />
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

/** the glass's own size inside its panel, for the visitor to see what the margin leaves */
function GlassNote({ spec, lang }: { spec: StudioState["spec"]; lang: Locale }) {
  const s = dicts[lang].studio;
  const g = glassSize(spec), w = Math.round(g.w), h = Math.round(g.h);
  return <p className="custom-height">{s.glassSize} : {isRound(spec.shape) ? s.diameter(w) : s.size(w, h)}</p>;
}

/** a frame outline drawn small, for its chip; "follow" shows a frame hugging a round glass */
function OutlineIcon({ fo }: { fo: StudioOutlineId }) {
  const pts = fo === "follow" ? frameOutline("round", 100, 100, 32) : frameOutline(fo, 100, fo === "arch" || fo === "oval" || fo === "organic" ? 130 : fo === "rect" || fo === "rounded" ? 120 : 100, 32);
  const k = 7 / Math.max(...pts.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y))));
  // the server and the browser can differ in a sine's last bit: snapped to a micron first, a point on a
  // rounding edge prints the same on both, or the page reports a hydration mismatch
  const at = (v: number) => (Math.round(v * 1e6) / 1e6).toFixed(1);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${at(9 + x * k)} ${at(9 - y * k)}`).join(" ") + "Z";
  return (
    <svg className="chip-icon" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <path d={d} fill={fo === "follow" ? "none" : "currentColor"} fillOpacity={0.18} stroke="currentColor" strokeWidth={1.3} />
    </svg>
  );
}
