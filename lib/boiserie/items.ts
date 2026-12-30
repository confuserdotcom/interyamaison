import { MIRROR_CM, STEP, WORKS, tvBox, type Item, type Wall, type Work } from "./options";

/**
 * The niches and drawers a visitor moves and resizes on the wall (CON-167). Everything snaps to a
 * grid of STEP cm, stays on the panel and never covers the television, the mirror or another piece.
 * Pure, so the drag, the arrow keys and the number boxes obey the same rules and are tested without a browser.
 */
export type Box = { x: number; y: number; w: number; h: number };
/** the walls whose pieces can be placed freely */
export const FREE: readonly Work[] = ["entree", "tv", "mur"];
export const isFree = (w: Pick<Wall, "work">) => FREE.includes(w.work);
/** how many pieces one wall may hold: they travel in its link */
export const ITEMS_MAX = 8;
/** cm. A drawer is always 22 high and 30 deep: that is how the atelier makes it */
export const ITEM_CM = { niche: { w: [20, 200], h: [20, 240], start: [30, 100] }, drawer: { w: [50, 200], h: [22, 22], start: [100, 22] } } as const;

const snap = (n: number) => Math.round(n / STEP) * STEP;
const hit = (a: Box, b: Box) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;
const FRONTS = ["doors", "slides", "glass", "mirrored"] as const;
/** a unit with doors is drawn as one piece, its drawers inside it: only drawers alone move by themselves */
export const hasUnitFronts = (w: Pick<Wall, "storage">) => FRONTS.some((s) => w.storage.includes(s));
/** the part of the wall that is wood */
const panelOf = (w: Wall): Box => ({ x: 0, y: 0, w: w.width, h: w.panel === "dado" ? Math.min(110, w.height) : w.height });

/** the screen on a TV wall, in cm; a link from before the sizes keeps the screen it had */
export function screenOf(w: Wall): Box {
  const b = w.tv ? tvBox(w.tv) : { w: Math.min(146, w.width * 0.7), h: Math.min(146, w.width * 0.7) * 0.57 };
  return { x: (w.width - b.w) / 2, y: 88, ...b };
}
/** the unit with doors, on a wall that has one */
export function unitOf(w: Wall): Box | null {
  if (!WORKS[w.work].unit || !w.unit || !hasUnitFronts(w)) return null;
  if (w.work === "tv") return { x: w.width * 0.08, y: 20, w: w.width * 0.84, h: 36 };
  if (w.work === "entree") { const u = Math.min(w.width * 0.72, 150); return { x: (w.width - u) / 2, y: 58, w: u, h: 22 }; }
  return null;
}
/** what a piece may not cover */
export function obstacles(w: Wall): Box[] {
  const out: Box[] = [], unit = unitOf(w);
  if (w.work === "tv") out.push(screenOf(w));
  if (w.work === "entree" && w.mirror !== "none") { const m = MIRROR_CM[w.mirror]; out.push({ x: w.width / 2 - m.w / 2, y: 152 - m.h / 2, w: m.w, h: m.h }); }
  if (unit) out.push(unit);
  return out;
}

/** a piece brought to the grid, to a size that is made and inside the wood */
export function settle(w: Wall, it: Item): Item {
  const p = panelOf(w), lim = ITEM_CM[it.kind];
  const size = (n: number, [a, b]: readonly [number, number], room: number) => (a === b ? a : Math.max(a, Math.min(b, Math.floor(room / STEP) * STEP, snap(n))));
  const iw = size(it.w, lim.w, p.w), ih = size(it.h, lim.h, p.h);
  const inside = (n: number, room: number) => Math.max(0, Math.min(Math.floor(room / STEP) * STEP, snap(n)));
  return { ...it, w: iw, h: ih, x: inside(it.x, p.w - iw), y: inside(it.y, p.h - ih) };
}
const free = (w: Wall, others: readonly Box[], it: Item) => {
  const p = panelOf(w);
  return it.x + it.w <= p.w && it.y + it.h <= p.h && ![...obstacles(w), ...others].some((o) => hit(it, o));
};

/** the pieces with number `i` moved or resized; null when it would cover something */
export function place(w: Wall, items: readonly Item[], i: number, part: Partial<Item>): Item[] | null {
  const next = settle(w, { ...items[i], ...part });
  return free(w, items.filter((_, k) => k !== i), next) ? items.map((it, k) => (k === i ? next : it)) : null;
}

/** the free place nearest to where a piece would like to be; null when the wall is full */
export function findSpot(w: Wall, others: readonly Item[], want: Item): Item | null {
  const it = settle(w, want), p = panelOf(w);
  let best: Item | null = null, far = Infinity;
  for (let y = 0; y + it.h <= p.h; y += STEP) for (let x = 0; x + it.w <= p.w; x += STEP) {
    const d = (x - it.x) ** 2 + (y - it.y) ** 2;
    if (d < far && free(w, others, { ...it, x, y })) { best = { ...it, x, y }; far = d; }
  }
  return best;
}

/** a new piece of the usual size, where there is room: upright, then lying down, then smaller */
export function addItem(w: Wall, items: readonly Item[], kind: Item["kind"]): Item[] | null {
  if (items.length >= ITEMS_MAX) return null;
  const [sw, sh] = ITEM_CM[kind].start, led = kind === "niche" && w.light.includes("niches");
  const sizes = kind === "drawer" ? [[sw, sh], [70, sh], [50, sh]] : [[sw, sh], [sh, sw], [sw, 60], [60, sw], [sw, sw]];
  for (const [iw, ih] of sizes) {
    if (iw > w.width) continue;
    // lying down, a niche goes over the screen, in the middle; upright, beside it
    const lying = kind === "niche" && iw > ih, tv = w.work === "tv" ? screenOf(w) : null;
    const spot = findSpot(w, items, {
      kind, w: iw, h: ih, led, glass: false, x: kind === "drawer" || lying ? (w.width - iw) / 2 : w.width - iw - 10,
      y: kind === "drawer" ? (w.work === "entree" ? 58 : 20) : lying && tv ? tv.y + tv.h + 15 : 90,
    });
    if (spot) return [...items, spot];
  }
  return null;
}

/** where the atelier would put them: what a wall shows until the visitor moves something */
function usual(w: Wall): Item[] {
  let out: Item[] = [];
  const led = w.light.includes("niches");
  if (w.storage.includes("drawers") && w.unit && WORKS[w.work].unit && !hasUnitFronts(w)) {
    // the atelier's drawer is 1 m wide: as many as the wall takes, side by side
    const n = Math.max(1, Math.min(4, Math.floor((w.width - 10) / 100))), each = Math.min(100, snap(w.width - 10));
    const y = w.work === "entree" ? 58 : 20, count = w.work === "entree" ? 1 : n;
    const x = snap((w.width - count * each) / 2);
    for (let i = 0; i < count; i++) out.push(settle(w, { kind: "drawer", x: x + i * each, y, w: each, h: 22, led: false, glass: false }));
  }
  if (w.storage.includes("niches")) {
    if (w.work === "mur") {
      const from = w.storage.includes("shelves") ? w.width * 0.54 : 0, room = w.width - from, n = Math.max(1, Math.min(4, Math.floor(room / 75)));
      for (let i = 0; i < n; i++) {
        const spot = findSpot(w, out, { kind: "niche", x: from + ((i + 0.5) * room) / n - 15, y: 90, w: 30, h: 100, led, glass: false });
        if (spot) out.push(spot);
      }
    } else out = addItem(w, out, "niche") ?? out;
  }
  return out;
}

/** the pieces on the wall: the visitor's own, or the usual ones */
export function itemsOf(w: Wall): readonly Item[] {
  if (!isFree(w)) return [];
  return w.items ?? usual(w);
}

/** the visitor's pieces after the wall changed: each keeps its place, moves to the nearest free one, or goes when there is none */
export function refit(w: Wall): { items: Item[]; lost: boolean } {
  const kept: Item[] = [];
  let lost = false;
  for (const raw of (w.items ?? []).slice(0, ITEMS_MAX)) {
    if (raw.kind === "drawer" && (!WORKS[w.work].unit || !w.unit || hasUnitFronts(w))) { lost = true; continue; }
    const it = settle(w, raw), spot = free(w, kept, it) ? it : findSpot(w, kept, it);
    if (spot) kept.push(spot); else lost = true;
  }
  return { items: kept, lost };
}

/** "n120-90-30-100-1_d30-20-100-22-0": the kind, its place and size, then 1 for its light plus 2 for its glass */
export const writeItems = (items: readonly Item[]) => items.map((i) => `${i.kind[0]}${[i.x, i.y, i.w, i.h, (i.led ? 1 : 0) + (i.glass ? 2 : 0)].join("-")}`).join("_");
export function readItems(code: string): Item[] {
  return code.split("_").slice(0, ITEMS_MAX).flatMap((s) => {
    const m = /^([nd])(\d{1,3})-(\d{1,3})-(\d{1,3})-(\d{1,3})-([0-3])$/.exec(s);
    if (!m) return [];
    const niche = m[1] === "n", flags = Number(m[6]);
    return [{ kind: niche ? "niche" as const : "drawer" as const, x: +m[2], y: +m[3], w: +m[4], h: +m[5], led: niche && (flags & 1) > 0, glass: niche && flags > 1 }];
  });
}
