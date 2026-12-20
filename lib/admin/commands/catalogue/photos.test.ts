import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeCtx } from "@/tests/commands/fakeCtx";
import { SEED_PRODUCTS } from "@/lib/shop/catalog";
import { execute } from "../execute";
import { approvePhoto } from "./approvePhoto";
import { importSeed } from "./importSeed";
import { rejectPhoto } from "./rejectPhoto";

const BASE = "https://db.example.co";
const product = SEED_PRODUCTS[0];
const slug = product.slug;
const url = (name: string, s = slug) => `${BASE}/storage/v1/object/public/products/${s}/${name}`;
const row = (data: object = product) => ({ data: { id: "p1", version: 3, data } });

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", BASE));
afterEach(() => vi.unstubAllEnvs());

describe("catalogue.approve_photo", () => {
  it("refuses a picture from another product's folder, before reading anything", async () => {
    const f = fakeCtx();
    expect(await execute(approvePhoto, { slug, url: url("packshot.jpg", "autre-produit") }, f.ctx)).toEqual({ ok: false, invalid: "Cette image ne vient pas du dossier de ce produit." });
    expect(f.queries).toHaveLength(0);
  });

  it("refuses a picture whose name says no known shot", async () => {
    expect(await execute(approvePhoto, { slug, url: url("vacances.jpg") }, fakeCtx().ctx)).toEqual({ ok: false, invalid: "Type de photo inconnu." });
  });

  it("asks for the catalogue import when the product is not in the database", async () => {
    expect(await execute(approvePhoto, { slug, url: url("packshot.jpg") }, fakeCtx({ answers: [{ data: null }] }).ctx)).toMatchObject({ ok: false, invalid: expect.stringContaining("importez d’abord le catalogue") });
  });

  it("refuses a render-batch picture the product does not propose", async () => {
    const o = await execute(approvePhoto, { slug, url: url("packshot-0123456789ab.jpg") }, fakeCtx({ answers: [row({ ...product, proposed: [] })] }).ctx);
    expect(o).toMatchObject({ ok: false, invalid: expect.stringContaining("n’est pas proposée") });
  });

  it("publishes a script picture at the version read, and refreshes the shop", async () => {
    const f = fakeCtx({ answers: [row(), { data: { id: "p1" } }] });
    expect(await execute(approvePhoto, { slug, url: url("packshot.jpg"), w: 1600, h: 2000 }, f.ctx)).toEqual({ ok: true, value: { slug, url: url("packshot.jpg") } });
    const saved = f.queries[1].calls[0][1][0] as { data: { images: { src: string; w: number }[] } };
    expect(saved.data.images.find((i) => i.src === url("packshot.jpg"))).toMatchObject({ w: 1600 });
    expect(f.queries[1].calls).toContainEqual(["eq", ["version", 3]]);
    expect(f.refreshed).toEqual(["tag:shop", "path:/admin/produits/studio"]);
  });

  it("says the product changed in between, and saves nothing", async () => {
    const f = fakeCtx({ answers: [row(), { data: null }] });
    expect(await execute(approvePhoto, { slug, url: url("packshot.jpg") }, f.ctx)).toMatchObject({ ok: false, conflict: expect.stringContaining("modifié entre-temps") });
    expect(f.refreshed).toEqual([]);
  });
});

describe("catalogue.reject_photo", () => {
  it("never removes the product's only photo", async () => {
    const only = { ...product, images: [{ ...product.images[0], src: url("packshot.jpg") }] };
    const f = fakeCtx({ answers: [row(only)] });
    expect(await execute(rejectPhoto, { slug, url: url("packshot.jpg") }, f.ctx)).toMatchObject({ ok: false, invalid: expect.stringContaining("seule photo") });
    expect(f.queries.map((q) => q.table)).toEqual(["products"]);
  });

  it("deletes a waiting picture's file and refreshes the sheet", async () => {
    const f = fakeCtx({ answers: [{ data: null }, {}] });
    expect(await execute(rejectPhoto, { slug, url: url("packshot.jpg") }, f.ctx)).toEqual({ ok: true, value: { slug, url: url("packshot.jpg") } });
    expect(f.queries[1]).toEqual({ table: "storage:products", calls: [["remove", [[`${slug}/packshot.jpg`]]]] });
    expect(f.refreshed).toEqual(["path:/admin/produits/studio"]);
  });

  it("says when Storage fails", async () => {
    expect(await execute(rejectPhoto, { slug, url: url("packshot.jpg") }, fakeCtx({ answers: [{ data: null }, { error: { message: "down" } }] }).ctx)).toEqual({ ok: false, failed: "Suppression impossible. Réessayez." });
  });
});

describe("catalogue.import_seed", () => {
  it("adds the starter products without touching those already there", async () => {
    const f = fakeCtx({ answers: [{}] });
    expect(await execute(importSeed, {}, f.ctx)).toEqual({ ok: true, value: { products: SEED_PRODUCTS.length } });
    expect(f.queries[0].calls[0][0]).toBe("upsert");
    expect(f.queries[0].calls[0][1][1]).toEqual({ onConflict: "slug", ignoreDuplicates: true });
    expect(f.refreshed).toEqual(["tag:shop", "path:/admin/produits"]);
  });

  it("is refused to a role without the catalogue", async () => {
    expect(await execute(importSeed, {}, fakeCtx({ role: "artisan" }).ctx)).toEqual({ ok: false, refused: "denied" });
  });
});
