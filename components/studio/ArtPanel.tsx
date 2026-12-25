"use client";

import { type DragEvent, type KeyboardEvent, type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type Locale, dicts } from "@/lib/site";
import { ARTWORKS, ART_FRAME_HEX, type ArtSpec, PIECE_LIMITS, artEdges, artFrames, artworkName, artworks, cropBox, cropped, matOf } from "@/lib/shop/pieces";
import { UPLOAD_KEY, keepPicture, shrink, toDataUrl } from "@/lib/uploads/shrink";
import { Choice, Fold, Section, Slider, Toggle } from "./controls";
import { EdgeGlyph } from "./icons";
import { PL } from "./studioCopy";
import type { StudioState } from "./useStudioState";

/** sizes people ask for, short side first; turned to follow the picture */
const FORMATS = [[30, 40], [40, 60], [50, 70], [60, 90], [80, 120], [60, 60]] as const;
const STEP = 5;
const [WMIN, WMAX] = PIECE_LIMITS.art.width, [HMIN, HMAX] = PIECE_LIMITS.art.height;
const five = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n / STEP) * STEP));

/** the size that shows a picture of this shape whole, as tall or as wide as the piece was */
function sizeFor(ratio: number, p: ArtSpec) {
  const long = Math.max(p.width, p.height);
  return ratio >= 1 ? { width: five(long, WMIN, WMAX), height: five(Math.min(long, WMAX) / ratio, HMIN, HMAX) } : { width: five(long * ratio, WMIN, WMAX), height: five(long, HMIN, HMAX) };
}

/** a framed picture: the client's own or one of the atelier's, how it is cropped, its size, its frame (CON-457) */
export function ArtPanel({ lang, st, piece }: { lang: Locale; st: StudioState; piece: ArtSpec }) {
  const s = dicts[lang].studio, a = PL[lang].art, g = PL[lang].groups;
  const { setPiece, setClose } = st;
  const own = !!piece.image;
  const { state, take } = usePicture(piece, setPiece);
  const [ratio, setRatio] = useState<number | null>(null);
  const [px, setPx] = useState<number | null>(null);
  const wide = piece.width > piece.height;
  const edge = piece.edge ?? "thin";
  // under about 60 printed dots an inch a picture starts to look soft
  const soft = own && px !== null && px / ((piece.zoom ?? 100) / 100) / (Math.max(piece.width, piece.height) / 2.54) < 60;

  const pickOwn = async (file: File | undefined) => {
    const got = await take(file);
    if (got) setPx(got);
  };

  return (
    <>
      <Section title={g.picture}>
        <Fold id="picture" title={a.art} value={own ? a.own : artworkName(piece.art, lang)} open onZoom={setClose}>
          <PictureDrop words={a} busy={state === "busy"} shown={own ? st.pieceImage : undefined} onFile={pickOwn} />
          <p className="studio-note" role="status">{state === "busy" ? a.busy : state === "bad" ? a.bad : state === "local" ? a.local : soft ? a.small : own ? a.kept : ""}</p>
          <fieldset>
            <legend>{a.or}</legend>
            <Choice
              tiles name="art" ids={artworks} value={own ? ("" as (typeof artworks)[number]) : (piece.art as (typeof artworks)[number])} label={(id) => artworkName(id, lang)}
              // eslint-disable-next-line @next/next/no-img-element -- a 240 px thumbnail, already at its size
              icon={(id) => <img className="tile-art" src={ARTWORKS[id].replace(".webp", "-s.webp")} alt="" loading="lazy" width={72} height={72} />}
              onPick={(art) => {
                // a wide canvas on a tall piece (or the other way) turns the piece, or it would lose its sides
                const turn = (art === "tree") !== wide && piece.width !== piece.height;
                setPiece({ art, image: undefined, zoom: undefined, cx: undefined, cy: undefined, ...(turn ? turned(piece) : {}) });
              }}
            />
          </fieldset>
        </Fold>
        {own && st.pieceImage && (
          <Fold id="crop" title={a.crop} value={cropped(piece) ? a.moved : a.centred} onZoom={setClose}>
            <Cropper src={st.pieceImage} piece={piece} label={a.cropHelp} ratio={ratio} onRatio={setRatio} onMove={(cx, cy) => setPiece({ cx, cy })} />
            <p className="studio-note">{a.cropHelp}</p>
            <Slider label={a.zoom} unit="%" value={piece.zoom ?? 100} min={PIECE_LIMITS.art.zoom[0]} max={PIECE_LIMITS.art.zoom[1]} step={5} onChange={(zoom) => setPiece({ zoom: zoom === 100 ? undefined : zoom })} />
          </Fold>
        )}
        <Fold id="size" title={a.size} value={s.size(piece.width, piece.height)} onZoom={setClose}>
          <fieldset>
            <legend>{a.formats}</legend>
            <div className="chips tiles">
              {FORMATS.map(([x, y]) => {
                const [w, h] = wide ? [y, x] : [x, y];
                return (
                  <label key={`${x}x${y}`} className="chip">
                    <input type="radio" name="format" checked={piece.width === w && piece.height === h} onChange={() => setPiece({ width: w, height: h })} />
                    <span><i className="tile-format" style={{ aspectRatio: `${w} / ${h}`, height: `${(h / 120) * 44}px` }} />{w} × {h}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend>{a.custom}</legend>
            <Slider label={s.width} value={piece.width} min={WMIN} max={WMAX} step={STEP} onChange={(width) => setPiece({ width })} />
            <Slider label={s.height} value={piece.height} min={HMIN} max={HMAX} step={STEP} onChange={(height) => setPiece({ height })} />
            <button type="button" className="text-btn" onClick={() => setPiece(turned(piece))}>{a.turn}</button>
          </fieldset>
        </Fold>
      </Section>
      <Section title={g.look}>
        <Fold id="frame" title={a.frame} value={a.frames[piece.frame]} swatch={piece.frame === "none" ? undefined : ART_FRAME_HEX[piece.frame]} onZoom={setClose}>
          <Choice
            tiles name="aframe" ids={artFrames} value={piece.frame} label={(id) => a.frames[id]} icon={(id) => <i className="tile-frame" data-none={id === "none" || undefined} style={{ borderColor: ART_FRAME_HEX[id] }} />}
            onPick={(frame) => setPiece({ frame, ...(frame === "none" ? { edge: undefined, mat: undefined } : {}) })}
          />
        </Fold>
        {piece.frame !== "none" && (
          <Fold id="edge" title={a.edge} value={`${a.edges[edge]}${piece.mat ? `, ${a.mat.toLocaleLowerCase(lang)}` : ""}`} onZoom={setClose}>
            <Choice tiles name="aedge" ids={artEdges} value={edge} label={(id) => a.edges[id]} icon={(id) => <EdgeGlyph id={id} />} onPick={(id) => setPiece({ edge: id === "thin" ? undefined : id, ...(id === "float" ? { mat: undefined } : {}) })} />
            {/* a canvas floating in its box has no room for a mat */}
            {edge !== "float" && <div className="chips"><Toggle on={!!piece.mat} label={a.mat} onChange={(mat) => setPiece({ mat: mat || undefined })} /></div>}
          </Fold>
        )}
      </Section>
    </>
  );
}

const turned = (p: ArtSpec) => ({ width: Math.min(WMAX, p.height), height: Math.min(HMAX, p.width) });

/**
 * The picture the visitor chose: on the wall at once from this browser, then kept by the atelier, whose address
 * takes its place in the design. `take` gives back its longest side in pixels, null when it could not be opened.
 */
export function usePicture(piece: { kind: "art" | "wallpaper"; image?: string }, setPiece: StudioState["setPiece"]) {
  const [state, setState] = useState<"idle" | "busy" | "bad" | "local">("idle");
  // the design may have changed while the picture was on its way: the newest one is written to, if it still waits for it
  const now = useRef({ piece, setPiece });
  useLayoutEffect(() => { now.current = { piece, setPiece }; });
  const live = useRef(0);
  useEffect(() => () => { live.current = -1; }, []);

  const take = async (file: File | undefined): Promise<number | null> => {
    if (!file) return null;
    const turn = ++live.current;
    setState("busy");
    let big: Awaited<ReturnType<typeof shrink>>;
    let longest = 0;
    try {
      const bmp = await createImageBitmap(file);
      longest = Math.max(bmp.width, bmp.height); bmp.close();
      big = await shrink(file, 2400, 0.9);
      const small = await shrink(big.blob, 1200, 0.82);
      sessionStorage.setItem(UPLOAD_KEY, await toDataUrl(small.blob));
    } catch {
      if (live.current === turn) setState("bad");
      return null;
    }
    if (live.current !== turn) return null;
    const p = now.current.piece;
    now.current.setPiece(p.kind === "art" ? { image: "session", zoom: undefined, cx: undefined, cy: undefined, ...sizeFor(big.width / big.height, p as ArtSpec) } : { image: "session", pattern: "custom" });
    const kept = await keepPicture(big.blob).catch(() => null);
    if (live.current !== turn) return longest;
    setState(kept ? "idle" : "local");
    if (kept && now.current.piece.image === "session") now.current.setPiece({ image: kept });
    return longest;
  };
  return { state, take };
}

/** the button that opens the visitor's pictures, and the place to drop one */
export function PictureDrop({ words, busy, shown, onFile }: { words: { pick: string; change: string; hint: string }; busy: boolean; shown?: string; onFile: (f: File | undefined) => void }) {
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); onFile(e.dataTransfer.files[0]); };
  return (
    <label className="pic-drop" data-over={over || undefined} aria-busy={busy} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
      <input type="file" accept="image/*" data-own-picture onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
      {shown
        // eslint-disable-next-line @next/next/no-img-element -- the visitor's own picture, from this browser or the private store
        ? <img src={shown} alt="" />
        : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V5M7.5 9.5 12 5l4.5 4.5M4 16v3h16v-3" /></svg>}
      <span><b>{shown ? words.change : words.pick}</b><small>{words.hint}</small></span>
    </label>
  );
}

/** the picture in its frame's opening, never so tall that a phone's panel cannot be scrolled beside it: dragged, or moved with the arrows, to choose what shows */
function Cropper({ src, piece, label, ratio, onRatio, onMove }: {
  src: string; piece: ArtSpec; label: string; ratio: number | null; onRatio: (r: number) => void; onMove: (cx: number | undefined, cy: number | undefined) => void;
}) {
  const from = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  const m = matOf(piece), shape = (piece.width - 2 * m) / (piece.height - 2 * m);
  const cx = piece.cx ?? 50, cy = piece.cy ?? 50;
  const b = cropBox(ratio ?? shape, shape, piece);
  const to = (x: number, y: number) => {
    const at = (v: number) => { const n = Math.round(Math.min(100, Math.max(0, v))); return n === 50 ? undefined : n; };
    onMove(at(x), at(y));
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!from.current) return;
    const r = e.currentTarget.getBoundingClientRect(), f = from.current;
    // the picture follows the finger: what is hidden on each side is all the way it can go
    to(b.w < 0.999 ? f.cx - (((e.clientX - f.x) / r.width) * b.w * 100) / (1 - b.w) : 50, b.h < 0.999 ? f.cy - (((e.clientY - f.y) / r.height) * b.h * 100) / (1 - b.h) : 50);
  };
  const key = (e: KeyboardEvent) => {
    const d = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key];
    if (!d) return;
    e.preventDefault();
    to(cx + d[0], cy + d[1]);
  };
  return (
    <div
      className="cropper" role="group" aria-label={label} tabIndex={0} data-crop={`${cx}.${cy}`} style={{ aspectRatio: shape, width: `min(100%, calc(var(--crop-h) * ${shape.toFixed(3)}))` }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, y: e.clientY, cx, cy }; }}
      onPointerMove={move} onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }} onKeyDown={key}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- the visitor's own picture */}
      <img src={src} alt="" draggable={false} onLoad={(e) => onRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} style={{ width: `${100 / b.w}%`, height: `${100 / b.h}%`, left: `${(-b.x / b.w) * 100}%`, top: `${(-b.y / b.h) * 100}%` }} />
    </div>
  );
}
