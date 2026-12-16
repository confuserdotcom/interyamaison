// Promotions (CON-79, ADR 0006): who sees and changes them, and how a web order bought with one
// becomes an atelier order that shows the discount.
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let manager: TestUser;
let staff: TestUser;
let m: SupabaseClient;
let st: SupabaseClient;

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const tag = () => Math.random().toString(36).slice(2, 8).toUpperCase();
// Rows are never deleted, and the browser tests run on the same database afterwards: a test
// promotion only names a product that does not exist, so it can never discount a real checkout.
const row = (over: Record<string, unknown> = {}) => ({ name: `Soldes ${tag()}`, scope: "products", products: ["test-no-such-piece"], kind: "percent", value: 10, ...over });

beforeAll(async () => {
  [manager, staff] = await Promise.all([makeUser("manager", "Manager Promo"), makeUser("staff", "Staff Promo")]);
  [m, st] = await Promise.all([signedIn(manager), signedIn(staff)]);
});

describe("promotions: who reads and writes", () => {
  test("owner and manager create and change one; the version and author follow", async () => {
    const p = ok(await m.from("promotions").insert(row()).select("id, version, updated_by").single());
    expect(p.version).toBe(1);
    const u = ok(await m.from("promotions").update({ value: 15 }).eq("id", p.id).select("value, version, updated_by").single());
    expect(u).toMatchObject({ value: 15, version: 2, updated_by: manager.id });
  });

  test("a manager without the second step cannot write", async () => {
    const half = await signedIn(manager, { secondStep: false });
    const r = await half.from("promotions").insert(row()).select("id");
    expect(r.error).not.toBeNull();
  });

  test("staff and visitors cannot write", async () => {
    expect((await st.from("promotions").insert(row()).select("id")).error).not.toBeNull();
    expect((await anon().from("promotions").insert(row()).select("id")).error).not.toBeNull();
  });

  test("nobody deletes one: past orders point at it", async () => {
    const p = ok(await m.from("promotions").insert(row()).select("id").single());
    await m.from("promotions").delete().eq("id", p.id);
    expect(ok(await service().from("promotions").select("id").eq("id", p.id))).toHaveLength(1);
  });

  test("visitors see running promotions without a code: never a code, never one planned for later", async () => {
    const t = tag();
    const open = ok(await m.from("promotions").insert(row({ name: `Ouverte ${t}` })).select("id").single());
    const coded = ok(await m.from("promotions").insert(row({ name: `Code ${t}`, code: `HIVER${t}` })).select("id").single());
    const off = ok(await m.from("promotions").insert(row({ name: `Arrêt ${t}`, active: false })).select("id").single());
    const ended = ok(await m.from("promotions").insert(row({ name: `Finie ${t}`, starts_at: "2020-01-01", ends_at: "2020-02-01" })).select("id").single());
    const later = ok(await m.from("promotions").insert(row({ name: `Prévue ${t}`, starts_at: "2099-01-01" })).select("id").single());
    const seen = ok(await anon().from("promotions").select("id, code").like("name", `%${t}`)).map((r: { id: string }) => r.id);
    expect(seen).toEqual([open.id]);
    // the team sees them all
    const team = ok(await st.from("promotions").select("id").like("name", `%${t}`)).map((r: { id: string }) => r.id).sort();
    expect(team).toEqual([open.id, coded.id, off.id, ended.id, later.id].sort());
  });

  test("refuses a promotion the engine could not trust", async () => {
    const bad = [
      row({ value: 0 }), row({ value: 95 }), row({ kind: "both" }), row({ scope: "categories" }),
      row({ code: "hiver 26" }), row({ starts_at: "2026-12-10", ends_at: "2026-12-01" }),
    ];
    for (const b of bad) expect((await m.from("promotions").insert(b).select("id")).error, JSON.stringify(b)).not.toBeNull();
    // an amount may be more than 90 dirhams
    expect((await m.from("promotions").insert(row({ kind: "amount", value: 200 })).select("id")).error).toBeNull();
  });
});

describe("convert_shop_order keeps the discount", () => {
  test("a line bought with a promotion: list price, minus the discount, same total", async () => {
    const promo = { id: "00000000-0000-0000-0000-000000000079", name: "Soldes", code: null, off: 120 };
    const line = { id: "l1", kind: "product", slug: "miroir-arche", variant: "60x90", title: "Miroir Arche", detail: "60 × 90 cm", qty: 2, unit: 1080, was: 1200, promo, estimate: false, madeToOrder: false, fragile: true };
    const plain = { id: "l2", kind: "product", slug: "neon-salam", variant: "60", title: "Néon Salam", detail: "60 cm", qty: 1, unit: 900, estimate: false, madeToOrder: false, fragile: false };
    const ref = `INT-${tag()}`;
    const so = ok(await service().from("shop_orders").insert({
      ref, payment_method: "cod", customer_name: "Promo Web", phone: `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`,
      city: "Oujda", address: "1 rue Y", zone: "oujda", lines: [line, plain], subtotal_c: 306000, delivery_c: 0, total_c: 306000, deposit_c: 0, lang: "fr",
    }).select("ref, version, phone").single());
    const number = ok(await st.rpc("convert_shop_order", { p_ref: so.ref, p_version: so.version, p_phone: so.phone })) as string;
    const o = ok(await st.from("orders").select("id, agreed_c").eq("number", number).single());
    const items = ok(await st.from("order_items").select("position, qty, unit_c, discount_c, design").eq("order_id", o.id).order("position"));
    // design drops empty keys, so a promotion without a code is kept without `code`
    expect(items[0]).toMatchObject({ qty: 2, unit_c: 120000, discount_c: 24000, design: { promo: { id: promo.id, name: promo.name, off: promo.off } } });
    expect(items[1]).toMatchObject({ qty: 1, unit_c: 90000, discount_c: 0 });
    expect(items.reduce((n: number, i: { qty: number; unit_c: number; discount_c: number }) => n + i.qty * i.unit_c - i.discount_c, 0)).toBe(o.agreed_c);
  });
});
