"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { DAY_HOUR } from "@/lib/daylight";
import { type MirrorSpec, fromQuery, normalize } from "@/lib/mirror";
import { ROT_MAX, clampRot, fromAddress, mirrorDocument, pieceDocument, toAddress, withContext } from "@/lib/design/document";
import { UPLOAD_KEY } from "@/components/shop/PhotoTool";
import { type PieceKind, type PieceSpec, defaultPiece } from "@/lib/shop/pieces";
import { type Box, pieceHome, pieceSize, placePiece, setBox, wallOf } from "@/lib/placement";
import { type Kind, kindOf } from "./studioCopy";
import type { People, View } from "./Scene";
import { MAX_PEOPLE, PERSON, PRESETS } from "@/lib/visibility";
import type { Aim } from "./CameraRig";
import type { CameraView } from "@/lib/camera";
import { ROOMS } from "@/lib/rooms";

// the link's query: nothing on the server (the page is built once for everyone), the real one in the browser
const noSubscribe = () => () => {};
const readSearch = () => window.location.search;
const serverSearch = () => null;

/** the picture the photo page kept in this browser */
const sessionImage = () => {
  try { return sessionStorage.getItem(UPLOAD_KEY) ?? undefined; } catch { return undefined; }
};

/**
 * Everything the studio shows, with the link as its source: the page is built ahead of time
 * with the default mirror, the link (only the browser knows it) is read as soon as the page
 * wakes up, and from then on the link always describes what is on screen.
 */
export { ROT_MAX };

export function useStudioState() {
  const search = useSyncExternalStore(noSubscribe, readSearch, serverSearch);
  const linkRead = search !== null;
  const query = useMemo(() => new URLSearchParams(search ?? ""), [search]);
  // the mirror the link describes (also the room, and the mirror a visitor gets on switching to one)
  const fromLink = useMemo(() => fromQuery(query), [query]);
  // the link as a design document (lib/design/document.ts): its piece, where it hangs, its tilt
  // (no useMemo: the React Compiler memoizes it; a hand-made memo here stops it compiling this hook)
  const linkDoc = fromAddress(query);
  const linkItem = linkDoc.items[0];
  const inLink = (k: Kind) => linkItem.piece.kind === k;
  const [ownKind, setOwnKind] = useState<Kind | null>(null);
  const kind = ownKind ?? kindOf(query);
  const [ownPiece, setOwnPiece] = useState<PieceSpec | null>(null);
  const piece: PieceSpec | null = kind === "mirror" ? null : ownPiece?.kind === kind ? ownPiece : (inLink(kind) ? (linkItem.piece as PieceSpec) : defaultPiece(kind as PieceKind));
  const setPiece = (patch: Record<string, unknown>) => setOwnPiece({ ...(piece as PieceSpec), ...patch } as PieceSpec);
  // where the piece hangs, in cm (centre x, bottom y): the link's, until it is moved; always kept on the wall
  const [ownPlace, setOwnPlace] = useState<{ kind: Kind; x: number; y: number } | null>(null);
  const linkPlace = inLink(kind) ? linkItem.at : null;
  // what the visitor changed; until then the mirror is the one in the link
  const [own, setOwn] = useState<MirrorSpec | null>(null);
  const spec = own ?? fromLink;
  // the wall's size lives on the spec, whatever is shown on it
  const wallSize = { ww: spec.ww, wh: spec.wh };
  const place = piece ? placePiece(piece, ownPlace?.kind === kind ? ownPlace : linkPlace ?? pieceHome(piece) ?? { x: 0, y: 0 }, wallOf(wallSize)) : null;
  const setPlace = (x: number, y: number) => setOwnPlace({ kind, x, y });
  const px = place?.x ?? null, py = place?.y ?? null;
  // the piece's tilt on the wall, in degrees, clockwise; from the link until changed
  const [ownRot, setOwnRot] = useState<{ kind: Kind; rot: number } | null>(null);
  const linkRot = inLink(kind) ? linkItem.rot : 0;
  const rot = piece && place ? (ownRot?.kind === kind ? ownRot.rot : linkRot) : 0;
  const setRot = (r: number) => setOwnRot({ kind, rot: clampRot(r) });
  // where the design started (a catalogue product, the client's stored picture), checked by the codec
  const upload = linkDoc.context?.upload;
  const fromSlug = linkDoc.context?.from;
  // the customer's picture: a stored upload, or the one kept in this browser by the photo page
  // (read on each render, as before: the piece was a new object every time; "session" only comes from a link, so only in the browser)
  const im = piece && "image" in piece ? piece.image : undefined;
  const pieceImage = im === "session" ? sessionImage() : im;
  const setSpec = useCallback((next: (cur: MirrorSpec) => MirrorSpec) => setOwn((cur) => next(cur ?? fromLink)), [fromLink]);
  // three.js waits until the page is ready to use, so loading it never holds up the first taps
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    if (!linkRead) return;
    const ric = window.requestIdleCallback;
    if (!ric) {
      const id = setTimeout(() => setAwake(true), 200);
      return () => clearTimeout(id);
    }
    const id = ric(() => setAwake(true), { timeout: 1500 });
    return () => window.cancelIdleCallback(id);
  }, [linkRead]);
  const [view, setView] = useState<View>({ steam: false, hour: DAY_HOUR, figure: false, dims: true });

  // the close-up: opening "Frame and glass" or "Lighting", or picking in them, flies to the corner;
  // any other group, moving the mirror, or the button brings the room back
  const [close, setCloseRaw] = useState(false);
  // "Me in front of it": up to three people, one standing in front of the mirror, maybe seen through their eyes
  const [people, setPeople] = useState<People>({ heights: [PRESETS.adult], active: 0, eye: false });
  // the close-up and the eye view are two places for the one camera
  const setClose = useCallback((on: boolean) => {
    setCloseRaw(on);
    if (on) setPeople((p) => (p.eye ? { ...p, eye: false } : p));
  }, []);
  const lookThrough = (eye: boolean) => {
    setPeople((p) => ({ ...p, eye }));
    if (eye) { setCloseRaw(false); setView((v) => ({ ...v, figure: true })); }
  };
  const setHeight = (i: number, cm: number) =>
    setPeople((p) => ({ ...p, heights: p.heights.map((h, j) => (j === i ? Math.max(PERSON.min, Math.min(PERSON.max, Math.round(cm))) : h)) }));
  const addPerson = () => setPeople((p) => (p.heights.length >= MAX_PEOPLE ? p : { ...p, heights: [...p.heights, PRESETS.child] }));
  const removePerson = (i: number) =>
    setPeople((p) => {
      if (p.heights.length <= 1) return p;
      const active = p.active === i ? 0 : p.active > i ? p.active - 1 : p.active;
      return { ...p, heights: p.heights.filter((_, j) => j !== i), active };
    });
  const setFront = (i: number) => setPeople((p) => ({ ...p, active: i }));

  const set = (patch: Partial<MirrorSpec>) => setSpec((cur) => normalize({ ...cur, ...patch }));
  const show = (patch: Partial<View>) => setView((cur) => ({ ...cur, ...patch }));
  const pickKind = (k: Kind) => { setOwnKind(k); setOwnPiece(null); setClose(false); };

  // where the current piece (or the set of mirrors) sits on the wall, as one box in cm; dragging,
  // the align buttons, the cm fields and the arrow keys all move it through moveTo
  const size = piece ? pieceSize(piece) : null;
  const box: Box | null = piece
    ? (place && size ? { x: place.x, y: place.y, ...size } : null)
    : setBox({ x: spec.x, y: spec.mount === "wall" ? spec.y : 0 }, spec.arr, spec.qty, spec.width, spec.height, spec.gap);
  /** back to where this piece first hangs: its usual spot in the room, upright */
  const resetPlace = () => {
    setClose(false);
    if (piece) {
      const home = pieceHome(piece);
      if (home) setPlace(home.x, home.y);
      setRot(0);
      return;
    }
    set({ x: 0, y: ROOMS[spec.room].y });
  };
  const atHome = piece ? (() => { const h = pieceHome(piece); return !h || (px === h.x && py === h.y && rot === 0); })() : spec.x === 0 && (spec.mount !== "wall" || spec.y === normalize({ ...spec, y: ROOMS[spec.room].y }).y);
  const moveTo = (b: Box) => {
    if (!box) return;
    if (piece) { setPlace(Math.round(b.x), Math.round(b.y)); return; }
    setClose(false);
    set({ x: Math.round(spec.x + b.x - box.x), y: spec.mount === "wall" ? Math.round(spec.y + b.y - box.y) : spec.y });
  };
  const [snapOn, setSnapOn] = useState(true);
  // the camera's ready-made views: each press counts, so the same view can be asked twice
  const [aim, setAim] = useState<Aim | null>(null);
  const look = (view: CameraView) => { setClose(false); setAim((a) => ({ view, n: (a?.n ?? 0) + 1 })); };


  // undo and redo: what the visitor changed, kept as snapshots; a burst of changes (a drag, a
  // slider pulled, keys held) settles into one step 400 ms after it stops; 50 steps at most
  type Step = { own: MirrorSpec | null; ownPiece: PieceSpec | null; ownPlace: typeof ownPlace; ownKind: Kind | null; ownRot: typeof ownRot };
  const hist = useRef<{ past: Step[]; future: Step[]; settled: Step; dirty: boolean; restoring: boolean } | null>(null);
  const [steps, setSteps] = useState({ undo: 0, redo: 0 });
  useEffect(() => {
    const now: Step = { own, ownPiece, ownPlace, ownKind, ownRot };
    if (!hist.current) { hist.current = { past: [], future: [], settled: now, dirty: false, restoring: false }; return; }
    const h = hist.current;
    if (h.restoring) { h.restoring = false; h.settled = now; h.dirty = false; return; }
    // nothing changed (React runs effects twice in development): no step
    const same = (a: Step, b: Step) => a.own === b.own && a.ownPiece === b.ownPiece && a.ownPlace === b.ownPlace && a.ownKind === b.ownKind && a.ownRot === b.ownRot;
    if (same(now, h.settled)) { h.dirty = false; return; }
    h.dirty = true;
    const id = setTimeout(() => {
      h.past = [...h.past, h.settled].slice(-50);
      h.future = [];
      h.settled = now;
      h.dirty = false;
      setSteps({ undo: h.past.length, redo: 0 });
    }, 400);
    return () => clearTimeout(id);
  }, [own, ownPiece, ownPlace, ownKind, ownRot]);
  const restore = (to: Step) => {
    hist.current!.restoring = true;
    setOwn(to.own); setOwnPiece(to.ownPiece); setOwnPlace(to.ownPlace); setOwnKind(to.ownKind); setOwnRot(to.ownRot); setClose(false);
  };
  const undo = () => {
    const h = hist.current;
    if (!h) return;
    const now: Step = { own, ownPiece, ownPlace, ownKind, ownRot };
    // a change still settling is undone first, back to where it started
    const to = h.dirty ? h.settled : h.past.pop();
    if (!to) return;
    h.future = [...h.future, now];
    restore(to);
    setSteps({ undo: h.past.length, redo: h.future.length });
  };
  const redo = () => {
    const h = hist.current;
    const to = h?.future.pop();
    if (!h || !to) return;
    if (!h.dirty) h.past = [...h.past, h.settled].slice(-50);
    restore(to);
    setSteps({ undo: h.past.length, redo: h.future.length });
  };
  const canUndo = steps.undo > 0, canRedo = steps.redo > 0;

  // the link always describes what is on screen, so it can be shared as is
  // (not before the link has been read: the default mirror would overwrite it)
  // what is on screen, as a design document with where it started, written down as the address
  // (so a saved design keeps its catalogue product and stored picture too: CON-61)
  const design = withContext(piece ? pieceDocument(spec, piece, place, rot) : mirrorDocument(spec), linkDoc.context);
  const href = `?${toAddress(design)}`;
  useEffect(() => {
    if (!linkRead) return;
    // trailing write, keyed on the text of the link: a drag or a colour picker fires dozens of
    // changes a second and Safari limits replaceState; renders that change nothing keep the timer
    const t = window.setTimeout(() => window.history.replaceState(null, "", href), 120);
    return () => window.clearTimeout(t);
  }, [href, linkRead]);

  return { linkRead, design, kind, pickKind, piece, setPiece, place, setPlace, box, moveTo, resetPlace, atHome, rot, setRot, snapOn, setSnapOn, undo, redo, canUndo, canRedo, aim, look, pieceImage, spec, set, setSpec, view, show, close, setClose, awake, upload, fromSlug, people, lookThrough, setHeight, addPerson, removePerson, setFront };
}

export type StudioState = ReturnType<typeof useStudioState>;
