import { decorIds, floorIds, parseWall, roomIds, styleIds } from "@/lib/rooms";
import { DOC_VERSION, type DesignDocument, fromAddress, held, toAddress } from "./document";

// ── a document kept as JSON ─────────────────────────────────
// First the shape and the types; the values are then brought within limits by writing each item as
// an address and reading it back, so a stored design obeys exactly the rules a link does. Unknown
// named values (a frame that no longer exists…) fall back to the default, as in a link.
//
// Written out rather than through zod: the cart reads the visitor's own designs with it, and a phone
// would download the whole library for this one check. parseDocument.test.ts holds it to a zod schema.

type Check = (v: unknown) => boolean;
type Shape = Record<string, Check>;
const num: Check = (v) => typeof v === "number" && Number.isFinite(v);
const str: Check = (v) => typeof v === "string" && v.length <= 2000;
const bool: Check = (v) => typeof v === "boolean";
const maybe = (c: Check): Check => (v) => v === undefined || c(v);
const oneOf = (ids: readonly string[]): Check => (v) => ids.includes(v as string);
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const fits = (shape: Shape) => (v: unknown): boolean => obj(v) && Object.keys(shape).every((k) => shape[k](v[k]));
/** only the fields the shape names: what a newer or a tampered document adds is left behind */
const only = (shape: Shape, v: unknown) => Object.fromEntries(Object.keys(shape).filter((k) => k in (v as object)).map((k) => [k, (v as Record<string, unknown>)[k]]));

/** place by place, so an empty place counts too (`every` skips it) */
const all = (v: unknown[], c: Check) => { for (let i = 0; i < v.length; i++) if (!c(v[i])) return false; return true; };
const point: Check = (v) => Array.isArray(v) && v.length === 2 && all(v, num);
const custom: Check = (v) => v === null || (obj(v) && Array.isArray(v.mm) && v.mm.length <= 2000 && all(v.mm, point));
const kind: Check = () => true; // already matched: it chose the shape
const PIECES = new Map<unknown, Shape>(Object.entries<Shape>({
  mirror: {
    kind, shape: str, custom, width: num, height: num, frame: str, fo: maybe(str), pm: maybe(num), fill: maybe(str), raised: maybe(bool), double: maybe(bool),
    thickness: str, glass: str, bevel: bool, led: str, tone: str, antifog: bool, mount: str, qty: num, arr: str, gap: num,
  },
  neon: { kind, text: str, font: str, color: str, width: num, backing: str, outdoor: bool, glow: num, fx: maybe(str), color2: maybe(str), icon: maybe(str), iconAt: maybe(str), image: maybe(str) },
  art: { kind, art: str, image: maybe(str), width: num, height: num, frame: str, edge: maybe(str), mat: maybe(bool), zoom: maybe(num), cx: maybe(num), cy: maybe(num) },
  wood: { kind, style: str, wood: str, width: num, height: num, led: bool, made: maybe(str) },
  wallpaper: { kind, pattern: str, color: str, area: num, hanging: bool, image: maybe(str) },
}));
const at = fits({ x: num, y: num });
const isItem: Check = (v) => {
  if (!obj(v) || !num(v.rot) || !(v.at === null || at(v.at)) || !obj(v.piece)) return false;
  const shape = PIECES.get(v.piece.kind);
  return !!shape && fits(shape)(v.piece);
};
const ROOM: Shape = { room: oneOf(roomIds), wall: (w) => str(w) && parseWall(w as string) !== null, floor: oneOf(floorIds), decor: oneOf(decorIds), style: oneOf(styleIds), ww: num, wh: num };
const CONTEXT: Shape = { from: maybe(str), upload: maybe(str) };

/** the document as it is typed, unknown fields left out; null when it is not one */
export function shapeOf(input: unknown): DesignDocument | null {
  if (!obj(input) || input.v !== DOC_VERSION || !fits(ROOM)(input) || !maybe(fits(CONTEXT))(input.context)) return null;
  const items = input.items;
  if (!Array.isArray(items) || !items.length || items.length > 50 || !all(items, isItem)) return null;
  return {
    v: DOC_VERSION, ...only(ROOM, input),
    items: items.map((i) => ({ piece: only(PIECES.get(i.piece.kind)!, i.piece), at: i.at && { x: i.at.x, y: i.at.y }, rot: i.rot })),
    ...("context" in input && { context: input.context && only(CONTEXT, input.context) }),
  } as DesignDocument;
}

/** Checks a document kept as JSON. Returns it within limits, or null when it is not a design document. */
export function parseDocument(input: unknown): DesignDocument | null {
  const shaped = shapeOf(input);
  if (!shaped) return null;
  const doc: DesignDocument = { ...shaped, wall: parseWall(shaped.wall)! };
  const read = doc.items.map((item) => fromAddress(new URLSearchParams(toAddress({ ...doc, items: [item] }))));
  return { ...read[0], items: held(read.map((d) => d.items[0])) };
}
