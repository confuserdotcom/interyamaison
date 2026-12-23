// What to do today (CON-340) on the real schema: each rule finds its seeded case and leaves the one
// beside it, and nobody gets money they may not see. "Now" is a Wednesday of 1997, so this run's rows
// come first in every list whatever else the shared local database holds.
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { Ctx } from "@/lib/admin/commands/types";
import { frT } from "@/lib/admin/i18n/core";
import type { Role } from "@/lib/admin/permissions/matrix";
import { type TestUser, makeUser, service, signedIn } from "./clients";

vi.mock("@/lib/businessFacts", async (orig) => ({ ...(await orig<object>()), getBusiness: async () => ({ name: "Interya", street: null, city: "Oujda" }) }));
vi.mock("@/lib/integrations/email", async (orig) => ({ ...(await orig<object>()), emailSender: () => null }));
const { loadToday } = await import("@/lib/admin/todayLoad");

const NOW = new Date("1997-06-11T09:00:00Z"), TODAY = "1997-06-11";
const at = (day: string) => `${day}T08:00:00Z`;
const run = Date.now().toString(36);
const svc = service();
const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => { if (r.error) throw r.error; return r.data as NonNullable<T>; };
const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;

let s: SupabaseClient, m: SupabaseClient;
const people = {} as Record<Role, SupabaseClient>;
const made = { requests: [] as string[], orders: [] as string[], deliveries: [] as string[], materials: [] as string[], unpaid: [] as string[] };
const as = (role: Role) => loadToday(people[role] as unknown as Ctx["sb"], role, frT, NOW);
type Day = Awaited<ReturnType<typeof as>>;
const row = (d: Day, key: string) => d.rows.find((r) => r.key === key);
const bucket = (d: Day, key: string) => d.groups.find((g) => g.rows.some((r) => r.key === key))?.bucket;

async function request(created: string) {
  const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name: `Auj ${run}`, phone: phone(), lang: "fr" } }))[0] as { id: string; number: string };
  ok(await svc.from("requests").update({ created_at: at(created) }).eq("id", r.id).select("id"));
  made.requests.push(r.id);
  return r;
}
async function quote(sent: string | null) {
  const r = await request("1997-06-01");
  // answered, so only its quote can bring it back
  ok(await svc.from("requests").update({ first_reply_at: at("1997-06-01") }).eq("id", r.id).select("id"));
  const n = ok(await s.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Miroir", qty: 1, unit_c: 255000 }] })) as string;
  const q = ok(await s.from("quotes").select("id, version").eq("number", n).single());
  ok(await s.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  // sending writes an answer now, long after 1997: taken out, or no quote would be waiting for one
  ok(await svc.from("request_events").delete().eq("request_id", r.id).in("kind", ["whatsapp", "call", "email"]).select("id"));
  if (sent) ok(await svc.from("quotes").update({ sent_at: at(sent) }).eq("id", q.id).select("id"));
  return { n, id: q.id as string };
}
async function order(due: string | null, status?: string) {
  const q = await quote(null);
  const { version } = ok(await s.from("quotes").select("version").eq("id", q.id).single());
  const n = ok(await s.rpc("accept_quote", { p_id: q.id, p_version: version })) as string;
  const { id } = ok(await s.from("orders").select("id").eq("number", n).single());
  made.orders.push(id);
  if (due || status) ok(await svc.from("orders").update({ ...(due ? { due_on: due } : {}), ...(status ? { status } : {}) }).eq("id", id).select("id"));
  return { n, id: id as string };
}
async function trip(o: { id: string }, day: string) {
  const items = ok(await s.from("order_items").select("id").eq("order_id", o.id)).map((i) => i.id);
  // the form refuses a day long past, so the day is set after
  ok(await s.rpc("save_delivery", { p_id: null, p_version: null, p_order: o.id, p: { mode: "van", planned_on: new Date().toISOString().slice(0, 10), slot: "morning", address: "Rue X", items } }));
  const { id: d } = ok(await svc.from("deliveries").select("id").eq("order_id", o.id).single());
  made.deliveries.push(d);
  ok(await svc.from("deliveries").update({ planned_on: day }).eq("id", d).select("id"));
  return d as string;
}
/** issued invoices are frozen, so each is written with its date */
async function invoice(o: { id: string }, tag: string, issued: string, more: object = {}) {
  const number = `F-T-${run}-${tag}`;
  return { number, id: ok(await svc.from("invoices").insert({ number, kind: "invoice", order_id: o.id, issued_on: issued, lang: "fr", seller: {}, buyer: { name: "Auj" }, ht_c: 212500, vat_c: 42500, ttc_c: 255000, ...more }).select("id").single()).id as string };
}
const pay = async (o: { id: string }, amount: number, method = "cash") =>
  ok(await s.rpc("record_payment", { p_order: o.id, p_kind: "deposit", p_method: method, p_amount: amount, p_on: new Date().toISOString().slice(0, 10), p_note: null }));
const material = async (p: object) => {
  const id = ok(await m.rpc("save_material", { p_id: null, p_version: 0, p: { kind: "led", unit: "m", variant: `${run}-${made.materials.length}`, ...p } })) as string;
  made.materials.push(id);
  return id;
};

beforeAll(async () => {
  const users = await Promise.all((["owner", "manager", "staff", "artisan", "accountant"] as const).map(async (r) => [r, await makeUser(r, `Auj ${r}`)] as [Role, TestUser]));
  await Promise.all(users.map(async ([r, u]) => { people[r] = await signedIn(u); }));
  s = people.staff; m = people.manager;
}, 60000);

afterAll(async () => {
  // nothing of this run may stay on anyone's page
  for (const id of made.unpaid) {
    const { left_c } = ok(await s.from("order_list").select("left_c").eq("id", id).single());
    if (left_c > 0) await pay({ id }, left_c);
  }
  const all = <K extends keyof typeof made>(k: K) => (made[k].length ? made[k] : ["00000000-0000-0000-0000-000000000000"]);
  ok(await svc.from("deliveries").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).in("id", all("deliveries")).neq("status", "delivered").select("id"));
  ok(await svc.from("orders").update({ due_on: null }).in("id", all("orders")).select("id"));
  ok(await svc.from("requests").update({ status: "spam" }).in("id", all("requests")).eq("status", "new").select("id"));
  ok(await svc.from("materials").update({ min_qty: 0 }).in("id", all("materials")).select("id"));
}, 60000);

describe("each rule finds its case and not the one beside it", () => {
  test("a request waits until someone answers", async () => {
    const waits = await request("1997-06-09"), fresh = await request(TODAY), answered = await request("1997-06-09");
    ok(await svc.from("requests").update({ first_reply_at: at("1997-06-10") }).eq("id", answered.id).select("id"));
    const d = await as("staff");
    expect(bucket(d, `r-${waits.number}`)).toBe("late");
    expect(bucket(d, `r-${fresh.number}`)).toBe("today");
    expect(row(d, `r-${answered.number}`)).toBeUndefined();
  });

  test("a quote is followed up after the delay, not before", async () => {
    const old = await quote("1997-06-01"), recent = await quote("1997-06-10");
    const d = await as("staff");
    expect(row(d, `q-${old.n}`)).toMatchObject({ kind: "quote", href: `/admin/quotes/${old.n}` });
    expect(row(d, `q-${recent.n}`)).toBeUndefined();
  });

  test("an order: late, due today, due by Sunday; not next week, not without a date, not delivered", async () => {
    const [late, today, sunday, monday, none, gone] = await Promise.all([order("1997-06-10"), order(TODAY), order("1997-06-15"), order("1997-06-16"), order(null), order("1997-06-10", "delivered")]);
    const d = await as("staff");
    expect(bucket(d, `o-${late.n}`)).toBe("late");
    expect(bucket(d, `o-${today.n}`)).toBe("today");
    expect(bucket(d, `o-${sunday.n}`)).toBe("soon");
    for (const o of [monday, none, gone]) expect(row(d, `o-${o.n}`)).toBeUndefined();
    expect(row(d, `o-${late.n}`)).toMatchObject({ what: `Lancer la commande ${late.n}`, when: "promise le 10/06/1997", href: `/admin/orders/${late.n}` });
  });

  test("a delivery tomorrow, once: the ready order behind it is not a second row", async () => {
    const o = await order("1997-06-12", "ready"), later = await order(null, "ready"), making = await order("1997-06-12", "in_production");
    const id = await trip(o, "1997-06-12"), next = await trip(later, "1997-06-13");
    const d = await as("staff");
    expect(bucket(d, `d-${id}`)).toBe("soon");
    expect(row(d, `o-${o.n}`)).toBeUndefined();
    expect(row(d, `d-${next}`)).toBeUndefined();
    expect(row(d, `o-${making.n}`)?.what).toBe(`Finir la commande ${making.n}`);
  });

  test("a material under its minimum, not one above", async () => {
    const low = await material({ name: `000 Ruban ${run}`, min_qty: 10, on_hand: "2" }), enough = await material({ name: `000 Profil ${run}`, min_qty: 1, on_hand: "9" });
    const d = await as("staff");
    expect(row(d, `m-${low}`)).toMatchObject({ kind: "stock" });
    expect(row(d, `m-${enough}`)).toBeUndefined();
  });

  test("an unpaid invoice, for what is left; not a paid one, a cancelled one or money a courier holds", async () => {
    const orders = await Promise.all(Array.from({ length: 6 }, () => order(null)));
    const [part, fresh, paid, credited, courier, delivered] = orders;
    made.unpaid.push(part.id, fresh.id, credited.id, delivered.id);
    const fPart = await invoice(part, "part", "1997-06-02"), fFresh = await invoice(fresh, "fresh", "1997-06-10");
    const fPaid = await invoice(paid, "paid", "1997-06-02"), fCourier = await invoice(courier, "cour", "1997-06-02");
    const fCredited = await invoice(credited, "cred", "1997-06-02"), fLate = await invoice(delivered, "late", "1997-06-02");
    await pay(part, 100000); await pay(paid, 255000); await pay(courier, 255000, "cod");
    await invoice(credited, "avoir", "1997-06-03", { kind: "credit", credits: fCredited.id, reason: "test" });
    const t = await trip(delivered, "1997-06-05");
    ok(await svc.from("deliveries").update({ status: "delivered", out_at: at("1997-06-05"), delivered_at: at("1997-06-05") }).eq("id", t).select("id"));
    ok(await svc.from("orders").update({ status: "delivered" }).eq("id", delivered.id).select("id"));

    for (const role of ["owner", "manager", "accountant"] as const) {
      const d = await as(role);
      expect(row(d, `f-${fPart.number}`)?.what.replace(/\s/g, " "), role).toBe(`Encaisser 1 550 DH, facture ${fPart.number}`);
      expect(bucket(d, `f-${fPart.number}`)).toBe("today");
      expect(bucket(d, `f-${fFresh.number}`)).toBe("soon");
      // the accountant does not read deliveries, so the invoice is there without the day it arrived
      expect(bucket(d, `f-${fLate.number}`), role).toBe(role === "accountant" ? "today" : "late");
      for (const f of [fPaid, fCourier, fCredited]) expect(row(d, `f-${f.number}`)).toBeUndefined();
    }
    for (const role of ["staff", "artisan"] as const) expect((await as(role)).rows.filter((r) => r.kind === "invoice"), role).toEqual([]);
  });
});

test("an artisan sees the work promised and the trips, no money and no phone, and every list reads for each role", async () => {
  const late = await order("1997-06-10"), next = await order("1997-06-16"), leaving = await order(null, "ready"), t = await trip(leaving, "1997-06-12");
  for (const role of Object.keys(people) as Role[]) expect((await as(role)).failed, role).toBe(false);
  const d = await as("artisan");
  expect(d.rows.filter((r) => !["order", "delivery", "stock"].includes(r.kind))).toEqual([]);
  expect(row(d, `o-${late.n}`)).toMatchObject({ late: true, href: `/admin/production?q=${late.n}`, phone: null });
  expect(row(d, `o-${next.n}`)).toBeUndefined();
  expect(row(d, `d-${t}`)).toMatchObject({ href: `/admin/deliveries?q=${leaving.n}` });
  expect(d.rows.filter((r) => r.phone || r.href.startsWith("/admin/orders"))).toEqual([]);
  expect(JSON.stringify(d)).not.toMatch(/MAD|\bDH\b|\+212/);
  // the database's word, not only this page's: the ledger, the orders and the invoices are closed to them
  for (const table of ["invoices", "orders", "payments", "quotes", "shop_orders"]) expect(ok(await people.artisan.from(table).select("id").limit(1)), table).toEqual([]);
});
