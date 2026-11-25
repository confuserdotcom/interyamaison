"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { type MirrorSpec, fromQuery, normalize, toQuery } from "@/lib/mirror";
import { UPLOAD_KEY } from "@/components/shop/PhotoTool";
import { type PieceKind, type PieceSpec, defaultPiece, pieceFromQuery, pieceToQuery } from "@/lib/shop/pieces";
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

  // the link always describes what is on screen, so it can be shared as is
  // (not before the link has been read: the default mirror would overwrite it)
  useEffect(() => {
    if (!linkRead) return;
    const extra = new URLSearchParams();
    if (upload) extra.set("upload", upload);
    if (fromSlug) extra.set("from", fromSlug);
    const room = `r=${spec.room}&c=${spec.wall}`;
    const q = piece ? `${pieceToQuery(piece)}&${room}` : toQuery(spec);
    window.history.replaceState(null, "", `?${q}${extra.size ? `&${extra}` : ""}`);
  }, [spec, piece, linkRead, upload, fromSlug]);

  return { kind, pickKind, piece, setPiece, pieceImage, spec, set, setSpec, view, show, close, setClose, awake, upload, fromSlug };
}

export type StudioState = ReturnType<typeof useStudioState>;
