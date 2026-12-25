// The design document (CON-17, ADR 0001): everything a client designed in the studio, as one
// versioned value: the room and the pieces on its wall (`items`, the piece in hand first;
// several pieces since CON-32, ADR 0024).
//
// The studio address (?r=living&s=arch&w=80…) is one way to write a document down:
//   fromAddress(query) reads any studio address, old or new, into a document
//   toAddress(doc)     writes the address the studio puts in the browser bar
// parseDocument(json) checks a document kept as JSON (a saved design, an order snapshot) and
// brings every value back within the same limits as an address, through the same codecs in
// lib/mirror.ts and lib/shop/pieces.ts, so there is one set of rules for both.
//
// Prices are never kept here: the server prices a document's pieces with priceFor.
import { z } from "zod";
import { type MirrorSpec, fromQuery, toQuery } from "@/lib/mirror";
import { type PieceKind, type PieceSpec, STORED_IMAGE_RE, pieceFromQuery, pieceToQuery } from "@/lib/shop/pieces";
import { photoRef } from "@/lib/uploads/photo";
import { type Box, MAX_MIRRORS, MAX_PIECES, pieceHome, pieceSize, placePiece, setBox, wallOf } from "@/lib/placement";
import { DEFAULT_STYLE, DEFAULT_WALL_SIZE, ROOMS, decorIds, floorIds, parseWall, roomIds, styleIds, wallParam } from "@/lib/rooms";

/** The document format's version. Raise it, with an upgrade step in parseDocument, when the shape changes. */
export const DOC_VERSION = 1;

/** a piece tilts at most 15 degrees either way, in whole degrees */
export const ROT_MAX = 15;
export const clampRot = (r: number) => (Number.isFinite(r) ? Math.max(-ROT_MAX, Math.min(ROT_MAX, Math.round(r))) : 0);

const PIECE_KINDS = ["neon", "art", "wood", "wallpaper"] as const satisfies readonly PieceKind[];

/** The room around the pieces: kept from piece to piece. */
export type RoomFields = Pick<MirrorSpec, "room" | "wall" | "floor" | "decor" | "style" | "ww" | "wh">;

/** A mirror (or a set of identical mirrors), without the room it hangs in or its place. */
export type MirrorPiece = { kind: "mirror" } & Omit<MirrorSpec, keyof RoomFields | "x" | "y">;

export type DesignItem = {
  piece: MirrorPiece | PieceSpec;
  /** where it hangs, in cm: x from the middle of the wall, y from the floor to its bottom edge; null for wallpaper, which covers the wall */
  at: { x: number; y: number } | null;
  /** tilt in degrees, clockwise, within ±ROT_MAX */
  rot: number;
};

/**
 * Where the design started (CON-61): the catalogue product it was opened from (`from=`, its slug)
 * and the client's picture stored on the server (`upload=`). Both are optional: a design made from
 * scratch has neither. A picture kept only in the browser ("session") never travels.
 * Added inside version 1 without raising it: a document saved before has no context and opens as
 * before, and a reader that does not know the field drops it (zod strips unknown keys).
 */
export type DesignContext = { from?: string; upload?: string };

export type DesignDocument = { v: typeof DOC_VERSION } & RoomFields & { items: DesignItem[]; context?: DesignContext };

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** the context an address carries, each value checked; undefined when there is none */
function contextOf(query: URLSearchParams): DesignContext | undefined {
  const from = query.get("from"), upload = query.get("upload");
  const ctx: DesignContext = {};
  if (from && from.length <= 100 && SLUG_RE.test(from)) ctx.from = from;
  // a client photo is kept by its site address (CON-209); another stored picture as it came
  const photo = photoRef(upload);
  if (photo) ctx.upload = photo;
  else if (upload && upload.length <= 2000 && STORED_IMAGE_RE.test(upload)) ctx.upload = upload;
  return ctx.from || ctx.upload ? ctx : undefined;
}

/** the document with this context, or without one when it holds nothing */
export function withContext(doc: DesignDocument, ctx: DesignContext | undefined): DesignDocument {
  const { context: _old, ...rest } = doc;
  return ctx && (ctx.from || ctx.upload) ? { ...rest, context: { ...(ctx.from && { from: ctx.from }), ...(ctx.upload && { upload: ctx.upload }) } } : rest;
}

/** the fields of a MirrorSpec that are the room or the place, not the mirror */
const NOT_PIECE = new Set<string>(["room", "wall", "floor", "decor", "style", "ww", "wh", "x", "y"]);

const roomOf = (s: RoomFields): RoomFields => ({ room: s.room, wall: s.wall, floor: s.floor, decor: s.decor, style: s.style, ww: s.ww, wh: s.wh });

/** The document for a mirror spec as the studio keeps it: the room, and the mirror on its wall. */
export function mirrorDocument(spec: MirrorSpec): DesignDocument {
  const mirror = Object.fromEntries(Object.entries(spec).filter(([k]) => !NOT_PIECE.has(k))) as Omit<MirrorPiece, "kind">;
  return { v: DOC_VERSION, ...roomOf(spec), items: [{ piece: { kind: "mirror", ...mirror }, at: { x: spec.x, y: spec.y }, rot: 0 }] };
}

/** A mirror item back as the spec the studio and the price work with, in this room. */
export function mirrorSpecOf(room: RoomFields, item: DesignItem & { piece: MirrorPiece }): MirrorSpec {
  const { kind: _kind, ...mirror } = item.piece;
  return { ...mirror, ...roomOf(room), x: item.at?.x ?? 0, y: item.at?.y ?? ROOMS[room.room].y };
}

/** the part of the wall an item covers, in cm (lib/placement.ts Box); null for wallpaper */
export function itemBox(item: DesignItem): Box | null {
  const p = item.piece;
  if (p.kind === "mirror") {
    if (!item.at) return null;
    return setBox({ x: item.at.x, y: p.mount === "wall" ? item.at.y : 0 }, p.arr, p.qty, p.width, p.height, p.gap);
  }
  const size = pieceSize(p);
  return size && item.at ? { ...item.at, ...size } : null;
}

/** The document for a non-mirror piece in the room described by spec. */
export function pieceDocument(spec: RoomFields, piece: PieceSpec, at: { x: number; y: number } | null, rot: number): DesignDocument {
  return { v: DOC_VERSION, ...roomOf(spec), items: [{ piece, at, rot: at ? clampRot(rot) : 0 }] };
}

/** The same wall with this item in hand: first, as an address and an order line want it; the others keep their order. */
export function withInHand(doc: DesignDocument, item: DesignItem): DesignDocument {
  return { ...doc, items: [item, ...doc.items.filter((i) => i !== item)] };
}

/** Reads a studio address, from any version, into a document. Anything missing or invalid falls back to a safe value. */
export function fromAddress(query: URLSearchParams): DesignDocument {
  const doc = itemFromAddress(query);
  // the other pieces on the wall (CON-32): each more= holds one, in the room of the address
  const room = new URLSearchParams([...query].filter(([k]) => ROOM_KEYS.has(k)));
  const more = query.getAll("more").flatMap((m) => {
    const sub = new URLSearchParams(m);
    const type = sub.get("type");
    // a piece of a known kind, or a mirror (its address always names a shape); anything else is dropped
    if (type ? !PIECE_KINDS.includes(type as PieceKind) : !sub.has("s")) return [];
    for (const k of ROOM_KEYS) sub.delete(k);
    return [itemFromAddress(new URLSearchParams(`${room}&${sub}`)).items[0]];
  });
  return withContext({ ...doc, items: held([...doc.items, ...more]) }, contextOf(query));
}

/** the keys of an address that describe the room, shared by every piece on its wall */
const ROOM_KEYS = new Set(["r", "c", "fl", "dc", "st", "ww", "wh"]);

/**
 * Whether a wall holding these items can take one more of this kind (ADR 0024): MAX_PIECES at
 * most, the mirrors counting as one however many they are, up to MAX_MIRRORS of them (`qty`: how
 * many more), and one wallpaper, which covers the whole wall.
 */
export function canHold(items: DesignItem[], kind: DesignItem["piece"]["kind"], qty = 1): boolean {
  const mirrors = mirrorsOn(items);
  if (kind === "mirror" && mirrors > 0) return mirrors + qty <= MAX_MIRRORS;
  if (items.filter((i) => i.piece.kind !== "mirror").length + (mirrors ? 1 : 0) >= MAX_PIECES) return false;
  return kind !== "wallpaper" || !items.some((i) => i.piece.kind === "wallpaper");
}

/** how many mirrors these items hold, each one of a set counted */
export const mirrorsOn = (items: DesignItem[]) => items.reduce((n, i) => n + (i.piece.kind === "mirror" ? i.piece.qty : 0), 0);

/** the items a wall can hold, in order: the first ones win */
const held = (items: DesignItem[]) => items.reduce<DesignItem[]>((kept, i) => (canHold(kept, i.piece.kind, i.piece.kind === "mirror" ? i.piece.qty : 1) ? [...kept, i] : kept), []);

function itemFromAddress(query: URLSearchParams): DesignDocument {
  // the room, and the mirror if the address holds one, through the mirror codec
  const spec = fromQuery(query);
  const kind = query.get("type") as PieceKind;
  if (!PIECE_KINDS.includes(kind)) return mirrorDocument(spec);
  const piece = pieceFromQuery(kind, query);
  const asked = query.has("x") && query.has("y") ? { x: +query.get("x")! || 0, y: +query.get("y")! || 0 } : null;
  const at = placePiece(piece, asked ?? pieceHome(piece) ?? { x: 0, y: 0 }, wallOf({ ww: spec.ww, wh: spec.wh }));
  return pieceDocument(spec, piece, at, +(query.get("rot") ?? 0));
}

/** The room part of a piece's address; the same rules as the mirror's (lib/mirror.ts toQuery). */
function roomQuery(d: RoomFields): string {
  const q = new URLSearchParams({ r: d.room, c: wallParam(d.wall) });
  if (d.floor !== ROOMS[d.room].floor) q.set("fl", d.floor);
  if (d.decor !== "styled") q.set("dc", d.decor);
  if (d.style !== DEFAULT_STYLE) q.set("st", d.style);
  if (d.ww !== DEFAULT_WALL_SIZE.ww || d.wh !== DEFAULT_WALL_SIZE.wh) { q.set("ww", String(d.ww)); q.set("wh", String(d.wh)); }
  return q.toString();
}

/**
 * Writes a document as a studio address (without "?"). The first item is the piece in hand,
 * written as every address always was; each other piece on the wall follows as one more=
 * field, without the room they share (CON-32, ADR 0024). A one-piece address is unchanged.
 */
export function toAddress(doc: DesignDocument): string {
  // the context goes last, upload= then from=, as the studio wrote it before CON-61
  const ctx = new URLSearchParams();
  if (doc.context?.upload) ctx.set("upload", doc.context.upload);
  if (doc.context?.from) ctx.set("from", doc.context.from);
  const more = new URLSearchParams();
  for (const item of doc.items.slice(1)) {
    const sub = new URLSearchParams(itemAddress(doc, item));
    for (const k of ROOM_KEYS) sub.delete(k);
    more.append("more", sub.toString());
  }
  const base = more.size ? `${itemAddress(doc, doc.items[0])}&${more}` : itemAddress(doc, doc.items[0]);
  return ctx.size ? `${base}&${ctx}` : base;
}

function itemAddress(doc: DesignDocument, item: DesignItem): string {
  if (item.piece.kind === "mirror") {
    // toQuery reads the fields it knows; "kind" is not one of them
    return toQuery({ ...item.piece, ...roomOf(doc), x: item.at?.x ?? 0, y: item.at?.y ?? ROOMS[doc.room].y });
  }
  const at = item.at ? `&x=${item.at.x}&y=${item.at.y}${item.rot ? `&rot=${item.rot}` : ""}` : "";
  return `${pieceToQuery(item.piece)}&${roomQuery(doc)}${at}`;
}

// ── a document kept as JSON ─────────────────────────────────
// The schema checks the shape and the types; the values are then brought within limits by
// writing each item as an address and reading it back, so a stored design obeys exactly the
// rules a link does. Unknown named values (a frame that no longer exists…) fall back to the
// default, as in a link.

const n = z.number().finite();
const s = z.string().max(2000);
const image = s.optional();
const pieceSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("mirror"), shape: s, custom: z.object({ mm: z.array(z.tuple([n, n])).max(2000) }).nullable(),
    width: n, height: n, frame: s, fo: s.optional(), pm: n.optional(), fill: s.optional(), raised: z.boolean().optional(), double: z.boolean().optional(), thickness: s, glass: s, bevel: z.boolean(), led: s, tone: s, antifog: z.boolean(),
    mount: s, qty: n, arr: s, gap: n,
  }),
  z.object({ kind: z.literal("neon"), text: s, font: s, color: s, width: n, backing: s, outdoor: z.boolean(), glow: n, fx: s.optional(), color2: s.optional(), icon: s.optional(), iconAt: s.optional(), image }),
  z.object({ kind: z.literal("art"), art: s, image, width: n, height: n, frame: s, edge: s.optional(), mat: z.boolean().optional(), zoom: n.optional(), cx: n.optional(), cy: n.optional() }),
  z.object({ kind: z.literal("wood"), style: s, wood: s, width: n, height: n, led: z.boolean(), made: s.optional() }),
  z.object({ kind: z.literal("wallpaper"), pattern: s, color: s, area: n, hanging: z.boolean(), image }),
]);
const documentSchema = z.object({
  v: z.literal(DOC_VERSION),
  room: z.enum(roomIds), wall: s.refine((w) => parseWall(w) !== null), floor: z.enum(floorIds), decor: z.enum(decorIds), style: z.enum(styleIds),
  ww: n, wh: n,
  items: z.array(z.object({ piece: pieceSchema, at: z.object({ x: n, y: n }).nullable(), rot: n })).min(1).max(50),
  context: z.object({ from: s.optional(), upload: s.optional() }).optional(),
});

/** Checks a document kept as JSON. Returns it within limits, or null when it is not a design document. */
export function parseDocument(input: unknown): DesignDocument | null {
  const r = documentSchema.safeParse(input);
  if (!r.success) return null;
  const doc = { ...r.data, wall: parseWall(r.data.wall)! } as DesignDocument;
  const read = doc.items.map((item) => fromAddress(new URLSearchParams(toAddress({ ...doc, items: [item] }))));
  return { ...read[0], items: held(read.map((d) => d.items[0])) };
}
