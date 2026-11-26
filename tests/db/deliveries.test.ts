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
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type View = Record<string, any>;

/** an accepted order with two mirrors and a delivery fee; returns it, its mirrors and its link token */
async function order(lines?: Record<string, unknown>[]) {
  const { data, error } = await service().rpc("submit_request", { p: { source: "contact", name: "Karim Idrissi", phone: phone(), lang: "fr" } });
  if (error) throw error;
  const qn = ok(await s.rpc("create_quote", {
    p_client: null, p_request: (data![0] as { id: string }).id,
    p_lines: lines ?? [
      { kind: "item", label: "Arche", qty: 1, unit_c: 200000 },
      { kind: "item", label: "Rond", qty: 1, unit_c: 100000 },
      { kind: "delivery", label: "Livraison", qty: 1, unit_c: 10000 },
    ],
  })) as string;
  const q = ok(await s.from("quotes").select("id, version").eq("number", qn).single());
  ok(await s.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const q2 = ok(await s.from("quotes").select("version").eq("id", q.id).single());
  const on = ok(await s.rpc("accept_quote", { p_id: q.id, p_version: q2.version })) as string;
  const o = ok(await s.from("orders").select("id, number, status, agreed_c").eq("number", on).single());
  const items = ok(await s.from("order_items").select("id, label").eq("order_id", o.id).eq("kind", "item").order("position"));
  const link = ok(await s.rpc("client_link_for", { p_quote: q.id, p_order: null }))[0] as { token: string };
  return { o, items, token: link.token };
}
const statusOf = async (id: string) => ok(await s.from("orders").select("status").eq("id", id).single()).status;
const plan = (orderId: string, p: Record<string, unknown>) => s.rpc("save_delivery", { p_id: null, p_version: 0, p_order: orderId, p });
const step = (id: string, to: string, signedBy?: string, sig?: string) =>
  s.rpc("delivery_step", { p_id: id, p_to: to, p_signed_by: signedBy ?? null, p_signature: sig ?? null });
const today = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);

beforeAll(async () => {
  staff = await makeUser("staff", "Chauffeur Atelier");
  s = await signedIn(staff);
});

describe("deliveries", () => {
  test("the van: planned, on its way, delivered with a signature; the order follows", async () => {
    const { o, items } = await order();
    const id = ok(await plan(o.id, { mode: "van", planned_on: today(), slot: "morning", address: "Rue 12, Lazaret", city: "Oujda", driver_id: staff.id, install: true })) as string;
    const d = ok(await s.from("deliveries").select("*").eq("id", id).single());
    expect(d).toMatchObject({ mode: "van", status: "planned", slot: "morning", install: true, driver_id: staff.id, courier: null, cod_c: 0 });
    // no items given: every mirror goes
    expect(ok(await s.from("delivery_items").select("item_id").eq("delivery_id", id)).map((x) => x.item_id).sort()).toEqual(items.map((i) => i.id).sort());
    expect(await statusOf(o.id)).toBe("confirmed");

    expect(ok(await step(id, "out"))).toMatchObject({ from: "confirmed", to: "out_for_delivery" });
    // a signature must really be in the order's folder in storage
    const sig = `orders/${o.id}/${crypto.randomUUID()}.png`;
    expect((await step(id, "delivered", "Karim", sig)).error).toMatchObject({ message: "bad_signature" });
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    expect((await service().storage.from("work").upload(sig, png, { contentType: "image/png" })).error).toBeNull();
    expect(ok(await step(id, "delivered", "Karim", sig))).toMatchObject({ from: "out_for_delivery", to: "delivered" });
    const after = ok(await s.from("deliveries").select("status, signature_path, signed_by, delivered_at, out_at").eq("id", id).single());
    expect(after).toMatchObject({ status: "delivered", signature_path: sig, signed_by: "Karim" });
    expect(after.delivered_at).not.toBeNull();
    // a finished delivery can't move or change
    expect((await step(id, "cancelled")).error).toMatchObject({ message: "bad_move" });
    const v = ok(await s.from("deliveries").select("version").eq("id", id).single());
    expect((await s.rpc("save_delivery", { p_id: id, p_version: v.version, p_order: null, p: { mode: "van" } })).error).toMatchObject({ message: "delivery_closed" });
    const ev = ok(await s.from("order_events").select("meta").eq("order_id", o.id).eq("kind", "delivery").order("at"));
    expect(ev.map((e) => (e.meta as { to: string }).to)).toEqual(["planned", "out", "delivered"]);
  });

  test("two trips: the order is delivered only when every mirror has arrived", async () => {
    const { o, items } = await order();
    const a = ok(await plan(o.id, { mode: "van", items: [items[0].id] })) as string;
    // that mirror is taken; the other one is free
    expect((await plan(o.id, { mode: "van", items: [items[0].id] })).error).toMatchObject({ message: "item_taken" });
    const b = ok(await plan(o.id, { mode: "van" })) as string;
    expect(ok(await s.from("delivery_items").select("item_id").eq("delivery_id", b)).map((x) => x.item_id)).toEqual([items[1].id]);
    // nothing left to send
    expect((await plan(o.id, { mode: "van" })).error).toMatchObject({ message: "nothing_to_deliver" });
    // a mirror of another order is refused
    const other = await order();
    expect((await plan(o.id, { mode: "van", items: [other.items[0].id] })).error).toMatchObject({ message: "bad_delivery" });

    expect(ok(await step(a, "delivered"))).toMatchObject({ from: "confirmed", to: "out_for_delivery" });
    expect(ok(await step(b, "out"))).toMatchObject({ from: "out_for_delivery", to: "out_for_delivery" });
    expect(ok(await step(b, "delivered"))).toMatchObject({ to: "delivered" });
  });

  test("cancelling the only delivery on its way puts the order back", async () => {
    const { o } = await order();
    const a = ok(await plan(o.id, { mode: "van" })) as string;
    ok(await step(a, "out"));
    expect(await statusOf(o.id)).toBe("out_for_delivery");
    // the steps aren't all ticked: back to the workshop
    expect(ok(await step(a, "cancelled"))).toMatchObject({ from: "out_for_delivery", to: "in_production" });
    // its mirrors are free again
    const b = ok(await plan(o.id, { mode: "van" })) as string;
    expect(ok(await s.from("delivery_items").select("item_id").eq("delivery_id", b))).toHaveLength(2);
    // a held order doesn't leave
    ok(await s.from("orders").update({ status: "on_hold" }).eq("id", o.id));
    expect((await step(b, "out")).error).toMatchObject({ message: "order_on_hold" });
  });

  test("courier: tracking, and the cash it collects is held by the courier on arrival", async () => {
    const { o, token } = await order();
    // a courier needs a name; the cash can't go past what's left to pay
    expect((await plan(o.id, { mode: "courier" })).error).toMatchObject({ message: "no_courier" });
    expect((await plan(o.id, { mode: "courier", courier: "Amana", cod_c: o.agreed_c + 1 })).error).toMatchObject({ message: "over_left", details: String(o.agreed_c) });
    const id = ok(await plan(o.id, {
      mode: "courier", courier: "Amana", tracking: "AM123456789MA", tracking_url: "https://example.com/suivi?n=AM123456789MA",
      fee_c: 4500, cod_c: 150000, city: "Casablanca", slot: "morning", driver_id: staff.id, install: true,
    })) as string;
    // van-only fields are dropped for a courier
    expect(ok(await s.from("deliveries").select("slot, driver_id, install, fee_c").eq("id", id).single())).toEqual({ slot: null, driver_id: null, install: false, fee_c: 4500 });
    // a tracking page must be a plain https link
    const v = ok(await s.from("deliveries").select("version").eq("id", id).single());
    expect((await s.rpc("save_delivery", { p_id: id, p_version: v.version, p_order: null, p: { mode: "courier", courier: "Amana", tracking_url: "javascript:alert(1)" } })).error).toBeTruthy();
    // someone else's change wins: an old version is refused
    expect((await s.rpc("save_delivery", { p_id: id, p_version: v.version - 1, p_order: null, p: { mode: "courier", courier: "CTM" } })).error).toMatchObject({ message: "stale" });

    ok(await step(id, "out"));
    const seen = (ok(await anon().rpc("client_view", { p_token: token })) as View).order;
    expect(seen.status).toBe("out_for_delivery");
    expect(seen.deliveries).toEqual([expect.objectContaining({ mode: "courier", status: "out", courier: "Amana", tracking: "AM123456789MA", tracking_url: "https://example.com/suivi?n=AM123456789MA", city: "Casablanca" })]);
    expect(seen.deliveries[0].planned_on).not.toBeNull();
    expect(JSON.stringify(seen.deliveries)).not.toMatch(/fee_c|cod_c|driver|address/);

    ok(await step(id, "delivered"));
    const pays = ok(await s.from("payments").select("id, method, state, amount_c, kind").eq("order_id", o.id));
    expect(pays).toEqual([expect.objectContaining({ method: "cod", state: "held_by_courier", amount_c: 150000, kind: "balance" })]);
    expect(ok(await s.from("deliveries").select("cod_payment").eq("id", id).single()).cod_payment).toBe(pays[0].id);
    expect(ok(await s.from("order_list").select("held_c").eq("id", o.id).single()).held_c).toBe(150000);
  });

  test("arrival photos join the order; the client sees them, and never the signature or address", async () => {
    const { o, token } = await order();
    const id = ok(await plan(o.id, { mode: "van", address: "Rue des Orangers 4", city: "Oujda", driver_id: staff.id })) as string;
    const path = `orders/${o.id}/${crypto.randomUUID()}.jpg`;
    expect((await s.rpc("add_delivery_photo", { p_delivery: id, p_path: path })).error).toMatchObject({ message: "bad_photo" });
    expect((await service().storage.from("work").upload(path, new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), { contentType: "image/jpeg" })).error).toBeNull();
    ok(await s.rpc("add_delivery_photo", { p_delivery: id, p_path: path }));
    expect(ok(await s.from("order_photos").select("delivery_id").eq("path", path).single()).delivery_id).toBe(id);
    const sig = `orders/${o.id}/${crypto.randomUUID()}.png`;
    await service().storage.from("work").upload(sig, new Uint8Array([0x89, 0x50]), { contentType: "image/png" });
    ok(await step(id, "delivered", "Karim", sig));
    const v = ok(await anon().rpc("client_view", { p_token: token })) as View;
    expect(v.order.photos).toEqual([expect.objectContaining({ path, delivery: true })]);
    const text = JSON.stringify(v);
    expect(text).not.toContain(sig);
    expect(text).not.toContain("Orangers");
    expect(text).not.toContain("Chauffeur");
  });

  test("the deliveries list, and outsiders see and do nothing", async () => {
    const { o } = await order();
    const id = ok(await plan(o.id, { mode: "van", planned_on: today() })) as string;
    const row = ok(await s.from("delivery_list").select("number, client_name, items_n, mode, status").eq("id", id).single());
    expect(row).toMatchObject({ number: o.number, client_name: "Karim Idrissi", items_n: 2, mode: "van", status: "planned" });
    expect((await anon().from("deliveries").select("id")).data ?? []).toEqual([]);
    expect((await anon().from("delivery_list").select("id")).data ?? []).toEqual([]);
    expect((await anon().rpc("save_delivery", { p_id: null, p_version: 0, p_order: o.id, p: { mode: "van" } })).error).toBeTruthy();
    expect((await anon().rpc("delivery_step", { p_id: id, p_to: "out", p_signed_by: null, p_signature: null })).error).toBeTruthy();
    expect((await s.rpc("items_free", { p_order: o.id, p_skip: null })).error).toBeTruthy();
  });

  test("a cancelled order's deliveries can only be cancelled", async () => {
    const { o } = await order();
    const id = ok(await plan(o.id, { mode: "van" })) as string;
    const m = await signedIn(await makeUser("manager", "Gérant Livraisons"));
    const v = ok(await m.from("orders").select("version").eq("id", o.id).single());
    ok(await m.rpc("cancel_order", { p_order: o.id, p_version: v.version, p_reason: "test", p_outcome: null }));
    expect((await step(id, "out")).error).toMatchObject({ message: "order_cancelled" });
    expect((await plan(o.id, { mode: "van" })).error).toMatchObject({ message: "order_cancelled" });
    ok(await step(id, "cancelled"));
    expect(await statusOf(o.id)).toBe("cancelled");
  });
});
