// "Convert to atelier order" (CON-24, ADR 0002): a web order becomes an atelier order, once,
// with the amounts the website charged, never re-priced.
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let staff: TestUser;
let s: SupabaseClient;

const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};

const custom = {
  id: "l1", kind: "custom", title: "Néon sur mesure", detail: "« salam », 90 cm, blanc chaud", qty: 1, unit: 1800,
  estimate: true, madeToOrder: true, fragile: false, config: { type: "neon", query: "type=neon&t=salam&w=90" },
};
const product = { id: "l2", kind: "product", slug: "miroir-arche", variant: "60x90", title: "Miroir Arche", detail: "60 × 90 cm", qty: 2, unit: 1200, estimate: false, madeToOrder: false, fragile: true };

/** a web order as checkout writes it: centimes (CON-210); the lines keep the cart's dirhams */
async function shopOrder(over: Record<string, unknown> = {}) {
  const ref = `INT-${Array.from({ length: 6 }, () => "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 32)]).join("")}`;
  const row = {
    ref, payment_method: "cod", customer_name: "Salma Web", phone: phone(), email: null, city: "Oujda", address: "12 rue X", zone: "oujda",
    lines: [custom, product], subtotal_c: 420000, delivery_c: 5000, total_c: 425000, deposit_c: 90000, lang: "fr", ...over,
  };
  return ok(await service().from("shop_orders").insert(row).select("id, ref, version, phone").single());
}
const convert = (c: SupabaseClient, o: { ref: string; version: number; phone: string | null }) =>
  c.rpc("convert_shop_order", { p_ref: o.ref, p_version: o.version, p_phone: o.phone });

beforeAll(async () => {
  staff = await makeUser("staff", "Staff Convert");
  s = await signedIn(staff);
});

describe("convert_shop_order", () => {
  test("creates the atelier order with the web amounts, lines and design, linked both ways", async () => {
    const so = await shopOrder();
    const number = ok(await convert(s, so)) as string;
    expect(number).toMatch(/^C-/);
    const o = ok(await s.from("orders").select("id, agreed_c, deposit_c, shop_order_id, request_id, quote_id, note, client_id").eq("number", number).single());
    expect(o).toMatchObject({ agreed_c: 425000, deposit_c: 90000, shop_order_id: so.id, request_id: null, quote_id: null });
    expect(o.note).toContain(so.ref);

    const items = ok(await s.from("order_items").select("position, kind, label, detail, qty, unit_c, design").eq("order_id", o.id).order("position"));
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ kind: "item", label: "Néon sur mesure", qty: 1, unit_c: 180000, design: { config: custom.config } });
    expect(items[0].detail).toMatch(/estimation/i);
    expect(items[1]).toMatchObject({ kind: "item", label: "Miroir Arche", qty: 2, unit_c: 120000, design: { slug: "miroir-arche", variant: "60x90" } });
    expect(items[2]).toMatchObject({ kind: "delivery", qty: 1, unit_c: 5000 });
    // the lines add up to the agreed amount: nothing was re-priced
    expect(items.reduce((n: number, i: { qty: number; unit_c: number }) => n + i.qty * i.unit_c, 0)).toBe(o.agreed_c);

    const c = ok(await s.from("clients").select("name, phone, city, lang").eq("id", o.client_id).single());
    expect(c).toEqual({ name: "Salma Web", phone: so.phone, city: "Oujda", lang: "fr" });
    const ev = ok(await s.from("order_events").select("kind, meta").eq("order_id", o.id));
    expect(ev).toEqual([expect.objectContaining({ kind: "created", meta: expect.objectContaining({ shop_order: so.ref }) })]);
  });

  test("the design on a web line goes to the atelier item, and changes no amount (CON-20)", async () => {
    const design = { v: 1, room: "salon", items: [{ piece: { kind: "neon" }, at: { x: 40, y: 170 }, rot: 0 }, { piece: { kind: "mirror", custom: null }, at: null, rot: 0 }] };
    const so = await shopOrder({ lines: [{ ...custom, design }, product] });
    const number = ok(await convert(s, so)) as string;
    const o = ok(await s.from("orders").select("id, agreed_c").eq("number", number).single());
    const items = ok(await s.from("order_items").select("design, unit_c").eq("order_id", o.id).order("position"));
    expect(items[0]).toEqual({ design: expect.objectContaining({ config: custom.config, design }), unit_c: 180000 });
    expect(items[1].design).not.toHaveProperty("design");
    expect(o.agreed_c).toBe(425000);
  });

  test("a second call returns the same atelier order and creates nothing", async () => {
    const so = await shopOrder();
    const a = ok(await convert(s, so));
    const b = ok(await convert(s, so));
    expect(b).toBe(a);
    const n = await s.from("orders").select("id", { count: "exact", head: true }).eq("shop_order_id", so.id);
    expect(n.count).toBe(1);
  });

  test("an existing client is reused, found by phone", async () => {
    const p = phone();
    const first = ok(await convert(s, await shopOrder({ phone: p })));
    const second = ok(await convert(s, await shopOrder({ phone: p, customer_name: "Salma W." })));
    const rows = ok(await s.from("orders").select("client_id").in("number", [first, second]));
    expect(new Set(rows.map((r: { client_id: string }) => r.client_id)).size).toBe(1);
  });

  test("without a usable phone, the client is found or made by e-mail", async () => {
    const email = `web-${Math.random().toString(36).slice(2)}@example.com`;
    const n = ok(await convert(s, { ...(await shopOrder({ email })), phone: null }));
    const o = ok(await s.from("orders").select("client_id").eq("number", n).single());
    expect(ok(await s.from("clients").select("email, phone").eq("id", o.client_id).single())).toEqual({ email, phone: null });
    const none = await convert(s, { ...(await shopOrder({ email: null })), phone: null });
    expect(none.error?.message).toMatch(/no_contact/);
  });

  test("refuses a stale page, a cancelled order, and lines that do not add up", async () => {
    const so = await shopOrder();
    expect((await convert(s, { ...so, version: so.version + 1 })).error?.message).toMatch(/stale/);
    const gone = await shopOrder({ status: "cancelled" });
    expect((await convert(s, gone)).error?.message).toMatch(/cancelled/);
    const odd = await shopOrder({ total_c: 999900 });
    expect((await convert(s, odd)).error?.message).toMatch(/totals_mismatch/);
    expect((await convert(s, { ...so, ref: "INT-ZZZZZZ" })).error?.message).toMatch(/not_found/);
  });

  test("only someone who may write sales can convert", async () => {
    const so = await shopOrder();
    expect((await convert(anon(), so)).error).not.toBeNull();
    for (const role of ["artisan", "accountant"] as const) {
      const c = await signedIn(await makeUser(role));
      expect((await convert(c, so)).error?.message, role).toMatch(/forbidden|permission/);
    }
    const n = await service().from("orders").select("id", { count: "exact", head: true }).eq("shop_order_id", so.id);
    expect(n.count).toBe(0);
  });
});
