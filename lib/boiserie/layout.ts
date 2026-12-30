import { type Panel, WORKS, type Storage, type Wall } from "./options";
import { isFree, itemsOf, screenOf } from "./items";
import { holds } from "./rules";

/**
 * A wall or a piece of furniture as things to draw, in centimetres: x from its left edge, y from the
 * floor. Pure, so every combination is tested without a browser; components/boiserie/WallScene.tsx draws it.
 */
export type Rect = { x: number; y: number; w: number; h: number };
export type FrontKind = "door" | "slide" | "glass" | "mirrored" | "drawer";
/** something that opens. `side`: the hinge of a door, or the way a panel slides */
export type Front = Rect & { id: string; kind: FrontKind; side: "left" | "right"; inside: "shelves" | "rail" | "empty" };
/** an open part: a niche or a bay of shelves */
export type Bay = Rect & { shelves: number; rail?: boolean; lit: boolean; glass?: boolean; /** its number among the pieces the visitor moves */ item?: number };
export type PropKind = "tv" | "mirror" | "bed" | "chair" | "basin" | "hood" | "vase" | "books";
export type Prop = Rect & { kind: PropKind };
export type Layout = {
  /** the piece's box, and the height of room to show around it */
  w: number; h: number; view: number;
  /** the dressed part of the wall */
  panel: Rect | null;
  /** carcasses, tops and floating shelves, behind the fronts */
  bodies: Rect[]; boards: Rect[];
  fronts: Front[]; bays: Bay[]; props: Prop[];
  /** the undersides that glow */
  under: Rect[];
  /** vertical strips between the slats */
  lines: Rect[];
};

/** the style the doors and drawers wear: plain in front of a slatted wall, where slats on slats could not be told apart (CON-457) */
export const frontStyle = (w: Pick<Wall, "work" | "panel">): Panel =>
  w.panel === "slats" && WORKS[w.work].wall ? "smooth" : w.panel === "screen" || w.panel === "dado" || w.panel === "textile" ? "frames" : w.panel;

const FRONT: Partial<Record<Storage, FrontKind>> = { doors: "door", slides: "slide", glass: "glass", mirrored: "mirrored", drawers: "drawer" };

export function layout(w: Wall): Layout {
  const W = w.width, H = w.height, has = (s: Storage) => w.storage.includes(s);
  const out: Layout = { w: W, h: H, view: Math.max(265, H + 15), panel: null, bodies: [], boards: [], fronts: [], bays: [], props: [], under: [], lines: [] };
  const litNiche = w.light.includes("niches");
  const kinds = w.storage.flatMap((s) => FRONT[s] ?? []);
  const open = has("shelves") || has("niches");
  let n = 0;

  const bay = (r: Rect, shelves = 0, rail = false) => { out.bays.push({ ...r, shelves, rail, lit: litNiche }); };
  /** one column of one kind: a stack of drawers, or a single front */
  const column = (r: Rect, kind: FrontKind, i: number, count: number, inside: Front["inside"]) => {
    if (kind === "drawer") {
      const rows = Math.max(1, Math.round(r.h / 24));
      for (let k = 0; k < rows; k++) out.fronts.push({ id: `f${n++}`, kind, side: "left", inside: "empty", x: r.x, y: r.y + (k * r.h) / rows, w: r.w, h: r.h / rows });
      return;
    }
    // a pair of doors opens from the middle; a sliding panel goes over its neighbour
    const side = kind === "slide" ? (i === count - 1 ? "left" : i % 2 ? "left" : "right") : i % 2 ? "right" : "left";
    out.fronts.push({ id: `f${n++}`, kind, side, inside, ...r });
  };
  /** a carcass cut in columns of about `pitch` cm, its kinds taken in turn; without any, an open bay */
  const bank = (r: Rect, use: FrontKind[], pitch = 55, inside: Front["inside"] = "shelves", spare = false) => {
    out.bodies.push(r);
    const count = Math.max(use.includes("slide") ? 2 : 1, Math.round(r.w / pitch));
    const turn: (FrontKind | "open")[] = use.length ? [...use, ...(spare ? (["open"] as const) : [])] : ["open"];
    for (let i = 0; i < count; i++) {
      const c = { x: r.x + (i * r.w) / count, y: r.y, w: r.w / count, h: r.h };
      const kind = turn[i % turn.length];
      if (kind === "open") { const rail = inside === "rail" && i % 2 === 0; bay(c, rail ? 0 : Math.max(0, Math.round(r.h / 38) - 1), rail); }
      else column(c, kind, i, count, inside);
    }
  };
  const prop = (kind: PropKind, r: Rect) => { out.props.push({ kind, ...r }); };
  const middle = (width: number) => (W - width) / 2;

  // the pieces a visitor can move: drawn from their own list, not from the kinds of storage
  const free = isFree(w);
  itemsOf(w).forEach((it, item) => {
    const r = { x: it.x, y: it.y, w: it.w, h: it.h };
    if (it.kind === "niche") { out.bays.push({ ...r, shelves: Math.max(0, Math.round(it.h / 38) - 1), rail: false, lit: it.led, glass: it.glass, item }); return; }
    out.bodies.push(r);
    out.under.push(r);
    out.fronts.push({ id: `f${n++}`, kind: "drawer", side: "left", inside: "empty", ...r });
  });
  if (WORKS[w.work].wall) out.panel = { x: 0, y: 0, w: W, h: w.panel === "dado" ? Math.min(110, H) : H };
  const unit = holds(w) && WORKS[w.work].unit && !(free && !kinds.some((k) => k !== "drawer"));
  const niches = has("niches") && !free;

  switch (w.work) {
    case "entree": {
      const side = (W - 104) / 2; // what is left beside the mirror
      const room = side >= 40;
      if (w.mirror !== "none") prop("mirror", { x: W / 2, y: 152, w: 0, h: 0 });
      if (unit) {
        const u = { x: middle(Math.min(W * 0.72, 150)), y: 58, w: Math.min(W * 0.72, 150), h: 22 };
        bank(u, kinds, 75, "empty", niches && !room);
        out.under.push(u);
      }
      const top = out.bodies[0];
      if (top) prop("vase", { x: top.x + top.w * 0.07, y: top.y + top.h, w: Math.min(30, top.w * 0.3), h: Math.min(53, H - top.y - top.h) });
      if (niches && room) bay({ x: W - side + (side - 30) / 2, y: 95, w: 30, h: 110 }, 2);
      if (has("shelves")) for (const y of [118, 152, 186]) out.boards.push({ x: room ? (side - 32) / 2 : 4, y, w: room ? 32 : Math.min(20, W * 0.16), h: 2.5 });
      break;
    }
    case "tv": {
      const tv = screenOf(w), side = (W - tv.w) / 2, room = side >= 48;
      prop("tv", tv);
      if (unit) {
        const u = { x: W * 0.08, y: 20, w: W * 0.84, h: 36 };
        bank(u, kinds, 70, "empty", niches && !room);
        out.under.push(u);
      }
      const top = out.bodies[0];
      if (top) prop("books", { x: top.x + top.w * 0.7, y: top.y + top.h, w: 24, h: 9 });
      if (niches && room) bay({ x: W - side + (side - 34) / 2, y: 78, w: 34, h: 116 }, 2);
      if (has("shelves")) for (const y of [92, 130, 168]) out.boards.push({ x: room ? (side - 40) / 2 : 3, y, w: room ? 40 : Math.max(8, side - 8), h: 2.5 });
      break;
    }
    case "mur": {
      const both = niches && has("shelves");
      const top = Math.min(H - 30, 190), low = Math.max(30, top - 90);
      if (niches) { const r = both ? { x: W * 0.56, w: W * 0.36 } : { x: W * 0.12, w: W * 0.76 }; const c = Math.max(1, Math.round(r.w / 55)); for (let i = 0; i < c; i++) bay({ x: r.x + (i * r.w) / c + 4, y: low + 25, w: r.w / c - 8, h: Math.min(42, top - low - 25) }); }
      if (has("shelves")) for (const y of [low, (low + top) / 2, top - 4]) out.boards.push({ x: W * (both ? 0.06 : 0.14), y, w: W * (both ? 0.42 : 0.72), h: 3 });
      break;
    }
    case "lit": {
      const bed = Math.min(W * 0.6, 180), side = (W - bed) / 2;
      prop("bed", { x: middle(bed), y: 0, w: bed, h: 58 });
      if (unit) {
        const u = Math.min(50, side - 8);
        for (const x of [side - u - 4, W - side + 4]) { const r = { x, y: 34, w: u, h: 22 }; bank(r, kinds.slice(0, 1), 60, "empty"); out.under.push(r); }
      }
      const y = Math.min(H - 30, Math.max(66, H - 42));
      if (has("niches")) bay({ x: middle(bed * 0.8), y, w: bed * 0.8, h: Math.min(24, H - y - 5) });
      if (has("shelves")) for (const x of [4, W - side + 4]) out.boards.push({ x, y: Math.min(H - 6, 84), w: Math.max(10, side - 8), h: 2.5 });
      break;
    }
    case "niche": {
      const r = { x: W * 0.15, y: 35, w: W * 0.7, h: H - 65 };
      const c = has("niches") ? Math.max(2, Math.round(r.w / 45)) : 1;
      for (let i = 0; i < c; i++) bay({ x: r.x + (i * r.w) / c, y: r.y, w: r.w / c, h: r.h }, has("shelves") ? Math.max(1, Math.round(r.h / 42) - 1) : 0);
      break;
    }
    case "biblio": {
      const upper = kinds.filter((k) => k === "glass"), lower = kinds.filter((k) => k !== "glass");
      if (!lower.length && !upper.length) { bank({ x: 0, y: 0, w: W, h: H }, [], 60); break; }
      const cut = lower.length ? Math.min(75, H * 0.45) : 0;
      if (cut) bank({ x: 0, y: 0, w: W, h: open || upper.length ? cut : H }, lower, 60);
      if (open || upper.length) bank({ x: 0, y: cut, w: W, h: H - cut }, upper, 60, "shelves", open);
      break;
    }
    case "bureau": {
      const top = Math.min(H, 75), leg = Math.min(48, W * 0.38);
      out.view = Math.max(175, H + 20);
      bank({ x: W - leg, y: 0, w: leg, h: top - 4 }, kinds.slice(0, 1), 60, "shelves");
      out.bodies.push({ x: 0, y: 0, w: 4, h: top - 4 });
      out.boards.push({ x: 0, y: top - 4, w: W, h: 4 });
      prop("chair", { x: Math.max(6, (W - leg) / 2 - 25), y: 0, w: 50, h: 88 });
      prop("books", { x: W - leg + 8, y: top, w: 24, h: 9 });
      // taller than a desk: shelves or cupboards over it
      if (H > 150) bank({ x: 0, y: 125, w: W, h: H - 125 }, kinds.filter((k) => k !== "drawer"), 60, "shelves", open);
      break;
    }
    case "commode": {
      out.view = Math.max(170, H + 60);
      bank({ x: 0, y: 7, w: W, h: H - 7 }, kinds, 70, "shelves", has("niches"));
      prop("vase", { x: W * 0.12, y: H, w: 26, h: 46 });
      break;
    }
    case "dressing": {
      const rest = kinds.filter((k) => k !== "drawer"), inside = has("rail") ? "rail" : "shelves";
      const drawers = kinds.includes("drawer"), low = drawers ? 72 : 0;
      // drawers at the foot of the open part, or behind nothing: the tall fronts take the other columns
      const cut = drawers ? Math.min(W * 0.36, 110) : open && rest.length ? Math.min(W * 0.3, 80) : 0;
      if (cut) {
        if (drawers) bank({ x: 0, y: 0, w: cut, h: low }, ["drawer"], 60);
        bank({ x: 0, y: low, w: cut, h: H - low }, [], 60, has("rail") && !open ? "rail" : "shelves");
      }
      if (W - cut > 0) bank({ x: cut, y: 0, w: W - cut, h: H }, rest, rest.includes("slide") ? 85 : 52, inside);
      break;
    }
    case "vasque": {
      const y = 85 - Math.min(H, 80);
      out.view = 258; // a tall mirror stands clear of the tap
      bank({ x: 0, y, w: W, h: Math.min(H, 80) }, kinds, 60, "shelves", open);
      out.under.push({ x: 0, y, w: W, h: Math.min(H, 80) });
      out.boards.push({ x: -1, y: 85, w: W + 2, h: 3 });
      prop("basin", { x: middle(46), y: 88, w: 46, h: 13 });
      if (w.mirror !== "none") prop("mirror", { x: W / 2, y: 186, w: 0, h: 0 });
      break;
    }
    case "separation": {
      // blades with daylight between them; the niches are boxes held at different heights
      const tops = w.panel === "smooth";
      if (w.panel === "screen") out.panel = { x: 0, y: 0, w: W, h: H };
      else if (tops) out.bodies.push({ x: 0, y: 0, w: 4, h: H }, { x: W - 4, y: 0, w: 4, h: H });
      const rows = Math.max(3, Math.round((H - 30) / 45)), wide = tops ? W * 0.62 : Math.min(48, W * 0.45);
      if (has("niches")) for (let k = 0; k < rows; k += tops ? 1 : 2) bay({ x: k % (tops ? 2 : 4) ? W - wide - 2 : 2, y: 18 + (k * (H - 30)) / rows, w: wide, h: tops ? 34 : 32 });
      if (w.panel === "slats") {
        // a blade stops under a niche and starts again over it
        const n = Math.max(3, Math.round(W / 11));
        for (let i = 0; i < n; i++) {
          const x = (i * (W - 4)) / (n - 1);
          let foot = 0;
          for (const b of out.bays.filter((b) => i && i < n - 1 && x + 4 > b.x && x < b.x + b.w)) { if (b.y > foot) out.bodies.push({ x, y: foot, w: 4, h: b.y - foot }); foot = b.y + b.h; }
          out.bodies.push({ x, y: foot, w: 4, h: H - foot });
        }
      }
      if (has("shelves")) for (let k = tops && !has("niches") ? 0 : 1; k < rows; k += tops && !has("niches") ? 1 : 2) out.boards.push({ x: 2, y: 18 + (k * (H - 30)) / rows, w: W - 4, h: 3 });
      break;
    }
    case "cuisine": {
      const tall = W >= 240 ? 60 : 0, L = W - tall, up = kinds.filter((k) => k !== "drawer");
      bank({ x: 0, y: 8, w: L, h: 78 }, kinds.filter((k) => k !== "glass" && k !== "mirrored"), 60);
      out.boards.push({ x: 0, y: 86, w: L, h: 4 });
      const hood = Math.min(60, L * 0.25), at = L * 0.5 - hood / 2;
      for (const [x, wide] of [[0, at], [at + hood, L - at - hood]] as const) bank({ x, y: 145, w: wide, h: H - 145 }, up, 55, "shelves", open);
      prop("hood", { x: at, y: 152, w: hood, h: H - 152 });
      out.under.push({ x: 0, y: 145, w: L, h: H - 145 });
      if (tall) bank({ x: L, y: 8, w: tall, h: H - 8 }, up.filter((k) => k !== "glass" && k !== "slide").length ? up.filter((k) => k !== "glass" && k !== "slide").slice(0, 1) : ["door"], 60);
      break;
    }
  }
  if (!w.light.includes("under")) out.under = [];
  // one strip about every 60 cm, kept clear of what hangs on the wall
  if (w.light.includes("slats") && out.panel) {
    const p = out.panel, count = Math.max(2, Math.round(W / 60)), solid = [...out.bays, ...out.bodies, ...out.props.filter((o) => o.kind === "tv")];
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) * W) / count - 0.6;
      let foot = 0;
      for (const b of solid.filter((b) => x + 1.2 > b.x && x < b.x + b.w).sort((a, b) => a.y - b.y)) { if (b.y - foot > 8) out.lines.push({ x, y: foot, w: 1.2, h: b.y - foot }); foot = Math.max(foot, b.y + b.h); }
      if (p.h - foot > 8) out.lines.push({ x, y: foot, w: 1.2, h: p.h - foot });
    }
  }
  return out;
}
