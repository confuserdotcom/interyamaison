import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromAddress, toAddress } from "@/lib/design/document";
import { parseDocument } from "@/lib/design/parseDocument";
import { madeOf, pieceFromQuery } from "@/lib/shop/pieces";
import { DEFAULT_RATES, priceFor, wallPrice } from "@/lib/shop/pricing";
import {
  FAMILIES, MESSAGE_MAX, NO_WALL_OFF, START, WORKS, type Key, type Storage, type Wall, type WallOff,
  choose, cores, dressUrl, families, familyOf, finishPaint, finishes, isWet, materials, mirrorShapes, MIRROR_CM, footOf, readMade, studioAddress, movedWords, offered, openings, panels, readShape, readWood, rooms, shapeOf, startWall, storages, studioUrl, wallText, wallWords, whyWords, why, woods, works,
} from ".";
import { layout } from "./layout";

const singles: Exclude<Key, "storage" | "light">[] = ["work", "room", "panel", "material", "wood", "core", "opening", "mirror"];
const valid = (w: Wall) => [...singles.filter((k) => why(w, k, w[k] as never)), ...w.storage.filter((s) => why(w, "storage", s)), ...w.light.filter((l) => why(w, "light", l))];
/** every subset of a list */
const subsets = <T,>(l: readonly T[]) => Array.from({ length: 1 << l.length }, (_, i) => l.filter((_, k) => i & (1 << k)));

describe("a wood piece composed on the page", () => {
  it("opens on something that can be made", () => expect(valid(startWall())).toEqual([]));

  it("brings every piece, room, style, material and finish back to one that can be made", () => {
    for (const work of works) for (const panel of panels) for (const material of materials) for (const room of rooms) {
      const w = choose(START, { work, panel, material, room }).wall;
      expect(valid(w), `${work} ${panel} ${material} ${room}`).toEqual([]);
      expect(w.work).toBe(work);
      for (const f of families) {
        const wood = woods.find((x) => familyOf(x) === f)!;
        const v = choose(w, { wood }).wall;
        expect(valid(v), `${work} ${panel} ${material} ${wood}`).toEqual([]);
      }
    }
  });

  it("draws every storage of every piece inside its box, at its smallest and largest", () => {
    for (const work of works) for (const storage of subsets(WORKS[work].storage)) for (const size of ["min", "start", "max"] as const) for (const unit of [true, false]) {
      const w = choose({ ...START, unit }, { work, unit, storage, width: WORKS[work].width[size], height: WORKS[work].height[size] }).wall;
      const l = layout(w), tag = `${work} ${size} ${storage.join("+")}`;
      for (const r of [...l.fronts, ...l.bays, ...l.bodies, ...l.boards]) {
        expect(r.w, tag).toBeGreaterThan(3);
        expect(r.h, tag).toBeGreaterThan(1);
        expect(r.x, tag).toBeGreaterThanOrEqual(-1.01);
        expect(r.x + r.w, tag).toBeLessThanOrEqual(w.width + 1.01);
        expect(r.y, tag).toBeGreaterThanOrEqual(0);
        expect(r.y + r.h, tag).toBeLessThanOrEqual(l.view);
      }
      expect(new Set(l.fronts.map((f) => f.id)).size).toBe(l.fronts.length);
      // fronts never lie on each other
      l.fronts.forEach((a, i) => l.fronts.slice(i + 1).forEach((b) => expect(a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01, `${tag} ${a.id} ${b.id}`).toBe(true)));
    }
  // over a second of work, and past the usual 5 s limit when the whole suite runs on a busy machine
  }, 30_000);

  it("shows each kind of door or drawer that was asked for, at the usual size", () => {
    const kind: Partial<Record<Storage, string>> = { doors: "door", slides: "slide", glass: "glass", mirrored: "mirrored", drawers: "drawer" };
    for (const work of works) for (const s of WORKS[work].storage) if (kind[s] && offered("storage").includes(s)) {
      const w = choose(START, { work, storage: [s] }).wall;
      expect(layout(w).fronts.some((f) => f.kind === kind[s]), `${work} ${s}`).toBe(true);
    }
  });

  it("refuses what the atelier could not make, and says why", () => {
    const bath = choose(START, { work: "vasque" }).wall;
    expect(isWet(bath)).toBe(true);
    expect(bath.core).toBe("hydro");
    expect(why(bath, "material", "solid")).toBe("solidWet");
    expect(why(START, "storage", "rail")).toBe("place");
    expect(why({ ...START, work: "tv", width: 130 }, "storage", "slides")).toBe("slides");
    expect(whyWords("solidWet", "fr")).toMatch(/humidité/);
    const textile = choose(START, { work: "lit", panel: "textile" });
    expect(textile.wall.material).toBe("fabric");
    expect(familyOf(textile.wall.wood)).toBe("fabrics");
    expect(textile.moved).toEqual(["material", "wood"]);
    expect(movedWords(textile.wall, textile.moved, "fr")).toBe("Ajusté : Tissu · Lin naturel");
  });

  it("lets a finish picked elsewhere bring its material", () => {
    expect(choose(START, { wood: "white" }).wall).toMatchObject({ wood: "white", material: "melamine" });
    expect(choose(START, { wood: "oak" }).wall).toMatchObject({ wood: "oak", material: "veneer" });
  });

  it("closes softly only what opens", () => {
    expect(choose(START, { storage: ["soft"] }).wall.storage).toEqual([]);
    expect(choose(START, { unit: false }).wall.storage).toEqual([]);
  });

  it("never shows, opens on or keeps a choice the owner hides", () => {
    const lists = { work: works, panel: panels, material: materials, wood: woods, storage: storages, opening: openings };
    for (const key of Object.keys(lists) as (keyof WallOff)[]) for (const id of lists[key]) {
      const off = { ...NO_WALL_OFF, [key]: [id] };
      const w = startWall(off);
      expect(valid(w), id).toEqual([]);
      expect(offered(key, off)).not.toContain(id);
      for (const work of offered("work", off)) {
        const v = choose(w, { work }, off).wall;
        expect(key === "storage" ? v.storage : [v[key]], `${id} ${work}`).not.toContain(id);
        expect(finishes(v, off).length).toBeGreaterThan(0);
      }
    }
  });

  it("says the whole piece in one message that fits the form", () => {
    expect(wallText(startWall(), "fr")).toBe("Bonjour Interya ! Je voudrais un prix pour ce projet : Entrée ; entrée, couloir ; 200 × 240 cm ; tasseaux ; placage bois naturel ; noyer naturel ; MDF standard ; miroir rond ; console suspendue ; rangements : tiroirs ; tiroir 100 × 22 cm (à 50 cm du bord gauche, 60 cm du sol) ; ouverture : sans poignée, à gorge ; LED : en haut, sous le meuble, autour du miroir, derrière le bardage.");
    const kept = Array.from({ length: 4 }, (_, i) => `Lune ${i} (Ø 80 cm, LED blanc chaud)`);
    for (const lang of ["fr", "en"] as const) for (const work of works) {
      const w = choose(START, { work, storage: WORKS[work].storage }).wall;
      expect(wallText(w, lang, kept).length).toBeLessThan(MESSAGE_MAX);
      expect(wallText(w, lang, kept)).toContain("Lune 3");
    }
    expect(wallText(choose(START, { work: "tv" }).wall, "fr")).not.toMatch(/miroir/);
  });

  it("names every choice in both languages, and has every texture", () => {
    for (const lang of ["fr", "en"] as const) {
      const t = wallWords(lang);
      for (const [list, names] of [[works, t.works], [rooms, t.rooms], [panels, t.panels], [materials, t.materials], [cores, t.cores], [storages, t.storage], [openings, t.openings], [mirrorShapes, t.mirrors], [woods, t.woods], [families, t.families]] as const)
        for (const id of list) expect((names as Record<string, string>)[id], id).toBeTruthy();
    }
    for (const id of woods) for (const small of [false, true]) { const f = finishPaint(id, small).match(/url\("(.+?)"\)/)?.[1]; if (f) expect(existsSync(`public${f}`), f).toBe(true); }
    expect(new Set(Object.values(FAMILIES).flat())).toEqual(new Set(families));
  });

  const in3D = (w: ReturnType<typeof startWall>) => fromAddress(new URL(studioUrl(w, "fr"), "https://x").searchParams);

  it("opens in the 3D studio exactly as it was composed, whatever the piece, the style and the finish (CON-457)", () => {
    const all = [...works.map((work) => ({ work })), ...panels.map((panel) => ({ work: "mur" as const, panel })), ...woods.map((wood) => ({ work: "mur" as const, wood }))];
    for (const patch of all) {
      const w = choose(START, { ...patch, storage: patch.work && WORKS[patch.work].storage }).wall, doc = in3D(w), p = doc.items[0].piece;
      if (p.kind !== "wood") throw new Error("not the wood");
      // the mirror is a piece of its own there, and so is the light around it
      expect(madeOf(p), JSON.stringify(patch)).toEqual({ ...w, mirror: "none", light: w.light.filter((l) => l !== "around") });
      expect(doc.items[0].at).toEqual({ x: 0, y: footOf(w) });
      // the studio writes the same address back
      expect(fromAddress(new URLSearchParams(toAddress(doc)))).toEqual(doc);
      expect(parseDocument(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
      expect(new URL(studioUrl(w, "fr"), "https://x").search.length).toBeLessThan(600);
    }
  });

  it("brings the mirror along, in its shape, over the console and with its light (CON-457)", () => {
    for (const mirror of mirrorShapes) {
      const w = choose(START, { mirror }).wall, items = in3D(w).items;
      if (mirror === "none") { expect(items).toHaveLength(1); continue; }
      const m = items[1];
      if (m?.piece.kind !== "mirror") throw new Error("no mirror");
      expect(m.piece).toMatchObject({ shape: MIRROR_CM[mirror].s, width: MIRROR_CM[mirror].w, height: MIRROR_CM[mirror].h, led: "back", mount: "wall" });
      expect(m.at!.x).toBe(0);
      expect(m.at!.y).toBeGreaterThan(80);
    }
    expect(in3D(choose(START, { work: "vasque", mirror: "round" }).wall).items[1].piece.kind).toBe("mirror");
    expect(in3D(choose(START, { light: ["top"] }).wall).items[1].piece).toMatchObject({ led: "none" });
    expect(in3D(choose(START, { work: "tv" }).wall).items).toHaveLength(1);
  });

  it("reads nothing but a real code, and takes the finish a product page writes beside it", () => {
    expect([readMade("", 200, 240), readMade("x.y", 200, 240), readMade("a".repeat(300), 1, 1)]).toEqual([null, null, null]);
    expect(readMade("tv", 9999, 1)).toMatchObject({ work: "tv", width: WORKS.tv.width.max, height: WORKS.tv.height.min });
    const q = new URLSearchParams(studioAddress(startWall())); q.set("mw", "oak-grey");
    const p = pieceFromQuery("wood", q);
    expect(p.kind === "wood" && madeOf(p)?.wood).toBe("oak-grey");
  });

  it("is priced from the owner’s list, and left to the atelier when the list does not cover it (CON-167)", () => {
    const p = in3D(startWall()).items[0].piece;
    expect(p.kind === "wood" && priceFor({ from: "studio", spec: p })).toMatchObject({ unit: wallPrice(startWall(), DEFAULT_RATES, false).total });
    const bed = in3D(choose(START, { work: "lit" }).wall).items[0].piece;
    expect(bed.kind === "wood" && priceFor({ from: "studio", spec: bed })).toMatchObject({ unit: 0, total: 0, estimate: false });
  });

  it("finds the shape of a mirror sold in the shop, and keeps the links that exist", () => {
    const q = (query: string) => shapeOf({ config: { type: "mirror", query } });
    expect(q("s=round&w=80")).toBe("round");
    expect(q("s=wavy")).toBe("organic");
    expect(shapeOf({})).toBe("round");
    expect(dressUrl("fr", "arch")).toBe("/fr?miroir=arch#entree");
    expect([readShape("arch"), readShape("<script>"), readWood("oak"), readWood("pine")]).toEqual(["arch", null, "oak", null]);
  });
});
