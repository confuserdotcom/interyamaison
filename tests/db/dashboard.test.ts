import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import type { Dashboard } from "@/lib/dashboard/report";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let staff: TestUser, boss: TestUser;
let s: SupabaseClient, m: SupabaseClient;

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
// Reserve 2019–2024. The automation fixtures can put unanswered and answered
// requests together on a day from late 2000 through 2018.
const D = new Date(Date.UTC(2019, 0, 1) + Math.floor(Math.random() * 2192) * 86_400_000).toISOString().slice(0, 10);
const at = (hm: string) => `${D}T${hm}:00+01:00`;
const SPEC = { shape: "arch", width: 60, height: 90, frame: "brass", glass: "clear", led: "back", bevel: true, antifog: false, qty: 1 };
const DESIGN = { v: 1, query: "shape=arch", spec: SPEC };

const set = async (table: string, id: string, values: Record<string, unknown>) => {
  const { error } = await service().from(table).update(values).eq("id", id);
  if (error) throw error;
};
const submit = async (p: Record<string, unknown>) =>
  (ok(await service().rpc("submit_request", { p: { name: "Client Tableau", phone: phone(), lang: "fr", ...p } })) as { id: string; number: string }[])[0];

beforeAll(async () => {
  staff = await makeUser("staff", "Vendeuse Tableau");
  boss = await makeUser("manager", "Gérant Tableau");
  s = await signedIn(staff);
  m = await signedIn(boss);
});

describe("dashboard", () => {
  test("adds up money, the funnel, speed, what sells, sources and staff for a period; manager only", async () => {
    // a configurator request, answered in two hours, quoted, ordered, a deposit paid
    const a = await submit({ source: "configurator", design: DESIGN, city: "Oujda" });
    const ev = ok(await s.from("request_events").insert({ request_id: a.id, kind: "whatsapp" }).select("id").single());
    await set("requests", a.id, { created_at: at("09:00"), first_reply_at: at("11:00") });
    await set("request_events", String(ev.id), { at: at("11:00") });
    const qn = ok(await s.rpc("create_quote", { p_client: null, p_request: a.id, p_lines: [
      { kind: "item", label: "Miroir arche 60 × 90", qty: 2, unit_c: 240000, design: DESIGN },
      { kind: "delivery", label: "Livraison", qty: 1, unit_c: 15000 },
    ] })) as string;
    const q = ok(await s.from("quotes").select("*").eq("number", qn).single());
    ok(await s.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
    const q2 = ok(await s.from("quotes").select("*").eq("id", q.id).single());
    const on = ok(await s.rpc("accept_quote", { p_id: q2.id, p_version: q2.version })) as string;
    const o = ok(await s.from("orders").select("*").eq("number", on).single());
    await set("quotes", q.id, { sent_at: at("12:00") });
    await set("orders", o.id, { created_at: at("13:00"), due_on: D });
    const pay = ok(await s.rpc("record_payment", { p_order: o.id, p_kind: "deposit", p_method: "transfer", p_amount: 100000, p_on: new Date().toISOString().slice(0, 10), p_note: null })) as string;
    await set("payments", pay, { received_on: D });
    // a contact request nobody answered, and a spam one that never counts
    const b = await submit({ source: "contact", message: "Bonjour" });
    await set("requests", b.id, { created_at: at("15:00") });
    const c = await submit({ source: "contact", message: "spam" });
    await set("requests", c.id, { created_at: at("16:00"), status: "spam" });

    expect((await s.rpc("dashboard", { p_from: D, p_to: D })).error).toMatchObject({ message: "manager_only" });
    expect((await anon().rpc("dashboard", { p_from: D, p_to: D })).error).toBeTruthy();
    expect((await m.rpc("dashboard", { p_from: D, p_to: "1999-01-01" })).error).toMatchObject({ message: "bad_period" });

    const d = ok(await m.rpc("dashboard", { p_from: D, p_to: D })) as Dashboard;
    expect(d.money).toMatchObject({ quoted_c: 495000, quotes: 1, confirmed_c: 495000, orders: 1, received_c: 100000, by_method: [{ method: "transfer", c: 100000 }] });
    expect(d.money.to_collect_c).toBeGreaterThanOrEqual(395000);
    expect(d.funnel).toEqual({ requests: 2, configurator: 1, replied: 1, quoted: 1, ordered: 1, delivered: 0 });
    expect(d.speed).toMatchObject({ reply_h: 2, reply_24h: 1, replied: 1, quote_d: 0.1 });
    expect(d.speed.late.map((x: { number: string }) => x.number)).toContain(on);
    expect(d.sources).toEqual([{ source: "configurator", requests: 1, ordered: 1 }, { source: "contact", requests: 1, ordered: 0 }]);
    expect(d.staff).toEqual([expect.objectContaining({ id: staff.id, replies: 1, requests: 1, first: 1, reply_h: 2 })]);
    const item = (dim: string, key: string) => d.sells.items.find((x: { dim: string; key: string }) => x.dim === dim && x.key === key);
    // two mirrors sold, one asked for
    expect(item("shape", "arch")).toEqual({ dim: "shape", key: "arch", sold: 2, asked: 1 });
    expect(item("size", "90-120")).toMatchObject({ sold: 2, asked: 1 });
    expect(item("option", "bevel")).toMatchObject({ sold: 2 });
    expect(item("option", "led")).toMatchObject({ sold: 2 });
    expect(item("option", "antifog")).toBeUndefined();
    expect(d.sells.clients).toEqual([{ kind: "private", orders: 1, c: 495000 }]);
    expect(d.sells.cities).toEqual([{ city: "oujda", orders: 1, c: 495000 }]);
    expect(d.stock).toMatchObject({ sales_c: 495000, orders: 1 });
    expect(d).toMatchObject({ bucket: "day", from: D, to: D });
    expect(d.series).toEqual([{ from: D, requests: 2, orders: 1, received_c: 100000 }]);

    // a cancelled order leaves the money and the funnel
    const o2 = ok(await m.from("orders").select("id, version").eq("id", o.id).single());
    ok(await m.rpc("cancel_order", { p_order: o2.id, p_version: o2.version, p_reason: "Client a changé d'avis", p_outcome: "kept" }));
    const e = ok(await m.rpc("dashboard", { p_from: D, p_to: D })) as Dashboard;
    expect(e.money).toMatchObject({ confirmed_c: 0, orders: 0, received_c: 100000 });
    expect(e.funnel.ordered).toBe(0);
    expect(e.speed.late.map((x: { number: string }) => x.number)).not.toContain(on);
  });

  test("a year groups by month, a quarter by week", async () => {
    const y = ok(await m.rpc("dashboard", { p_from: "2001-01-01", p_to: "2001-12-31" })) as Dashboard;
    expect(y.bucket).toBe("month");
    expect(y.series).toHaveLength(12);
    expect(y.series[0].from).toBe("2001-01-01");
    const w = ok(await m.rpc("dashboard", { p_from: "2001-01-01", p_to: "2001-03-31" })) as Dashboard;
    expect(w.bucket).toBe("week");
    // weeks start on Monday: 1 January 2001 was one
    expect(w.series[0].from).toBe("2001-01-01");
    expect(w.series).toHaveLength(13);
  });

  test("money to collect and late orders as they stood at the end of a period; the median first reply (CON-240)", async () => {
    // days of their own, in the 1980s: the other tests write after 2000
    const E = new Date(Date.UTC(1980, 0, 1) + Math.floor(Math.random() * 3000) * 86_400_000).toISOString().slice(0, 10);
    const day = (n: number) => new Date(Date.parse(`${E}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
    const ts = (n: number, hm: string) => `${day(n)}T${hm}:00+01:00`;
    const dash = async (from: number, to: number) => ok(await m.rpc("dashboard", { p_from: day(from), p_to: day(to) })) as Dashboard;

    // three requests answered after 1 h, 2 h and 30 h: the median is 2, the average 11
    for (const h of [1, 2, 30]) {
      const r = await submit({ source: "contact", message: "Bonjour" });
      await set("requests", r.id, { created_at: ts(0, "08:00"), first_reply_at: new Date(Date.parse(ts(0, "08:00")) + h * 3_600_000).toISOString() });
    }
    // an order taken that day for 4 950 DH, promised for that day
    const a = await submit({ source: "contact", message: "Miroir" });
    const qn = ok(await s.rpc("create_quote", { p_client: null, p_request: a.id, p_lines: [{ kind: "item", label: "Miroir", qty: 1, unit_c: 495000 }] })) as string;
    const q = ok(await s.from("quotes").select("*").eq("number", qn).single());
    ok(await s.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
    const q2 = ok(await s.from("quotes").select("*").eq("id", q.id).single());
    const on = ok(await s.rpc("accept_quote", { p_id: q2.id, p_version: q2.version })) as string;
    const o = ok(await s.from("orders").select("id").eq("number", on).single());
    await set("orders", o.id, { created_at: ts(0, "13:00"), due_on: day(0) });

    const first = await dash(0, 1);
    expect(first.speed).toMatchObject({ reply_med_h: 2, reply_h: 11 });
    expect(first.money.to_collect_end_c).toBe(495000);
    expect(first.speed.late_end).toBe(1);

    // 1 000 DH paid two days later: less to collect from then on, not before
    const pay = ok(await s.rpc("record_payment", { p_order: o.id, p_kind: "deposit", p_method: "transfer", p_amount: 100000, p_on: new Date().toISOString().slice(0, 10), p_note: null })) as string;
    await set("payments", pay, { received_on: day(2) });
    expect((await dash(0, 1)).money.to_collect_end_c).toBe(495000);
    expect((await dash(2, 2)).money.to_collect_end_c).toBe(395000);

    // cancelled on the third day: still owed and late before, gone after
    await set("orders", o.id, { status: "cancelled", cancelled_at: ts(3, "10:00"), cancel_reason: "test" });
    expect((await dash(2, 2)).speed.late_end).toBe(1);
    const after = await dash(4, 4);
    expect([after.money.to_collect_end_c, after.speed.late_end]).toEqual([0, 0]);
  });
});
