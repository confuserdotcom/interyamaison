"use client";

import dynamic from "next/dynamic";
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { sizeBand, specEvents } from "@/lib/analytics/events";
import { capture } from "@/lib/analytics/send";
import { isRound } from "@/lib/mirror";
import { type Locale, dicts, shapeName } from "@/lib/site";
import { studioWords } from "@/lib/shop/copy/studio";
import { DEFAULT_RATES, type Rates } from "@/lib/shop/pricing";
import type { Product } from "@/lib/shop/catalog";
import { NO_OPTIONS_OFF, type OptionsOff, offPatch } from "@/lib/shop/options";
import { Choice, Tabs } from "./controls";
import { KINDS, PL } from "./studioCopy";
import { startFresh, useStudioState } from "./useStudioState";
import { PiecePanel } from "./PiecePanel";
import { PositionPanel } from "./PositionPanel";
import { FlatView } from "./FlatView";
import { CameraPanel } from "./CameraPanel";
import { WallPanel } from "./WallPanel";
import { ViewPanel } from "./ViewPanel";
import { OrderPanel } from "./OrderPanel";
import { WallPieces } from "./WallPieces";
import { type SheetSize, SheetHandle } from "./SheetHandle";
import { ModelIcon, PositionIcon, ViewIcon, WallIcon } from "./icons";
import type { Capture } from "./exportImage";
import { fieldStats } from "./fieldStats";
import { until } from "@/lib/until";
import { type Box, type Guide, furnitureOf, guides as wallGuides, nudge, pieceSize, setBox, snap, wallOf } from "@/lib/placement";
import "./studio.css";

/** the width where the panel becomes a bottom sheet; galerie.css uses the same */
const PHONE = "(max-width: 900px)";
const onPhoneChange = (cb: () => void) => {
  const m = matchMedia(PHONE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
/** a phone's sheet puts the steps first; the server draws the desktop order, and a phone moves to its own before the first paint */
const usePhone = () => useSyncExternalStore(onPhoneChange, () => matchMedia(PHONE).matches, () => false);

/** how long a download waits for the room's furniture before it goes ahead with the stand-ins, ms */
const FURNITURE_WAIT_MS = 8000;

// three.js only loads here, when someone opens the configurator
const Scene = dynamic(() => import("./Scene"), { ssr: false });

/**
 * The 3D studio: the view on one side, the panel on the other. The state lives in
 * `useStudioState` (the link is its source); each panel edits one part of it.
 */
export function Studio({ lang, rates = DEFAULT_RATES, depositPct = 0.3, whatsapp = null, products = [], off = NO_OPTIONS_OFF }: { lang: Locale; rates?: Rates; depositPct?: number; whatsapp?: string | null; products?: Product[]; off?: OptionsOff }) {
  const s = dicts[lang].studio;
  const sc = studioWords[lang];
  const pl = PL[lang];
  const st = useStudioState();
  const { kind, pickKind, piece, pieceImage, spec, set, view, close, setClose, awake, place, setPlace, box, moveTo, snapOn, undo, redo } = st;

  // while a piece is dragged it snaps to the wall's lines within 3 cm; the lines it found show until it is let go
  const [shown, setShown] = useState<Guide[]>([]);
  // a link, a product page or the defaults may name a choice the atelier has switched off: move to the first one still on
  // (only once the link is read: before that the spec is the defaults, and changing it would drop the link)
  const { linkRead } = st;
  useEffect(() => {
    if (!linkRead) return;
    const patch = offPatch(spec, off);
    if (Object.keys(patch).length) set(patch);
  }, [linkRead, spec, off, set]);

  // the panel's tabs, in task order: the piece, where it hangs, the wall, the view
  const [tab, setTab] = useState<"piece" | "position" | "wall" | "view">("piece");
  // on a phone the panel is a bottom sheet over the view: peek, half or full height
  const [sheet, setSheet] = useState<SheetSize>("half");
  const snapTo = (b: Box, done?: boolean) => {
    if (!snapOn) { setShown([]); return b; }
    const wall = wallOf(spec);
    // the other pieces' edges and middles are lines too, so pieces line up with each other
    const res = snap(b, wallGuides(furnitureOf(spec.room, wall), st.otherBoxes, wall));
    setShown(done ? [] : res.hit);
    return res.box;
  };
  const placeMirror = (x: number, y: number, done?: boolean) => {
    setClose(false);
    const b = setBox({ x, y }, spec.arr, spec.qty, spec.width, spec.height, spec.gap);
    const s2 = snapTo(spec.mount === "wall" ? b : { ...b, y: 0 }, done);
    set({ x: Math.round(x + s2.x - b.x), y: spec.mount === "wall" ? Math.round(y + s2.y - b.y) : spec.y });
  };
  const placePiece = (x: number, y: number, done?: boolean) => {
    const size = piece && pieceSize(piece);
    if (!size) return;
    const b = snapTo({ x, y, ...size }, done);
    setPlace(b.x, b.y);
  };

  // the keyboard: with the 3D view focused, arrows move the piece 1 cm, 10 with Shift
  const onKey = (e: globalThis.KeyboardEvent) => {
    if (!box || e.target !== e.currentTarget) return;
    const step = e.shiftKey ? 10 : 1;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (!move) return;
    e.preventDefault();
    moveTo(nudge(box, move[0], piece || spec.mount === "wall" ? move[1] : 0, wallOf(spec)));
  };
  // A plain DOM listener, not React's onKeyDown (CON-55): each move rewrites the address, Next.js
  // turns that replaceState into a router update, and while that update renders React sometimes
  // drops a key pressed in the same moment. The DOM listener always gets it.
  const viewRef = useRef<HTMLDivElement>(null);
  const keyRef = useRef(onKey);
  useLayoutEffect(() => { keyRef.current = onKey; });
  useEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    const on = (e: globalThis.KeyboardEvent) => keyRef.current(e);
    el.addEventListener("keydown", on);
    return () => el.removeEventListener("keydown", on);
  }, []);

  // Ctrl/Cmd + Z undoes, with Shift (or Ctrl + Y) redoes; a text field keeps its own undo
  useEffect(() => {
    const onUndoKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("textarea, input[type=text], input:not([type])")) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); redo(); }
    };
    window.addEventListener("keydown", onUndoKey);
    return () => window.removeEventListener("keydown", onUndoKey);
  }, [undo, redo]);

  // what the visitor changes, for the dashboard (PostHog, no cookie): shape and finishes at
  // once, the size once the sliders have rested for a second and a half
  const reported = useRef(spec);
  useEffect(() => {
    const before = reported.current;
    reported.current = spec;
    for (const e of specEvents(before, spec)) capture(e);
    if (before.width === spec.width && before.height === spec.height) return;
    const id = setTimeout(() => capture({ name: "configurator_size", props: { band: sizeBand(spec.width, spec.height), width: spec.width, height: spec.height } }), 1500);
    return () => clearTimeout(id);
  }, [spec]);

  // field numbers (CON-9): one "studio_perf" event per visit, sent when the visitor leaves.
  // A layout effect, so it starts before the scene's own effects can report anything.
  useLayoutEffect(() => { fieldStats.open(); return () => fieldStats.close(); }, []);

  // the downloadable picture: the scene hands over how to make it once it is ready
  const [shoot, setShoot] = useState<Capture | null>(null);
  const onCapture = useCallback((c: Capture | null) => setShoot(() => c), []);
  // the room's furniture set still on its way: a quiet note over the view, never a spinner
  const [refining, setRefining] = useState(false);
  const loading = useRef(false);
  useEffect(() => { loading.current = refining; }, [refining]);

  const scene = awake && (
    <Scene
      spec={spec} view={view} piece={piece} pieceImage={pieceImage}
      onPlace={placeMirror} close={close && !piece} onCapture={onCapture}
      place={place} onPlacePiece={placePiece} guides={shown} aim={st.aim} focus={box} rot={st.rot}
      people={st.people}
      onRefine={setRefining}
      others={st.otherViews} onPick={st.select}
      label={piece ? s.view3dPiece(s.rooms[spec.room], sc.types[kind]) : s.view3d(s.rooms[spec.room], shapeName(dicts[lang], spec.shape), isRound(spec.shape) ? s.diameter(spec.width) : s.size(spec.width, spec.height))}
      fallback={<FlatView spec={spec} piece={piece} box={box} rot={st.rot} others={st.otherBoxes} note={s.noWebgl} />} retry={pl.pos.retry}
    />
  );
  // While the photo is made (a few seconds) the 3D view stays on the design it was asked for: the same
  // element, so React leaves it alone. What is changed meanwhile shows as soon as the photo is done.
  const [held, setHeld] = useState<ReactNode>(null);
  const take: Capture | null = shoot && (async (o) => {
    // a click before the room's furniture has come waits for it, or the picture shows the simple
    // stand-ins; but not for ever, as on a slow line or with a missing file it may never come (CON-247)
    await until(() => !loading.current, FURNITURE_WAIT_MS);
    setHeld(scene);
    try { return await shoot(o); } finally { setHeld(null); }
  });

  const phone = usePhone();
  const shownTab = box || tab !== "position" ? tab : "piece";
  const kinds = (
    <fieldset className="kind-switch">
      <legend className="tag">{sc.type}</legend>
      <Choice name="kind" ids={KINDS} value={kind} label={(id) => sc.types[id]} onPick={pickKind} />
    </fieldset>
  );
  // on a phone the pieces on the wall show in step 1, to pick or add one, and in step 2, to pick the one to move
  const onWall = <WallPieces lang={lang} st={st} />;
  // CON-125: the studio opened from the menu and gave back the last design made in this browser.
  // Not a live region: it is there from the first paint and read in order, just before the title
  // (on a phone, at the top of step 1); the studio keeps no live region in its panel (scripts/e2e/screen-reader.mjs)
  const resumed = st.resumedNote && (
    <p className="studio-resumed" data-resumed>
      <span>{pl.resumed.text}</span>
      <button type="button" className="studio-resumed-fresh" onClick={startFresh} data-start-fresh>{pl.resumed.fresh}</button>
      <button type="button" className="studio-resumed-close" aria-label={pl.resumed.close} onClick={st.dismissResumed}>×</button>
    </p>
  );

  return (
    <div className="studio" data-sheet={sheet}>
      <div
        className="studio-view" data-lenis-prevent ref={viewRef}
        tabIndex={box ? 0 : undefined} aria-label={box ? pl.pos.view : undefined}
      >
        {held ?? scene}
        {/* for the eyes only: the room is already described in text, and its furniture changes nothing in the order */}
        {awake && refining && <p className="studio-refine" aria-hidden="true">{s.refining}</p>}
        <ViewPanel lang={lang} st={st} />
        {box && <p className="sr-only" aria-live="polite" data-where>{pl.pos.say(Math.round(box.x), Math.round(box.y))}</p>}
      </div>

      <OrderPanel lang={lang} st={st} rates={rates} depositPct={depositPct} whatsapp={whatsapp} products={products} shoot={take}>
        <SheetHandle size={sheet} onSize={setSheet} labels={pl.sheet} />
        {!phone && kinds}
        {!phone && onWall}
        {!phone && resumed}
        {/* on a phone the title is for screen readers and search engines only: the steps come first (CON-323) */}
        <h1 className={phone ? "sr-only" : undefined}>{kind === "mirror" ? s.h1 : `${sc.types[kind]} ${lang === "fr" ? "sur mesure" : "made to measure"}`}</h1>

        <Tabs
          label={pl.tabs.label} value={shownTab}
          onPick={(t) => {
            setTab(t);
            if (t !== "piece") setClose(false);
            // the view tab holds the people in front of the mirror: opening it shows them in the room
            if (t === "view" && !piece) st.show({ figure: true });
            if (sheet === "peek") setSheet("half");
          }}
          tabs={[
            { id: "piece", title: pl.tabs.piece, icon: <ModelIcon />, body: <>{phone && resumed}{phone && kinds}{phone && shownTab === "piece" && onWall}<PiecePanel lang={lang} st={st} off={off} /></> },
            ...(box ? [{ id: "position" as const, title: pl.tabs.position, icon: <PositionIcon />, body: <>{phone && shownTab === "position" && onWall}<PositionPanel lang={lang} st={st} /></> }] : []),
            { id: "wall", title: pl.tabs.wall, icon: <WallIcon />, body: <WallPanel lang={lang} st={st} /> },
            { id: "view", title: pl.tabs.view, icon: <ViewIcon />, body: <CameraPanel lang={lang} st={st} /> },
          ]}
        />
      </OrderPanel>
    </div>
  );
}
