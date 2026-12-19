import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { loadDemo } from "@/lib/demo/load";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let staff: TestUser, boss: TestUser;
let s: SupabaseClient, m: SupabaseClient;

const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const tag = () => `t${Math.random().toString(36).slice(2, 10)}`;
const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const spec = (x: Record<string, unknown>) => ({ v: 1, query: "", spec: { shape: "rect", width: 100, height: 50, frame: "none", led: "none", antifog: false, mount: "wall", qty: 1, ...x } });

/** a request, an accepted order with its glass reserved, cut, paid and a van delivery planned */
async function order(name: string, glass: string) {
  const r = (ok(await service().rpc("submit_request", { p: { source: "contact", name, phone: phone(), lang: "fr" } })) as { id: string }[])[0];
  const lines = [{ kind: "item", label: "Miroir", qty: 1, unit_c: 100000, design: spec({ glass }) }];
  const qn = ok(await s.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: lines })) as string;
  const q = ok(await s.from("quotes").select("id, version").eq("number", qn).single());
  ok(await s.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const q2 = ok(await s.from("quotes").select("version").eq("id", q.id).single());
  const on = ok(await s.rpc("accept_quote", { p_id: q.id, p_version: q2.version })) as string;
  const o = ok(await s.from("orders").select("id, number, client_id, quote_id").eq("number", on).single());
  const item = ok(await s.from("order_items").select("id").eq("order_id", o.id).single());
  ok(await s.rpc("reserve_order", { p_order: o.id, p_needs: [{ kind: "glass", variant: glass, qty: 0.5, item: item.id }] }));
  const cut = ok(await s.from("production_steps").select("id").eq("order_id", o.id).eq("step", "cut").single());
  ok(await s.rpc("tick_step", { p_step: cut.id, p_done: true }));
  ok(await s.rpc("record_payment", { p_order: o.id, p_kind: "deposit", p_method: "cash", p_amount: 50000, p_on: new Date().toISOString().slice(0, 10), p_note: null }));
  ok(await s.rpc("save_delivery", { p_id: null, p_version: 0, p_order: o.id, p: { mode: "van", planned_on: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), address: "Rue 1" } }));
  return { request: r.id, o };
}
const onHand = async (id: string) => Number(ok(await s.from("material_list").select("on_hand").eq("id", id).single()).on_hand);

beforeAll(async () => {
  staff = await makeUser("staff", "Atelier Démo");
  boss = await makeUser("manager", "Gérante Démo");
  s = await signedIn(staff);
  m = await signedIn(boss);
  // a run that stopped half-way leaves demo rows behind: start from none
  ok(await m.rpc("purge_demo"));
});

describe("demo data", () => {
  test("only the manager loads, reads or removes the demo", async () => {
    for (const fn of ["demo_state", "purge_demo"]) expect((await s.rpc(fn)).error).toMatchObject({ message: "manager_only" });
    expect((await s.rpc("mark_demo", { p_clients: [], p_suppliers: [], p_materials: [] })).error).toMatchObject({ message: "manager_only" });
    expect((await anon().rpc("purge_demo")).error?.code).toBe("42501");
  });

  test("removing the demo takes everything hanging off demo clients, gives real stock back, and leaves real work alone", async () => {
    const g = tag();
    // a real glass both orders draw on, and a demo glass and supplier
    const realGlass = ok(await m.rpc("save_material", { p_id: null, p_version: 0, p: { name: "Verre réel", kind: "glass", variant: g, unit: "m2", on_hand: 10 } })) as string;
    const supplier = ok(await m.rpc("save_supplier", { p_id: null, p_version: 0, p: { name: `Fournisseur démo ${g}` } })) as string;
    const demoGlass = ok(await m.rpc("save_material", { p_id: null, p_version: 0, p: { name: "Verre démo", kind: "glass", variant: `${g}-demo`, unit: "m2", on_hand: 4, supplier_id: supplier } })) as string;

    const real = await order("Client réel", g);
    const demo = await order("Client démo", g);
    // the demo client also booked a measuring visit
    const at = new Date(Math.floor((Date.now() + 2 * 3600_000) / 60_000) * 60_000).toISOString();
    const visit = ok(await s.rpc("save_appointment", { p_id: null, p_version: 0, p: { kind: "measure", request_id: demo.request, client_id: demo.o.client_id, starts_at: at, address: "Rue 2" } })) as string;
    expect(await onHand(realGlass)).toBeCloseTo(9, 3); // two cuts of 0,5

    ok(await m.rpc("mark_demo", { p_clients: [demo.o.client_id], p_suppliers: [supplier], p_materials: [demoGlass] }));
    expect(ok(await m.rpc("demo_state"))).toMatchObject({ clients: 1, orders: 1, materials: 1, suppliers: 1 });

    const out = ok(await m.rpc("purge_demo")) as { clients: number; orders: number; order_ids: string[]; visit_ids: string[] };
    expect(out).toMatchObject({ clients: 1, orders: 1, order_ids: [demo.o.id], visit_ids: [visit] });
    expect(ok(await m.rpc("demo_state"))).toMatchObject({ clients: 0, orders: 0, materials: 0, suppliers: 0 });

    // the demo is gone, down to its history
    const sv = service();
    for (const [table, col, id] of [
      ["orders", "id", demo.o.id], ["quotes", "id", demo.o.quote_id], ["requests", "id", demo.request], ["clients", "id", demo.o.client_id],
      ["payments", "order_id", demo.o.id], ["deliveries", "order_id", demo.o.id], ["production_steps", "order_id", demo.o.id],
      ["reservations", "order_id", demo.o.id], ["stock_moves", "order_id", demo.o.id], ["order_events", "order_id", demo.o.id],
      ["appointments", "id", visit], ["client_links", "request_id", demo.request], ["materials", "id", demoGlass], ["suppliers", "id", supplier],
    ] as const) expect(ok(await sv.from(table).select("*").eq(col, id)), `${table} left`).toEqual([]);
    expect(ok(await sv.from("activity").select("id").in("row_id", [demo.o.id, demo.request, demo.o.client_id, visit, demoGlass]))).toEqual([]);

    // the real order is untouched, and the real glass the demo cut is back on the shelf
    expect(ok(await sv.from("orders").select("id").eq("id", real.o.id))).toHaveLength(1);
    expect(ok(await sv.from("payments").select("id").eq("order_id", real.o.id))).toHaveLength(1);
    expect(ok(await sv.from("reservations").select("state").eq("order_id", real.o.id))).toEqual([{ state: "used" }]);
    expect(await onHand(realGlass)).toBeCloseTo(9.5, 3);

    // numbering never runs below what remains
    const year = Number(real.o.number.split("-")[1]);
    const last = ok(await sv.from("doc_counters").select("last").eq("kind", "C").eq("year", year).single()).last as number;
    expect(last).toBeGreaterThanOrEqual(Number(real.o.number.split("-")[2]));

    // nothing left to remove: a second run is harmless
    expect(ok(await m.rpc("purge_demo"))).toMatchObject({ clients: 0, orders: 0 });
  });

  test("the demo loads a full week through the real steps, and goes again in one step", { timeout: 120_000 }, async () => {
    ok(await m.rpc("purge_demo"));
    const r = await loadDemo(m as never, service() as never, { id: boss.id });
    expect(r, JSON.stringify(r)).toMatchObject({ ok: true });
    if (!r.ok) return;
    expect(r.orders).toHaveLength(4);
    expect(ok(await m.rpc("demo_state"))).toMatchObject({ clients: 9, orders: 4, materials: 12, suppliers: 2 });

    const sv = service();
    const orders = ok(await sv.from("orders").select("id, number, status, agreed_c").in("number", r.orders));
    expect(orders).toHaveLength(4);
    // the first order went all the way: delivered and paid in full
    const first = orders.find((o) => o.number === r.orders[0])!;
    const paid = ok(await sv.from("payments").select("amount_c").eq("order_id", first.id)) as { amount_c: number }[];
    expect(paid.reduce((a, p) => a + p.amount_c, 0)).toBe(first.agreed_c);
    expect(ok(await sv.from("deliveries").select("status").eq("order_id", first.id))).toEqual([{ status: "delivered" }]);
    // every order drew on the demo stock
    for (const o of orders) expect(ok(await sv.from("reservations").select("id").eq("order_id", o.id)).length, o.number).toBeGreaterThan(0);
    // one quote waiting, one draft, one visit booked
    expect(ok(await sv.from("appointments").select("id").eq("kind", "measure").gt("starts_at", new Date().toISOString())).length).toBeGreaterThan(0);

    // one step takes all of it away again
    const out = ok(await m.rpc("purge_demo")) as { clients: number; orders: number };
    expect(out).toMatchObject({ clients: 9, orders: 4 });
    expect(ok(await m.rpc("demo_state"))).toMatchObject({ clients: 0, orders: 0, materials: 0, suppliers: 0 });
    expect(ok(await sv.from("orders").select("id").in("number", r.orders))).toEqual([]);
  });
});

// CON-310 step 5: the demo ends by itself, and nothing can stop it from going
describe("a demo that ends by itself", () => {
  const LEGAL = { legal_name: "Interya Démo SARL", address: "Rue Test, Oujda", ice: "001234567000089", if_number: "12345678", rc: "4567 Oujda", patente: "45678901" };

  test("only the manager says when it ends, ten minutes to thirty days ahead, and only while a demo is loaded", async () => {
    ok(await m.rpc("purge_demo"));
    const soon = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
    expect((await m.rpc("set_demo_end", { p_ends_at: soon(120) })).error).toMatchObject({ message: "no_demo" });
    const d = await order("Client démo fin", tag());
    ok(await m.rpc("mark_demo", { p_clients: [d.o.client_id], p_suppliers: [], p_materials: [] }));
    expect((await s.rpc("set_demo_end", { p_ends_at: soon(120) })).error).toMatchObject({ message: "manager_only" });
    expect((await m.rpc("set_demo_end", { p_ends_at: soon(2) })).error).toMatchObject({ message: "demo_end_range" });
    expect((await m.rpc("set_demo_end", { p_ends_at: soon(60 * 24 * 31) })).error).toMatchObject({ message: "demo_end_range" });
    ok(await m.rpc("set_demo_end", { p_ends_at: soon(120) }));
    // the whole team reads when it ends (the banner); nobody writes it directly
    expect(ok(await s.from("demo_run").select("ends_at"))).toHaveLength(1);
    expect((await s.from("demo_run").update({ ends_at: soon(5) }).eq("id", 1).select("id")).data ?? []).toHaveLength(0);
    ok(await m.rpc("purge_demo"));
    expect(ok(await service().from("demo_run").select("id"))).toEqual([]);
  });

  test("the scheduler removes it once its end has passed, and not before; nobody else can call that", async () => {
    const d = await order("Client démo expirée", tag());
    ok(await m.rpc("mark_demo", { p_clients: [d.o.client_id], p_suppliers: [], p_materials: [] }));
    ok(await m.rpc("set_demo_end", { p_ends_at: new Date(Date.now() + 3600_000).toISOString() }));
    expect((await m.rpc("end_expired_demo")).error?.code).toBe("42501");
    expect((await s.rpc("end_expired_demo")).error?.code).toBe("42501");
    const sv = service();
    expect(ok(await sv.rpc("end_expired_demo"))).toBeNull();
    expect(ok(await sv.from("orders").select("id").eq("id", d.o.id))).toHaveLength(1);
    // the end passes
    ok(await sv.from("demo_run").update({ ends_at: new Date(Date.now() - 60_000).toISOString() }).eq("id", 1));
    expect(ok(await sv.rpc("end_expired_demo"))).toMatchObject({ clients: 1, orders: 1, order_ids: [d.o.id] });
    expect(ok(await sv.from("orders").select("id").eq("id", d.o.id))).toEqual([]);
    expect(ok(await sv.from("demo_run").select("id"))).toEqual([]);
  });

  test("an after-sales case on a demo order goes with it; it used to block the whole removal", async () => {
    const d = await order("Client démo SAV", tag());
    ok(await m.rpc("mark_demo", { p_clients: [d.o.client_id], p_suppliers: [], p_materials: [] }));
    const sv = service();
    // a case opens only once a delivery is done: the planned van trip leaves, then arrives, as the team marks it
    const trip = ok(await sv.from("deliveries").select("id").eq("order_id", d.o.id).single());
    for (const to of ["out", "delivered"]) ok(await s.rpc("delivery_step", { p_id: trip.id, p_to: to, p_signed_by: null, p_signature: null }));
    const k = ok(await sv.from("aftersales_cases").insert({ order_id: d.o.id, kind: "led", description: "Bande LED éteinte" }).select("id").single());
    expect(ok(await m.rpc("purge_demo"))).toMatchObject({ orders: 1 });
    expect(ok(await sv.from("aftersales_cases").select("id").eq("id", k.id))).toEqual([]);
  });

  test("a demo order gets no invoice (a legal number) and no card link (real money)", async () => {
    const sv = service();
    const before = ok(await sv.from("invoice_settings").select(Object.keys(LEGAL).join(", ")).eq("id", 1).single());
    try {
      ok(await sv.from("invoice_settings").update(LEGAL).eq("id", 1));
      const d = await order("Client démo facture", tag());
      ok(await m.rpc("mark_demo", { p_clients: [d.o.client_id], p_suppliers: [], p_materials: [] }));
      expect((await m.rpc("issue_invoice", { p_order: d.o.id, p_payment: null, p_buyer: { name: "Démo", address: "Rue 1, Oujda" } })).error).toMatchObject({ message: "demo_order" });
      expect((await m.rpc("create_payment_link", { p_order: d.o.id, p_kind: "balance", p_amount: 10000, p_days: 7 })).error).toMatchObject({ message: "demo_order" });
      expect(ok(await sv.from("invoices").select("id").eq("order_id", d.o.id))).toEqual([]);
      ok(await m.rpc("purge_demo"));
    } finally {
      await sv.from("invoice_settings").update(before as never).eq("id", 1);
    }
  });
});
