import { describe, expect, it } from "vitest";
import { parseProduct, toValues } from "@/lib/admin/productForm";
import { SEED_PRODUCTS } from "@/lib/shop/catalog";
import { changesKey, priceChanges } from "@/lib/shop/priceChanges";
import { fakeCtx, methods } from "@/tests/commands/fakeCtx";
import { execute } from "../execute";
import { STALE_PRODUCT, saveProduct } from "./saveProduct";

const ID = "11111111-1111-4111-8111-111111111111";
const seed = SEED_PRODUCTS.find((p) => p.variants?.length)!;
const values = () => structuredClone(toValues(seed, 10));
/** the same product with its first size 100 DH dearer */
const dearer = () => { const v = values(); v.variants[0].price = String(Number(v.variants[0].price) + 100); return v; };
const keyFor = (v: ReturnType<typeof values>) => {
  const p = parseProduct(v);
  if (!p.ok) throw new Error("fixture does not parse");
  return changesKey(priceChanges(seed, p.product));
};

describe("catalogue.save_product", () => {
  it("adds a new product and refreshes the shop", async () => {
    const f = fakeCtx({ answers: [{ data: { version: 1 } }] });
    const o = await execute(saveProduct, { values: values() }, f.ctx);
    expect(o).toMatchObject({ ok: true, value: { slug: seed.slug, version: 1 } });
    expect(methods(f.queries[0])).toEqual(["insert", "select", "maybeSingle"]);
    expect(f.refreshed).toEqual(["tag:shop", "path:/admin/produits"]);
  });

  it("names the fields to correct and writes nothing", async () => {
    const v = values(); v.name = " ";
    const f = fakeCtx();
    const o = await execute(saveProduct, { values: v }, f.ctx);
    expect(o).toMatchObject({ ok: false, invalid: "Corrigez les champs signalés.", fields: { name: expect.any(String) } });
    expect(f.queries).toHaveLength(0);
  });

  it("does not save a price change the person has not seen, and lists it", async () => {
    const f = fakeCtx({ answers: [{ data: { data: seed } }] });
    const o = await execute(saveProduct, { id: ID, version: 3, values: dearer() }, f.ctx);
    expect(o).toMatchObject({ ok: false, confirm: { key: keyFor(dearer()), changes: [expect.objectContaining({ what: "size" })] } });
    expect(f.queries).toHaveLength(1);
    expect(f.refreshed).toEqual([]);
  });

  it("saves the price change once its exact list is confirmed", async () => {
    const f = fakeCtx({ answers: [{ data: { data: seed } }, { data: { version: 4 } }] });
    const o = await execute(saveProduct, { id: ID, version: 3, values: dearer(), confirmed: keyFor(dearer()) }, f.ctx);
    expect(o).toMatchObject({ ok: true, value: { version: 4 } });
    expect(methods(f.queries[1])).toEqual(["update", "eq", "eq", "select", "maybeSingle"]);
  });

  it("refuses an old confirmation when the stored prices changed since", async () => {
    const f = fakeCtx({ answers: [{ data: { data: seed } }] });
    const o = await execute(saveProduct, { id: ID, version: 3, values: dearer(), confirmed: "[]" }, f.ctx);
    expect(o).toMatchObject({ ok: false, confirm: expect.anything() });
  });

  it("keeps pictures waiting in the contact sheet (ADR 0013)", async () => {
    const proposed = [{ src: "x.webp" }];
    const f = fakeCtx({ answers: [{ data: { data: { ...seed, proposed } } }, { data: { version: 4 } }] });
    await execute(saveProduct, { id: ID, version: 3, values: values() }, f.ctx);
    const row = f.queries[1].calls[0][1][0] as { data: { proposed: unknown } };
    expect(row.data.proposed).toEqual(proposed);
  });

  it("reports a conflict when the version read is gone, and when someone saved in between", async () => {
    const gone = fakeCtx({ answers: [{ data: null }] });
    expect(await execute(saveProduct, { id: ID, version: 3, values: values() }, gone.ctx)).toEqual({ ok: false, conflict: STALE_PRODUCT });
    const raced = fakeCtx({ answers: [{ data: { data: seed } }, { data: null }] });
    expect(await execute(saveProduct, { id: ID, version: 3, values: values() }, raced.ctx)).toEqual({ ok: false, conflict: STALE_PRODUCT });
    expect(raced.refreshed).toEqual([]);
  });

  it("points at the address when it is already taken", async () => {
    const f = fakeCtx({ answers: [{ error: { message: "duplicate", code: "23505" } }] });
    expect(await execute(saveProduct, { values: values() }, f.ctx)).toMatchObject({ ok: false, fields: { slug: "Cette adresse existe déjà." } });
  });

  it("says the save failed when the database does", async () => {
    const f = fakeCtx({ answers: [{ error: { message: "boom" } }] });
    expect(await execute(saveProduct, { id: ID, version: 3, values: values() }, f.ctx)).toEqual({ ok: false, failed: "Enregistrement impossible. Réessayez." });
  });

  it("is refused to a role without catalogue.write", async () => {
    const f = fakeCtx({ role: "staff" });
    expect(await execute(saveProduct, { values: values() }, f.ctx)).toEqual({ ok: false, refused: "denied" });
    expect(f.queries).toHaveLength(0);
  });
});
