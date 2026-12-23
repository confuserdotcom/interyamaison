// The artisan sees the work and the deliveries and no money at all, on the page or by asking the
// database directly (CON-435). Everyone else reads exactly what they read before.
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { Ctx } from "@/lib/admin/commands/types";
import type { Role } from "@/lib/admin/permissions/matrix";
import { anon, makeUser, service, signedIn } from "./clients";

vi.mock("@/lib/track/send", () => ({ sendStageUpdate: vi.fn() }));
vi.mock("@/lib/shop/data", () => ({ getProducts: async () => [], getShopSettings: async () => ({ rates: {} }), getPromotions: async () => [] }));
vi.mock("@/lib/businessFacts", async (orig) => ({ ...(await orig<object>()), getBusiness: async () => ({ name: "Interya", street: null, city: "Oujda" }) }));
const { runTool } = await import("@/lib/admin/assistant/tools");
const { loadToday } = await import("@/lib/admin/todayLoad");
const { frT } = await import("@/lib/admin/i18n/core");

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => { if (r.error) throw r.error; return r.data as NonNullable<T>; };
const svc = service();
const day = new Date().toISOString().slice(0, 10);
const people = {} as Record<Role, SupabaseClient>;
let staff: SupabaseClient, artisan: SupabaseClient;
/** one order per status that matters, and one trip per state */
const made: Record<string, string> = {};
const trips: string[] = [];

async function order(status: string | null) {
  const phone = `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
  const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name: "Atelier Vue", phone, lang: "fr", city: "Oujda" } }))[0] as { id: string };
  const n = ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [
    { kind: "item", label: "Miroir arche", qty: 2, unit_c: 255000, design: { v: 1, query: "shape=arch", spec: { shape: "arch", frame: "brass", led: "none", antifog: false, qty: 1 } } },
    { kind: "delivery", label: "Livraison", qty: 1, unit_c: 15000 }] })) as string;
  const q = ok(await staff.from("quotes").select("id, version").eq("number", n).single());
  ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const { version } = ok(await staff.from("quotes").select("version").eq("id", q.id).single());
  const number = ok(await staff.rpc("accept_quote", { p_id: q.id, p_version: version })) as string;
  const { id } = ok(await staff.from("orders").select("id").eq("number", number).single());
  if (status) ok(await svc.from("orders").update({ status, due_on: day }).eq("id", id).select("id"));
  return id as string;
}
async function trip(o: string, change: object = {}) {
  const items = ok(await staff.from("order_items").select("id").eq("order_id", o).eq("kind", "item")).map((i) => i.id);
  ok(await staff.rpc("save_delivery", { p_id: null, p_version: null, p_order: o, p: { mode: "courier", courier: "Amana", planned_on: day, fee_c: 4500, cod_c: 100000, city: "Berkane", items } }));
  const { id } = ok(await svc.from("deliveries").select("id").eq("order_id", o).single());
  if (Object.keys(change).length) ok(await svc.from("deliveries").update(change).eq("id", id).select("id"));
  trips.push(id);
  return id as string;
}

beforeAll(async () => {
  await Promise.all((["owner", "manager", "staff", "artisan", "accountant"] as const).map(async (r) => { people[r] = await signedIn(await makeUser(r, `Vue ${r}`)); }));
  staff = people.staff; artisan = people.artisan;
  for (const st of ["confirmed", "in_production", "ready", "on_hold", "delivered"]) made[st] = await order(st);
  const now = new Date().toISOString();
  await trip(made.ready);
  await trip(made.delivered, { status: "delivered", out_at: now, delivered_at: now });
}, 60000);
afterAll(async () => {
  await svc.from("deliveries").update({ status: "cancelled", cancelled_at: new Date().toISOString(), delivered_at: null }).in("id", trips);
  await svc.from("orders").update({ due_on: null }).in("id", Object.values(made));
});

const BOARD = "id, number, status, due_on, created_at, version, client_name, steps_n, done_n, items_n";
const TRIP = "id, order_id, number, client_name, mode, status, planned_on, slot, city, client_city, driver_id, install, courier, tracking, tracking_url, items_n, delivered_at, created_at";

describe("the artisan's lists", () => {
  test("production: the same orders as staff, and what they are made of", async () => {
    const ids = Object.values(made);
    const theirs = ok(await staff.from("production_board").select(BOARD).in("id", ids).order("id"));
    expect(theirs).toHaveLength(4);
    expect(ok(await artisan.rpc("workshop_orders").select(BOARD).in("id", ids).order("id"))).toEqual(theirs);
    const lines = ok(await artisan.rpc("workshop_lines").in("order_id", ids)) as Record<string, unknown>[];
    expect(lines).toHaveLength(4);
    expect(lines[0]).toMatchObject({ label: "Miroir arche", shape: "arch", query: "shape=arch" });
  });

  test("deliveries: the same trips as staff; the phone only while there is a delivery to make", async () => {
    const theirs = ok(await staff.from("delivery_list").select(TRIP).in("id", trips).order("id"));
    expect(theirs).toHaveLength(2);
    expect(ok(await artisan.rpc("workshop_deliveries").select(TRIP).in("id", trips).order("id"))).toEqual(theirs);
    const phones = new Map((ok(await artisan.rpc("workshop_deliveries").select("status, client_phone").in("id", trips)) as { status: string; client_phone: string | null }[]).map((x) => [x.status, x.client_phone]));
    expect(phones.get("planned")).toMatch(/^\+212/);
    expect(phones.get("delivered")).toBeNull();
  });

  test("exactly these columns: no money, no address, no e-mail, no note", async () => {
    const cols = async (f: string) => Object.keys((ok(await artisan.rpc(f).limit(1)) as object[])[0]).sort();
    expect(await cols("workshop_orders")).toEqual(["client_city", "client_name", "created_at", "done_n", "due_on", "id", "items_n", "number", "status", "steps_n", "version"]);
    expect(await cols("workshop_lines")).toEqual(["config_type", "id", "label", "order_id", "query", "shape", "slug", "spec_kind"]);
    expect(await cols("workshop_deliveries")).toEqual(["city", "client_city", "client_name", "client_phone", "courier", "created_at", "delivered_at", "driver_id", "id",
      "install", "items_n", "mode", "number", "order_id", "planned_on", "slot", "status", "tracking", "tracking_url"]);
    for (const c of ["cod_c", "fee_c"]) expect((await artisan.rpc("workshop_deliveries").select(c)).error, c).not.toBeNull();
  });
});

test("the day the assistant reads to an artisan has the work, no phone and no money", async () => {
  const day1 = await loadToday(artisan as unknown as Ctx["sb"], "artisan", frT);
  expect(day1.failed).toBe(false);
  expect(day1.agenda.some((a) => a.key === trips[0])).toBe(true);
  const { data: me } = await artisan.auth.getUser();
  const ctx: Ctx = { staff: { id: me.user!.id, role: "artisan" }, aal: { current: "aal1", next: "aal1" }, sb: artisan as unknown as Ctx["sb"], refresh: { tag: () => {}, path: () => {} }, after: () => {} };
  const a = await runTool("today", {}, ctx);
  expect(a.error, a.text).toBe(false);
  for (const said of [a.text, JSON.stringify(a.card), JSON.stringify(day1.rows), JSON.stringify(day1.agenda)]) {
    expect(said).toMatch(/C-\d{4}-\d+/);
    expect(said).not.toMatch(/\+212\d|\b0[67]\d{8}|MAD|\/admin\/orders/);
  }
});

describe("asked directly, the database gives an artisan no price, no payment and no client", () => {
  test.each(["orders", "order_items", "order_list", "deliveries", "delivery_list", "payments", "payment_links", "quotes", "quote_lines", "quote_list",
    "invoices", "invoice_lines", "shop_orders", "shop_receipts", "clients", "client_links",
    "requests", "request_events", "appointments", "leads", "reviews", "delivery_items", "order_events", "order_photos", "whatsapp_contacts"])("%s", async (table) => {
    // refused, or no row: never a value
    expect((await artisan.from(table).select("*").limit(1)).data ?? []).toEqual([]);
  });
  test("nor through the order behind a step, a delivery or a line", async () => {
    const steps = (await artisan.from("production_steps").select("id, orders(agreed_c)").eq("order_id", made.confirmed)).data ?? [];
    expect(steps.length).toBeGreaterThan(0);
    for (const x of steps) expect(x.orders).toBeNull();
    expect((await artisan.from("production_steps").select("id, order_items(unit_c)").eq("order_id", made.confirmed)).data?.every((x) => x.order_items === null)).toBe(true);
    for (const [table, col] of [["purchase_lines", "unit_cost_c"], ["materials", "cost_c"], ["stock_moves", "unit_cost_c"]] as const) expect((await artisan.from(table).select(col).limit(1)).error, `${table}.${col}`).not.toBeNull();
  });
});

test("every other role reads what it read before", async () => {
  const review = ok(await svc.from("reviews").insert({ order_id: made.delivered, client_id: ok(await svc.from("orders").select("client_id").eq("id", made.delivered).single()).client_id, stars: 5, text: "Très beau miroir", lang: "fr", author: "Nadia" }).select("id").single()).id;
  for (const r of ["owner", "manager", "staff", "accountant"] as const) expect(ok(await people[r].from("reviews").select("text").eq("id", review)), r).toHaveLength(1);
  expect(ok(await artisan.from("reviews").select("id").eq("id", review))).toEqual([]);
  await svc.from("reviews").delete().eq("id", review);
  for (const r of ["owner", "manager", "staff"] as const) {
    const d = ok(await people[r].from("deliveries").select("fee_c, cod_c").eq("id", trips[0]).single());
    expect(d, r).toEqual({ fee_c: 4500, cod_c: 100000 });
    expect(ok(await people[r].from("delivery_list").select("cod_c, client_phone").in("id", trips)), r).toHaveLength(2);
    expect(ok(await people[r].from("delivery_items").select("item_id").eq("delivery_id", trips[0])), r).toHaveLength(1);
    expect(ok(await people[r].from("orders").select("agreed_c").eq("id", made.ready).single()).agreed_c, r).toBe(525000);
  }
  // the accountant reads orders and never read the deliveries or the workshop's own lists
  const c = people.accountant;
  expect(ok(await c.from("production_board").select("id").in("id", Object.values(made)))).toHaveLength(4);
  expect(ok(await c.from("deliveries").select("id").in("id", trips))).toEqual([]);
  for (const f of ["workshop_orders", "workshop_lines", "workshop_deliveries"]) {
    expect((await c.rpc(f)).error, f).toMatchObject({ code: "42501" });
    expect((await anon().rpc(f)).error, `anon ${f}`).not.toBeNull();
  }
});
