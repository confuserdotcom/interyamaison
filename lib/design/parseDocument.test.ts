import { describe, expect, it } from "vitest";
import { z } from "zod";
import { decorIds, floorIds, parseWall, roomIds, styleIds } from "@/lib/rooms";
import { DOC_VERSION, fromAddress } from "./document";
import { parseDocument, shapeOf } from "./parseDocument";

// the same document, as a zod schema: parseDocument.ts is written out by hand and must agree with it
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

const good = ["r=living&s=arch&w=80&h=160&f=none&l=back", "type=neon&txt=Salam&w=90", "type=art&w=60&h=80", "type=wood&w=200&h=240", "type=wallpaper"]
  .map((q) => ({ ...fromAddress(new URLSearchParams(q)), context: { from: "miroir-rond", upload: undefined } }));
const odd = [undefined, null, "", "x", "x".repeat(2001), "mirror", "neon", "toString", 0, -1, 1.5, NaN, Infinity, true, false, [], [1, 2], [[1, 2]], [[1, 2, 3]], {}, { mm: [] }, { mm: [[1, 2], [3]] }, { x: 1, y: 2, z: 3 }, { x: 1 }, { from: "a", extra: 1 }];
/** every place in a document, as a path of keys */
const places = (v: unknown, path: (string | number)[] = []): (string | number)[][] => [path, ...(v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => places(x, [...path, k])) : [])];
const change = (doc: unknown, path: (string | number)[], to: unknown, drop: boolean): unknown => {
  if (!path.length) return to;
  const copy = structuredClone(doc) as Record<string | number, unknown>;
  let o = copy;
  for (const k of path.slice(0, -1)) o = o[k] as typeof o;
  if (drop) delete o[path.at(-1)!]; else o[path.at(-1)!] = to;
  return copy;
};

describe("parseDocument's hand-written check", () => {
  it("accepts and refuses exactly what the zod schema does, and keeps the same fields", () => {
    let taken = 0, refused = 0;
    for (const doc of good) {
      expect(shapeOf(doc)).not.toBeNull();
      for (const path of [...places(doc), ["extra"], ["items", 0, "piece", "extra"], ["items", 0, "piece", "custom"], ["items", 51]]) for (const [i, to] of [...odd, undefined].entries()) {
        const input = change(doc, path, to, i === odd.length);
        const r = documentSchema.safeParse(input), mine = shapeOf(input);
        if (r.success) taken++; else refused++;
        if (r.success !== !!mine) throw new Error(`${path.join(".")} = ${JSON.stringify(to)}: zod ${r.success ? "takes" : "refuses"} it`);
        if (r.success) expect(mine).toEqual(r.data);
      }
    }
    expect(taken).toBeGreaterThan(300);
    expect(refused).toBeGreaterThan(1000);
  });
  it("still brings the values within limits", () => {
    expect(parseDocument({ ...good[0], items: [{ ...good[0].items[0], piece: { ...good[0].items[0].piece, width: 99999 } }] })!.items[0].piece).not.toMatchObject({ width: 99999 });
    expect(parseDocument("no")).toBeNull();
  });
});
