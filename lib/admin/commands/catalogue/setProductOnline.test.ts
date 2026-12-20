import { describe, expect, it } from "vitest";
import { fakeCtx } from "@/tests/commands/fakeCtx";
import { execute } from "../execute";
import { setProductOnline } from "./setProductOnline";

const ID = "11111111-1111-4111-8111-111111111111";

describe("catalogue.set_online", () => {
  it("takes a product off the site and refreshes the shop", async () => {
    const f = fakeCtx({ answers: [{ data: [{ id: ID }] }] });
    expect(await execute(setProductOnline, { id: ID, active: false }, f.ctx)).toEqual({ ok: true, value: { id: ID, active: false } });
    expect(f.queries[0].calls[0]).toEqual(["update", [{ active: false }]]);
    expect(f.refreshed).toEqual(["tag:shop", "path:/admin/produits"]);
  });

  it("says so when the product is gone", async () => {
    const f = fakeCtx({ answers: [{ data: [] }] });
    expect(await execute(setProductOnline, { id: ID, active: true }, f.ctx)).toEqual({ ok: false, conflict: "Produit introuvable. Rechargez la page." });
    expect(f.refreshed).toEqual([]);
  });

  it("says the change failed when the database does", async () => {
    const f = fakeCtx({ answers: [{ error: { message: "boom" } }] });
    expect(await execute(setProductOnline, { id: ID, active: true }, f.ctx)).toEqual({ ok: false, failed: "Modification impossible. Réessayez." });
  });

  it("never sends a made-up id to the database", async () => {
    const f = fakeCtx();
    expect(await execute(setProductOnline, { id: "../x", active: true }, f.ctx)).toMatchObject({ ok: false, malformed: ["id: invalid_format"] });
    expect(f.queries).toHaveLength(0);
  });
});
