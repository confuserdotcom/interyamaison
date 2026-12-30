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
  // hung lower on a low wall, so a very large one stays under the ceiling
  return { x: (w.width - b.w) / 2, y: Math.min(88, w.height - b.h - 10), ...b };
}
/** the unit with doors, on a wall that has one */
export function unitOf(w: Wall): Box | null {
  if (!WORKS[w.work].unit || !w.unit || !hasUnitFronts(w)) return null;
  if (w.work === "tv") return { x: w.width * 0.08, y: 20, w: w.width * 0.84, h: 36 };
  if (w.work === "entree") { const u = Math.min(w.width * 0.72, 150); return { x: (w.width - u) / 2, y: 58, w: u, h: 22 }; }
  return null;
}
/** cm of thickness of a shelf, and the room kept over it for what stands on it */
const SHELF = 2.5, SHELF_ROOM = 20;
/**
 * The shelves of a wall whose pieces are free, sized to what hangs there: beside the screen or the mirror when there is
 * room for a real one, else as wide as the screen, or along the foot of an entrance. They keep to their side when the
 * wall has niches too.
 */
export function shelvesOf(w: Wall): Box[] {
  if (!isFree(w) || !w.storage.includes("shelves")) return [];
  const W = w.width, H = w.height, niches = w.storage.includes("niches");
  const boards = (x: number, wide: number, ys: number[]) => ys.filter((y) => y + SHELF + SHELF_ROOM <= H).map((y) => ({ x, y, w: wide, h: SHELF }));
  const beside = (side: number) => { const wide = Math.min(120, side - 14); return boards((side - wide) / 2, wide, [92, 130, 168]); };
  if (w.work === "tv") {
    const tv = screenOf(w), side = (W - tv.w) / 2;
    if (side >= 48) return beside(side);
    const over = tv.y + tv.h + 15;
    return boards(tv.x, tv.w, [...(tv.y >= 85 ? [tv.y - SHELF - SHELF_ROOM] : []), ...(niches ? [] : [over, over + 28])]);
  }
  if (w.work === "entree") {
    const m = w.mirror === "none" ? null : MIRROR_CM[w.mirror], side = m ? (W - m.w) / 2 : W * 0.45;
    if (side >= 44) return beside(side);
    const wide = Math.min(W - 20, 150);
    return boards((W - wide) / 2, wide, [30]);
  }
  const top = Math.min(H - 30, 190), low = Math.max(30, top - 90);
  return boards(W * (niches ? 0.06 : 0.14), W * (niches ? 0.42 : 0.72), top - low < 50 ? [low] : [low, (low + top) / 2, top - 4]);
}
/** what a piece may not cover */
export function obstacles(w: Wall): Box[] {
  const out: Box[] = shelvesOf(w).map((b) => ({ ...b, h: b.h + SHELF_ROOM })), unit = unitOf(w);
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

/** drawers side by side in the middle of the wall, all as wide as each other when they no longer fit as they are */
function inRow(w: Wall, row: readonly Item[], even = false): Item[] {
  const [least] = ITEM_CM.drawer.w, room = w.width - 2 * STEP, n = Math.max(1, Math.min(row.length, Math.floor(room / least))), kept = row.slice(0, n);
  const each = Math.floor(room / n / STEP) * STEP, tight = even || kept.reduce((sum, i) => sum + i.w, 0) > room;
  const wide = kept.map((i) => (tight ? Math.max(least, Math.min(each, ...kept.map((k) => k.w))) : i.w));
  let x = snap((w.width - wide.reduce((sum, v) => sum + v, 0)) / 2);
  return kept.map((i, k) => { const at = { ...i, x, w: wide[k] }; x += wide[k]; return at; });
}

/**
 * A new piece, sized to its wall: a niche beside the screen, or over it and as wide; a drawer next to the others.
 * `usual`: at the atelier's own sizes instead, for the sets sold at a set price.
 */
export function addItem(wall: Wall, items: readonly Item[], kind: Item["kind"], usual = false): Item[] | null {
  if (items.length >= ITEMS_MAX) return null;
  // the shelves make room for a first niche
  const w: Wall = kind === "niche" && !wall.storage.includes("niches") ? { ...wall, storage: [...wall.storage, "niches"] } : wall;
  const [sw, sh] = ITEM_CM[kind].start, led = kind === "niche" && w.light.includes("niches"), tv = w.work === "tv" ? screenOf(w) : null;
  const foot = w.work === "entree" ? 58 : 20, others = items.filter((i) => i.kind !== "drawer"), row = items.filter((i) => i.kind === "drawer");
  // a drawer joins a row of its equals instead of going on top of them
  if (kind === "drawer" && row.length && row.every((i) => i.y === row[0].y && i.w === row[0].w)) {
    const next = inRow(w, [...row, { ...row[0] }]);
    if (next.length > row.length && next.every((i) => free(w, others, i))) { let k = 0; return [...items.map((i) => (i.kind === "drawer" ? next[k++] : i)), next[k]]; }
  }
  if (kind === "drawer" && row.length && tv) {
    // the row is full: a second one, each drawer exactly over another. Never one dropped across two, or over the screen
    const base = Math.min(...row.map((i) => i.y)), over = row.filter((i) => i.y === base).map((i) => ({ ...i, y: base + 25 })).find((i) => free(w, items, i));
    return over ? [...items, over] : null;
  }
  const upright = [sw, sh], across = tv && [Math.min(w.width - 2 * Math.ceil(tv.x / STEP) * STEP, ITEM_CM.niche.w[1]), sw], beside = tv && (w.width - tv.w) / 2 >= sw + 10;
  const sizes = kind === "drawer" ? [[sw, sh], [70, sh], [50, sh]] : [...(usual || !across ? [upright] : beside ? [upright, across] : [across, upright]), [sh, sw], [sw, 60], [60, sw], [sw, sw]];
  for (const [iw, ih] of sizes) {
    if (iw > w.width) continue;
    // lying down, a niche goes over the screen, in the middle; upright, beside it
    const lying = kind === "niche" && iw > ih;
    const spot = findSpot(w, items, {
      kind, w: iw, h: ih, led, glass: false, x: kind === "drawer" || lying ? (w.width - iw) / 2 : w.width - iw - 10,
      y: kind === "drawer" ? foot : lying && tv ? tv.y + tv.h + 15 : 90,
    });
    if (spot) return [...items, spot];
  }
  return null;
}

/**
 * The pieces of a wall whose size changed, from where the visitor put them: what lines up with the screen still does,
 * what was beside it stays beside it, what was over it goes up or down with it. Drawers stay in their row.
 */
export function follow(w: Wall): Item[] {
  const f = w.from!;
  if (f.width === w.width && f.height === w.height && f.tv === w.tv) return [...f.items];
  const was: Wall = { ...w, width: f.width, height: f.height, tv: f.tv };
  /** half of what hangs in the middle, and half of the wall */
  const halves = (x: Wall) => [x.work === "tv" ? screenOf(x).w / 2 : x.work === "entree" && x.mirror !== "none" ? MIRROR_CM[x.mirror].w / 2 : 0, x.width / 2];
  const [m0, h0] = halves(was), [m1, h1] = halves(w);
  const reach = (d: number) => { const a = Math.abs(d), to = m0 && a <= m0 ? (a * m1) / m0 : h0 > m0 ? m1 + ((a - m0) * (h1 - m1)) / (h0 - m0) : h1; return Math.sign(d) * to; };
  // both edges are brought to the grid from their own side, so what was centred stays centred
  const edge = (x: number) => { const d = reach(x - h0); return d <= 0 ? snap(h1 + d) : w.width - snap(h1 - d); };
  const top = (x: Wall) => { const s = screenOf(x); return s.y + s.h; };
  const lift = w.work === "tv" ? top(w) - top(was) : 0;
  const moved = f.items.map((it) => {
    const y = lift && it.y >= top(was) - 1 ? it.y + lift : it.y;
    // only what lies along the screen grows with it: an upright niche keeps its width
    if (w.work === "tv" && it.w > it.h) { const x = edge(it.x); return { ...it, x, y, w: edge(it.x + it.w) - x }; }
    return { ...it, x: h1 + reach(it.x + it.w / 2 - h0) - it.w / 2, y };
  });
  const rows = new Map<number, number[]>();
  f.items.forEach((it, i) => { if (it.kind === "drawer") rows.set(it.y, [...(rows.get(it.y) ?? []), i]); });
  const gone = new Set<number>();
  for (const ids of rows.values()) if (ids.length > 1) {
    ids.sort((a, b) => f.items[a].x - f.items[b].x);
    const row = ids.map((i) => settle(w, moved[i])), same = new Set(ids.map((i) => f.items[i].w)).size === 1;
    if (!same && row.every((r, k) => !k || r.x >= row[k - 1].x + row[k - 1].w) && row.at(-1)!.x + row.at(-1)!.w <= w.width) continue;
    const touching = ids.every((i, k) => !k || f.items[i].x <= f.items[ids[k - 1]].x + f.items[ids[k - 1]].w);
    if (!touching && row.every((r, k) => !k || r.x >= row[k - 1].x + row[k - 1].w)) continue;
    const next = inRow(w, row, same);
    ids.forEach((i, k) => { if (next[k]) moved[i] = next[k]; else gone.add(i); });
  }
  return moved.filter((_, i) => !gone.has(i));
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
    } else out = addItem(w, out, "niche", true) ?? out;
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
