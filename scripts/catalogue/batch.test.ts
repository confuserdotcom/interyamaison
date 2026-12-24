import { describe, expect, it } from "vitest";
import { MIN } from "@/lib/ai/shotPlan";
import { SEED_PRODUCTS } from "@/lib/shop/seed";
import { checkBatch } from "./batch.mjs";

const oak = SEED_PRODUCTS.find((p) => p.slug === "tasseaux-chene")!;
const products = [{ slug: oak.slug, data: oak }];
const SHA = "b".repeat(64);
const W = 2 * MIN.room, H = Math.round((W * 9) / 16);
const item = (x: Record<string, unknown> = {}) => ({ file: "r1.png", slug: oak.slug, shot: "room", shows: { finish: "oak" }, sha256: SHA, w: W, h: H, ...x });
const batch = (items: unknown[], x: Record<string, unknown> = {}) => ({ pipeline: "blender", version: "1.0", at: "2026-12-14T10:00:00Z", items, ...x });
const files = (x: Record<string, unknown> = {}) => new Map([["r1.png", { sha256: SHA, bytes: 1000, w: W, h: H, format: "png", ...x }]]);

describe("checkBatch", () => {
  it("plans a good batch", () => {
    const { errors, plan } = checkBatch(batch([item({ inputs: "cache-key" })]), products, files());
    expect(errors).toEqual([]);
    expect(plan).toEqual([{
      file: "r1.png", slug: oak.slug, path: `${oak.slug}/room-bbbbbbbbbbbb.png`, contentType: "image/png",
      record: { shot: "room", shows: { finish: "oak" }, source: "render", sha256: SHA, bytes: 1000, w: W, h: H, from: "blender 1.0", at: "2026-12-14T10:00:00Z" },
    }]);
  });
  it("needs the batch header and items", () => {
    expect(checkBatch(batch([item()], { pipeline: "" }), products, files()).errors[0]).toMatch(/pipeline/);
    expect(checkBatch(batch([]), products, files()).errors).toContain('batch.json: "items" is empty');
    expect(checkBatch(batch(Array(501).fill(item())), products, files()).errors.at(-1)).toMatch(/500/);
  });
  it("refuses the whole batch on one bad item, and plans nothing", () => {
    const r = checkBatch(batch([item(), item({ file: "r2.png" })]), products, files());
    expect(r.errors).toEqual(["item 2 (r2.png): file not found in the folder"]);
    expect(r.plan).toEqual([]);
  });
  it("checks each item against its file and product", () => {
    const one = (it: Record<string, unknown>, f: Record<string, unknown> = {}) => checkBatch(batch([item(it)]), products, files(f)).errors.join(" ");
    expect(one({ file: "../r1.png" })).toMatch(/PNG or JPEG name/);
    expect(one({ slug: "nope" })).toMatch(/no product "nope"/);
    expect(one({ shot: "selfie" })).toMatch(/shot inconnu/);
    expect(one({}, { sha256: "c".repeat(64) })).toMatch(/sha256 does not match/);
    expect(one({}, { w: W + 2 })).toMatch(/the file is/);
    expect(one({}, { format: "webp" })).toMatch(/PNG or JPEG only/);
    expect(one({ w: 1600, h: 900 }, { w: 1600, h: 900 })).toMatch(/needs at least/);
    expect(one({ h: W }, { h: W })).toMatch(/is 16:9/);
    expect(one({ shows: { finish: "teak" } })).toMatch(/finish = teak/);
  });
  it("takes a portrait ambiance room of 1000 px, and no other room that size (CON-453)", () => {
    const f = files({ w: 1000, h: 1250 }), x = { w: 1000, h: 1250 };
    expect(checkBatch(batch([item({ ...x, source: "ambiance" })]), products, f).errors).toEqual([]);
    expect(checkBatch(batch([item(x)]), products, f).errors).toHaveLength(2);
  });
  it("refuses two items of the same shot and choices", () => {
    const f = new Map([...files(), ["r2.png", { sha256: SHA, bytes: 1000, w: W, h: H, format: "png" }]]);
    expect(checkBatch(batch([item(), item({ file: "r2.png" })]), products, f).errors.join(" ")).toMatch(/same room/);
  });
});
