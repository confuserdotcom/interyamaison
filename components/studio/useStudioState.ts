"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { type MirrorSpec, fromQuery, normalize, toQuery } from "@/lib/mirror";
import { UPLOAD_KEY } from "@/components/shop/PhotoTool";
import { type PieceKind, type PieceSpec, defaultPiece, pieceFromQuery, pieceToQuery } from "@/lib/shop/pieces";
import { type Box, pieceHome, pieceSize, placePiece, setBox } from "@/lib/placement";
import { type Kind, kindOf } from "./studioCopy";
import type { View } from "./Scene";

// the link's query: nothing on the server (the page is built once for everyone), the real one in the browser
const noSubscribe = () => () => {};
const readSearch = () => window.location.search;
const serverSearch = () => null;

/**
 * Everything the studio shows, with the link as its source: the page is built ahead of time
 * with the default mirror, the link (only the browser knows it) is read as soon as the page
 * wakes up, and from then on the link always describes what is on screen.
 */
export function useStudioState() {
  const search = useSyncExternalStore(noSubscribe, readSearch, serverSearch);
  const linkRead = search !== null;
  const query = useMemo(() => new URLSearchParams(search ?? ""), [search]);
  const fromLink = useMemo(() => fromQuery(query), [query]);
  const [ownKind, setOwnKind] = useState<Kind | null>(null);
  const kind = ownKind ?? kindOf(query);
  const [ownPiece, setOwnPiece] = useState<PieceSpec | null>(null);
  const piece: PieceSpec | null = kind === "mirror" ? null : ownPiece?.kind === kind ? ownPiece : (kindOf(query) === kind ? pieceFromQuery(kind as PieceKind, query) : defaultPiece(kind as PieceKind));
  const setPiece = (patch: Record<string, unknown>) => setOwnPiece({ ...(piece as PieceSpec), ...patch } as PieceSpec);
  // where the piece hangs, in cm (centre x, bottom y): the link's, until it is moved; always kept on the wall
  const [ownPlace, setOwnPlace] = useState<{ kind: Kind; x: number; y: number } | null>(null);
  const linkPlace = kindOf(query) === kind && query.has("x") && query.has("y") ? { x: +query.get("x")! || 0, y: +query.get("y")! || 0 } : null;
  const place = piece ? placePiece(piece, ownPlace?.kind === kind ? ownPlace : linkPlace ?? pieceHome(piece) ?? { x: 0, y: 0 }) : null;
  const setPlace = (x: number, y: number) => setOwnPlace({ kind, x, y });
  const px = place?.x ?? null, py = place?.y ?? null;
  const upload = query.get("upload") ?? undefined;
  const fromSlug = query.get("from") ?? undefined;
  // the customer's picture: a stored upload, or the one kept in this browser by the photo page
  const pieceImage = useMemo(() => {
    const im = piece && "image" in piece ? piece.image : undefined;
    if (im !== "session") return im;
    try { return sessionStorage.getItem(UPLOAD_KEY) ?? undefined; } catch { return undefined; }
  }, [piece]);
  // what the visitor changed; until then the mirror is the one in the link
  const [own, setOwn] = useState<MirrorSpec | null>(null);
  const spec = own ?? fromLink;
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
  const [view, setView] = useState<View>({ steam: false, evening: false, figure: false, dims: true });

  // the close-up: opening "Frame and glass" or "Lighting", or picking in them, flies to the corner;
  // any other group, moving the mirror, or the button brings the room back
  const [close, setClose] = useState(false);

  const set = (patch: Partial<MirrorSpec>) => setSpec((cur) => normalize({ ...cur, ...patch }));
  const show = (patch: Partial<View>) => setView((cur) => ({ ...cur, ...patch }));
  const pickKind = (k: Kind) => { setOwnKind(k); setOwnPiece(null); setClose(false); };

  // where the current piece (or the set of mirrors) sits on the wall, as one box in cm; dragging,
  // the align buttons, the cm fields and the arrow keys all move it through moveTo
  const size = piece ? pieceSize(piece) : null;
  const box: Box | null = piece
    ? (place && size ? { x: place.x, y: place.y, ...size } : null)
    : setBox({ x: spec.x, y: spec.mount === "wall" ? spec.y : 0 }, "row", spec.qty, spec.width, spec.height);
  const moveTo = (b: Box) => {
    if (!box) return;
    if (piece) { setPlace(Math.round(b.x), Math.round(b.y)); return; }
    setClose(false);
    set({ x: Math.round(spec.x + b.x - box.x), y: spec.mount === "wall" ? Math.round(spec.y + b.y - box.y) : spec.y });
  };
  const [snapOn, setSnapOn] = useState(true);

  // the link always describes what is on screen, so it can be shared as is
  // (not before the link has been read: the default mirror would overwrite it)
  useEffect(() => {
    if (!linkRead) return;
    const extra = new URLSearchParams();
    if (upload) extra.set("upload", upload);
    if (fromSlug) extra.set("from", fromSlug);
    const room = `r=${spec.room}&c=${spec.wall}`;
    const at = px !== null ? `&x=${px}&y=${py}` : "";
    const q = piece ? `${pieceToQuery(piece)}&${room}${at}` : toQuery(spec);
    window.history.replaceState(null, "", `?${q}${extra.size ? `&${extra}` : ""}`);
  }, [spec, piece, px, py, linkRead, upload, fromSlug]);

  return { kind, pickKind, piece, setPiece, place, setPlace, box, moveTo, snapOn, setSnapOn, pieceImage, spec, set, setSpec, view, show, close, setClose, awake, upload, fromSlug };
}

export type StudioState = ReturnType<typeof useStudioState>;
