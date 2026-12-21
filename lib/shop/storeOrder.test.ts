import { describe, expect, test } from "vitest";
import type { CartLine, Totals } from "./order";
import { orderEmail, storeOrder } from "./storeOrder";

const refs = () => { let n = 0; return () => `INT-${++n}`; };

describe("storeOrder (CON-208)", () => {
  test("saved on the first try", async () => {
    expect(await storeOrder(async () => ({ error: null }), refs())).toEqual({ stored: true, ref: "INT-1" });
  });

  test("a reference already taken draws a new one", async () => {
    const tried: string[] = [];
    const r = await storeOrder(async (ref) => { tried.push(ref); return { error: tried.length < 2 ? { code: "23505", message: "dup" } : null }; }, refs());
    expect(r).toEqual({ stored: true, ref: "INT-2" });
    expect(tried).toEqual(["INT-1", "INT-2"]);
  });

  test("any other error stops at once and is not saved", async () => {
    let calls = 0;
    const r = await storeOrder(async () => { calls++; return { error: { code: "08006", message: "connection lost" } }; }, refs());
    expect(r).toEqual({ stored: false, ref: "INT-1", reason: "connection lost" });
    expect(calls).toBe(1);
  });

  test("three references taken in a row is not saved either", async () => {
    const r = await storeOrder(async () => ({ error: { code: "23505", message: "dup" } }), refs());
    expect(r.stored).toBe(false);
  });

  test("a thrown insert (network) propagates, so the caller refuses", async () => {
    await expect(storeOrder(async () => { throw new Error("fetch failed"); }, refs())).rejects.toThrow("fetch failed");
  });
});

describe("storeOrder: the same attempt sent twice (CON-393)", () => {
  const repeat = { code: "23505", message: 'duplicate key value violates unique constraint "shop_orders_idempotency_key_unique"' };

  test("answers the first order's ref, marked as a repeat, and draws no new ref", async () => {
    let calls = 0;
    const r = await storeOrder(async () => { calls++; return { error: repeat }; }, refs(), async () => "INT-FIRST");
    expect(r).toEqual({ stored: true, ref: "INT-FIRST", repeat: true });
    expect(calls).toBe(1);
  });

  test("a repeat whose first order cannot be read is not called saved", async () => {
    expect((await storeOrder(async () => ({ error: repeat }), refs(), async () => null)).stored).toBe(false);
    expect((await storeOrder(async () => ({ error: repeat }), refs())).stored).toBe(false);
  });

  test("a ref collision still draws a new ref, even with a key", async () => {
    let calls = 0;
    const r = await storeOrder(async () => ({ error: ++calls < 2 ? { code: "23505", message: 'violates unique constraint "shop_orders_ref_key"' } : null }), refs(), async () => "INT-FIRST");
    expect(r).toEqual({ stored: true, ref: "INT-2" });
  });
});

describe("orderEmail", () => {
  const line = { qty: 2, title: "Miroir Lune", detail: "80 cm", unit: 1200, estimate: false } as CartLine;
  const t: Totals = { subtotal: 2400, delivery: 50, total: 2450, deposit: 0, balance: 2450, custom: false, estimate: false };
  const c = { name: "Salma <b>", phone: "+212600000000", email: "", city: "Oujda", address: undefined, zone: "oujda", payment: "cod" as const, note: undefined, lang: "fr" as const };

  test("a saved order sends the order", () => {
    const m = orderEmail("order", "INT-AB12", [line], t, c);
    expect(m.subject).toMatch(/^Commande INT-AB12 — 2\s450\sDH — Salma/);
    expect(m.text).toMatch(/^Nouvelle commande INT-AB12/);
    expect(m.text).toContain("2 × Miroir Lune — 80 cm");
  });

  test("an unsaved order sends an alert, with what is needed to call back", () => {
    const m = orderEmail("unsaved", "INT-AB12", [line], t, c);
    expect(m.subject).toMatch(/^⚠ Commande non enregistrée/);
    expect(m.text).toMatch(/^ALERTE : commande NON enregistrée/);
    expect(m.text).toContain("+212600000000");
    expect(m.html).toContain("Salma &lt;b&gt;");
  });
});
