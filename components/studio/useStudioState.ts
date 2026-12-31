"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { DAY_HOUR } from "@/lib/daylight";
import { type MirrorSpec, fromQuery, normalize, splitSet } from "@/lib/mirror";
import { type DesignItem, type MirrorPiece, ROT_MAX, canHold, clampRot, fromAddress, itemBox, mirrorDocument, mirrorSpecOf, mirrorsOn, pieceDocument, toAddress, withContext } from "@/lib/design/document";
import { UPLOAD_KEY } from "@/lib/uploads/shrink";
import { type PieceKind, type PieceSpec, defaultPiece } from "@/lib/shop/pieces";
import { ADD_GAP, type Box, MAX_MIRRORS, avoid, freeSpot, mayStack, pieceHome, pieceSize, placePiece, setBox, wallOf } from "@/lib/placement";
import { type Kind, kindOf } from "./studioCopy";
import type { People, View } from "./Scene";
import { MAX_PEOPLE, PERSON, PRESETS } from "@/lib/visibility";
import type { Aim } from "./CameraRig";
import type { CameraView } from "@/lib/camera";
import { ROOMS } from "@/lib/rooms";
import { doorShut } from "@/lib/door";
import { LAST_KEY, bareAddress, keep, readKept } from "@/lib/design/last";

// the link's query: nothing on the server (the page is built once for everyone), the real one in the browser
const noSubscribe = () => () => {};
const serverSearch = () => null;

// CON-125: the last design made in this browser, given back when the studio opens with no design
// in its address (from the menu, after browsing the shop). `resumed` is the address given back in
// this visit, for the note that says so; `written` is the last address the studio wrote itself, so
// a link the visitor arrives with (not one the studio wrote) clears the note.
let resumed: string | null = null;
let written: string | null = null;
// set by "Repartir de zéro": from then on this page writes nothing, so a save still pending (they
// trail each change by 120 ms) cannot put back the design that was just forgotten (CON-346)
let forgetting = false;
const kept = () => {
  try { return readKept(localStorage.getItem(LAST_KEY), Date.now()); } catch { return null; }
};
const readSearch = () => {
  const s = window.location.search;
  if (bareAddress(s)) {
    const q = kept();
    if (q) { resumed = q; return `?${q}`; }
    resumed = null;
    return s;
  }
  if (s !== written) resumed = null;
  return s;
};
const readResumed = () => resumed !== null;
const serverResumed = () => false;

/** the studio from scratch: the kept design is forgotten, then the bare studio opens */
export function startFresh() {
  forgetting = true;
  try { localStorage.removeItem(LAST_KEY); } catch { /* storage off: nothing was kept */ }
  resumed = null;
  window.location.assign(window.location.pathname);
}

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
  const wasResumed = useSyncExternalStore(noSubscribe, readResumed, serverResumed);
  const [resumedSeen, setResumedSeen] = useState(false);
  const resumedNote = wasResumed && !resumedSeen;
  const dismissResumed = () => { resumed = null; setResumedSeen(true); };
  const linkRead = search !== null;
  // Coming from another page of the site, the first render still sees that page's address: the router
  // writes the new one just after, and this hook is then read again. What is changed in between would
  // be the default mirror, and would win over the link.
  const linkCurrent = useCallback(() => readSearch() === search, [search]);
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
  // the other pieces on the wall (CON-32): the link's, until the visitor adds, removes or picks one;
  // the piece in hand is not among them. `activeAt` is where the piece in hand sits in the list the
  // panel shows, so picking another one does not shuffle the list.
  const [ownOthers, setOwnOthers] = useState<DesignItem[] | null>(null);
  const others = ownOthers ?? linkDoc.items.slice(1);
  const [ownActiveAt, setActiveAt] = useState(0);
  const activeAt = Math.min(ownActiveAt, others.length);
  const otherBoxes = others.flatMap((i) => itemBox(i) ?? []);
  // the ones a piece of this kind may not cover: a neon may hang on a wood wall (CON-300)
  const inTheWay = (k: Kind, items: DesignItem[]) => items.flatMap((i) => (mayStack(k, i.piece.kind) ? [] : itemBox(i) ?? []));
  const blocked = inTheWay(kind, others);
  // where the piece hangs, in cm (centre x, bottom y): the link's, until it is moved; always kept on the wall
  const [ownPlace, setOwnPlace] = useState<{ kind: Kind; x: number; y: number } | null>(null);
  const linkPlace = inLink(kind) ? linkItem.at : null;
  // what the visitor changed; until then the mirror is the one in the link
  const [own, setOwn] = useState<MirrorSpec | null>(null);
  const ownSpec = own ?? fromLink;
  // the wall's size lives on the spec, whatever is shown on it
  const wallSize = { ww: ownSpec.ww, wh: ownSpec.wh };
  // never over another piece: the piece in hand gives way, to the nearest free spot (a resize, a link written by hand)
  const clear = (b: Box, floor = false) => avoid(b, blocked, wallOf(wallSize), floor) ?? b;
  const spec = (() => {
    if (kind !== "mirror" || !blocked.length) return ownSpec;
    const onWall = ownSpec.mount === "wall";
    const b = setBox({ x: ownSpec.x, y: onWall ? ownSpec.y : 0 }, ownSpec.arr, ownSpec.qty, ownSpec.width, ownSpec.height, ownSpec.gap);
    const c = clear(b, !onWall);
    return c.x === b.x && c.y === b.y ? ownSpec : { ...ownSpec, x: ownSpec.x + c.x - b.x, y: onWall ? ownSpec.y + c.y - b.y : ownSpec.y };
  })();
  const place = (() => {
    const at = piece ? placePiece(piece, ownPlace?.kind === kind ? ownPlace : linkPlace ?? pieceHome(piece) ?? { x: 0, y: 0 }, wallOf(wallSize)) : null;
    const size = piece && pieceSize(piece);
    if (!at || !size || !blocked.length) return at;
    const c = clear({ ...at, ...size });
    return { x: c.x, y: c.y };
  })();
  /** moves the piece in hand; pushed against another piece it stops at its edge */
  const setPlace = (x: number, y: number) => {
    const size = piece && pieceSize(piece);
    const c = size ? clear({ x, y, ...size }) : { x, y };
    setOwnPlace({ kind, x: c.x, y: c.y });
  };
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
  const [view, setView] = useState<View>({ steam: false, hour: DAY_HOUR, figure: false, dims: true, off: false, facade: false });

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
  const atHome = piece ? (() => { const h = pieceHome(piece); return !h || (px === h.x && py === h.y && rot === 0); })() : (() => {
    // the furniture may keep a floor mirror from the middle of the wall: home is where it lands (CON-287)
    const h = normalize({ ...spec, x: 0, y: ROOMS[spec.room].y });
    return spec.x === h.x && (spec.mount !== "wall" || spec.y === h.y);
  })();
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

  // ── several pieces on one wall (CON-32, ADR 0024) ─────────────
  // The piece in hand is edited exactly as when it was alone; the others wait where they were
  // left. `wallItems` is the whole wall in the panel's order, the piece in hand at `activeAt`.
  const base = piece ? pieceDocument(spec, piece, place, rot) : mirrorDocument(spec);
  const active = base.items[0];
  const wallItems = [...others.slice(0, activeAt), active, ...others.slice(activeAt)];
  const wall = wallOf(wallSize);
  /** puts an item in hand, as it was on the wall */
  const load = (item: DesignItem) => {
    setClose(false);
    if (item.piece.kind === "mirror") {
      setOwnKind("mirror");
      setOwn(mirrorSpecOf(ownSpec, item as DesignItem & { piece: MirrorPiece }));
      return;
    }
    const p = item.piece;
    setOwnKind(p.kind); setOwnPiece(p);
    if (item.at) setOwnPlace({ kind: p.kind, ...item.at });
    setOwnRot({ kind: p.kind, rot: item.rot });
  };
  /** a new piece of this kind in hand, in the first free spot beside these items; false when the wall has no room for it */
  const fresh = (k: Kind, items: DesignItem[]): boolean => {
    const boxes = inTheWay(k, items);
    if (k === "mirror") {
      // beside other mirrors it comes alone, at the height of the one in hand: the same mirror once more (CON-301)
      const beside = mirrorsOn(items) > 0;
      const m = normalize({ ...ownSpec, x: 0, y: beside && kind === "mirror" ? spec.y : ROOMS[ownSpec.room].y, ...(beside && { qty: 1 }) });
      const onWall = m.mount === "wall";
      const b = setBox({ x: 0, y: onWall ? m.y : 0 }, m.arr, m.qty, m.width, m.height, m.gap);
      const c = avoid(b, boxes, wall, true, ADD_GAP) ?? (onWall ? avoid(b, boxes, wall, false, ADD_GAP) : null) ?? avoid(b, boxes, wall, !onWall);
      if (!c) return false;
      setOwn({ ...m, x: c.x - b.x, y: onWall ? m.y + c.y - b.y : m.y });
    } else {
      const p = defaultPiece(k);
      const spot = freeSpot(p, boxes, wall);
      if (pieceSize(p) && !spot) return false;
      setOwnPiece(p);
      if (spot) setOwnPlace({ kind: k, ...spot });
      setOwnRot({ kind: k, rot: 0 });
    }
    setOwnKind(k);
    setClose(false);
    return true;
  };
  /** picks the piece at this place in the list to edit; the one in hand stays where it is */
  const select = (j: number) => {
    if (j === activeAt || !wallItems[j]) return;
    setOwnOthers(wallItems.filter((_, k) => k !== j));
    setActiveAt(j);
    load(wallItems[j]);
  };
  /** whether one more piece of this kind fits the wall's rules (canHold) */
  const canAdd = (k: Kind) => canHold(wallItems, k);
  /** adds a piece of this kind and puts it in hand; false when it does not fit */
  const add = (k: Kind): boolean => {
    if (!canAdd(k) || !fresh(k, wallItems)) return false;
    setOwnOthers(wallItems);
    setActiveAt(wallItems.length);
    return true;
  };
  /** takes the piece at this place in the list off the wall; the last piece stays */
  const remove = (j: number) => {
    if (wallItems.length < 2 || !wallItems[j]) return;
    const rest = wallItems.filter((_, k) => k !== j);
    if (j !== activeAt) {
      setOwnOthers(rest.filter((i) => i !== active));
      setActiveAt(j < activeAt ? activeAt - 1 : activeAt);
      return;
    }
    // the piece in hand goes: the one before it (or the first) comes to hand
    const n = Math.max(0, j - 1);
    setOwnOthers(rest.filter((_, k) => k !== n));
    setActiveAt(n);
    load(rest[n]);
  };
  /**
   * The type switch changes the piece in hand. Alone on the wall it works as it always did; with
   * other pieces, the mirror or the wallpaper already there is picked rather than doubled, and a
   * new piece takes a free spot.
   */
  const pickKind = (k: Kind) => {
    if (others.length === 0) { setOwnKind(k); setOwnPiece(null); setClose(false); return; }
    if (k === kind) return;
    const there = wallItems.findIndex((i, j) => j !== activeAt && i.piece.kind === k);
    if ((k === "mirror" || k === "wallpaper") && there >= 0) { select(there); return; }
    if (!fresh(k, others)) { setOwnKind(k); setOwnPiece(null); }
  };
  /** how many mirrors the one in hand can become: the others on the wall count too */
  const maxQty = MAX_MIRRORS - mirrorsOn(others);
  /** the set in hand taken apart, each mirror where it hung, the first one in hand; null when it cannot be (splitSet) */
  const apart = piece ? null : splitSet(spec);
  const split = () => {
    if (!apart) return;
    const rest = apart.slice(1).map((m) => mirrorDocument(m).items[0]);
    setOwnOthers([...others.slice(0, activeAt), ...rest, ...others.slice(activeAt)]);
    setActiveAt(activeAt);
    setOwn(apart[0]);
    setClose(false);
  };
  // what the 3D view draws besides the piece in hand, each with its place in the list
  const otherViews = others.map((item, k) => ({
    item, index: k < activeAt ? k : k + 1,
    mirror: item.piece.kind === "mirror" ? mirrorSpecOf(spec, item as DesignItem & { piece: MirrorPiece }) : null,
    image: "image" in item.piece && item.piece.image === "session" ? sessionImage() : "image" in item.piece ? item.piece.image : undefined,
  }));


  // undo and redo: what the visitor changed, kept as snapshots; a burst of changes (a drag, a
  // slider pulled, keys held) settles into one step 400 ms after it stops; 50 steps at most
  type Step = { own: MirrorSpec | null; ownPiece: PieceSpec | null; ownPlace: typeof ownPlace; ownKind: Kind | null; ownRot: typeof ownRot; ownOthers: DesignItem[] | null; ownActiveAt: number };
  const hist = useRef<{ past: Step[]; future: Step[]; settled: Step; dirty: boolean; restoring: boolean } | null>(null);
  const [steps, setSteps] = useState({ undo: 0, redo: 0 });
  useEffect(() => {
    const now: Step = { own, ownPiece, ownPlace, ownKind, ownRot, ownOthers, ownActiveAt };
    if (!hist.current) { hist.current = { past: [], future: [], settled: now, dirty: false, restoring: false }; return; }
    const h = hist.current;
    if (h.restoring) { h.restoring = false; h.settled = now; h.dirty = false; return; }
    // nothing changed (React runs effects twice in development): no step
    const same = (a: Step, b: Step) => a.own === b.own && a.ownPiece === b.ownPiece && a.ownPlace === b.ownPlace && a.ownKind === b.ownKind && a.ownRot === b.ownRot && a.ownOthers === b.ownOthers && a.ownActiveAt === b.ownActiveAt;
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
  }, [own, ownPiece, ownPlace, ownKind, ownRot, ownOthers, ownActiveAt]);
  const restore = (to: Step) => {
    hist.current!.restoring = true;
    setOwn(to.own); setOwnPiece(to.ownPiece); setOwnPlace(to.ownPlace); setOwnKind(to.ownKind); setOwnRot(to.ownRot);
    setOwnOthers(to.ownOthers); setActiveAt(to.ownActiveAt); setClose(false);
  };
  const undo = () => {
    const h = hist.current;
    if (!h) return;
    const now: Step = { own, ownPiece, ownPlace, ownKind, ownRot, ownOthers, ownActiveAt };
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
  // (the piece in hand first, as an address wants it; the others after it, in the panel's order)
  const design = withContext({ ...base, items: [active, ...others] }, linkDoc.context);
  const href = `?${toAddress(design)}`;
  useEffect(() => {
    if (!linkRead) return;
    // trailing write, keyed on the text of the link: a drag or a colour picker fires dozens of
    // changes a second and Safari limits replaceState; renders that change nothing keep the timer
    const t = window.setTimeout(() => {
      if (forgetting) return;
      written = href;
      window.history.replaceState(null, "", href);
      // kept in this browser too, so coming back to the studio finds it (CON-125)
      // (not from the home page's window before the visitor comes in: it would replace their own design, CON-454)
      if (doorShut()) return;
      try { localStorage.setItem(LAST_KEY, keep(href, Date.now())); } catch { /* private mode: the link still holds it */ }
    }, 120);
    return () => window.clearTimeout(t);
  }, [href, linkRead]);

  return { linkRead, linkCurrent, resumedNote, dismissResumed, design, wallItems, activeAt, otherViews, otherBoxes, select, add, canAdd, remove, maxQty, canSplit: !!apart, split, kind, pickKind, piece, setPiece, place, setPlace, box, moveTo, resetPlace, atHome, rot, setRot, snapOn, setSnapOn, undo, redo, canUndo, canRedo, aim, look, pieceImage, spec, set, setSpec, view, show, close, setClose, awake, upload, fromSlug, people, lookThrough, setHeight, addPerson, removePerson, setFront };
}

export type StudioState = ReturnType<typeof useStudioState>;
