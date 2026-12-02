import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let staff: TestUser;
let s: SupabaseClient;

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
// a Monday of its own in 2001 (Oujda on UTC+0 all year then), so nothing else the tests write falls near it
const MON = new Date(Date.UTC(2001, 0, 1) + Math.floor(Math.random() * 45) * 7 * 86_400_000);
const day = (n: number) => new Date(MON.getTime() + n * 86_400_000).toISOString().slice(0, 10);
const at = (n: number, hm: string) => `${day(n)}T${hm}:00Z`;

type Item = { subject: string; number: string | null; nth?: number; email: string | null; phone: string | null; token: string | null };
type Lists = { balance_reminder: Item[]; delivery_reminder: Item[]; visit_reminder: Item[] };
const due = async (now: string) => ok(await service().rpc("client_reminders", { p_now: now })) as Lists;
const set = async (table: string, id: string, values: Record<string, unknown>) => {
  const { error } = await service().from(table).update(values).eq("id", id);
  if (error) throw error;
};
const SPEC_LINE = [{ kind: "item", label: "Miroir rond", qty: 1, unit_c: 200000 }];

/** a request from a client, its quote accepted: the order */
async function order(p: Record<string, unknown> = {}) {
  const r = (ok(await service().rpc("submit_request", { p: { source: "contact", name: "Client Rappel", phone: phone(), lang: "fr", message: "Un miroir", ...p } })) as { id: string }[])[0];
  const qn = ok(await s.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: SPEC_LINE })) as string;
  const q = ok(await s.from("quotes").select("*").eq("number", qn).single());
  ok(await s.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const q2 = ok(await s.from("quotes").select("*").eq("id", q.id).single());
  const on = ok(await s.rpc("accept_quote", { p_id: q2.id, p_version: q2.version })) as string;
  const o = ok(await s.from("orders").select("id, number, client_id").eq("number", on).single()) as { id: string; number: string; client_id: string };
  return { request: r.id, order: o };
}
async function delivered(o: { id: string }, when: string) {
  ok(await service().from("deliveries").insert({ order_id: o.id, mode: "van", status: "delivered", out_at: when, delivered_at: when }).select("id"));
  await set("orders", o.id, { status: "delivered" });
}
const subjects = (xs: Item[]) => xs.map((x) => x.subject);

const saved = new Map<string, { enabled: boolean; wait: number }>();
beforeAll(async () => {
  staff = await makeUser("staff", "Vendeuse Rappels");
  s = await signedIn(staff);
  for (const a of ok(await service().from("automations").select("id, enabled, wait"))) saved.set(a.id, a);
  for (const [id, wait] of [["balance_reminder", 3], ["delivery_reminder", 18], ["visit_reminder", 18]] as const) {
    ok(await service().from("automations").update({ enabled: true, wait }).eq("id", id).select("id"));
  }
});
afterAll(async () => {
  for (const [id, a] of saved) await service().from("automations").update({ enabled: a.enabled, wait: a.wait }).eq("id", id);
});

describe("client reminders", () => {
  test("the three switches exist, within their ranges", async () => {
    const rows = ok(await service().from("automations").select("id, enabled, wait").in("id", ["balance_reminder", "delivery_reminder", "visit_reminder"]));
    expect(rows).toHaveLength(3);
    expect((await service().from("automations").update({ wait: 61 }).eq("id", "balance_reminder")).error).toBeTruthy();
    expect((await service().from("automations").update({ wait: 7 }).eq("id", "delivery_reminder")).error).toBeTruthy();
    expect((await service().from("automations").update({ wait: 21 }).eq("id", "visit_reminder")).error).toBeTruthy();
  });

  test("only the job and the team's home page can read them; the page never sees e-mails", async () => {
    expect((await anon().rpc("client_reminders", { p_now: at(0, "19:00") })).error).toBeTruthy();
    expect((await s.rpc("client_reminders", { p_now: at(0, "19:00") })).error).toBeTruthy();
    expect((await anon().rpc("reminders_todo")).error).toBeTruthy();
    expect((await anon().rpc("reminder_sent_by_hand", { p_key: "balance_reminder", p_subject: "x:1" })).error).toBeTruthy();
    expect((await s.rpc("reminder_sent_by_hand", { p_key: "late_orders", p_subject: "x" })).error).toMatchObject({ message: "bad_key" });
    for (const r of ok(await s.rpc("reminders_todo")) as Record<string, unknown>[]) {
      expect(r).not.toHaveProperty("email");
      expect(r.phone).toBeTruthy();
    }
  });

  test("the balance: from N days after delivery, a second 7 days after the first, then never; paid or demo, never", async () => {
    const a = await order({ email: "rappel@example.com" });
    await delivered(a.order, at(0, "10:00"));
    const paid = await order();
    await delivered(paid.order, at(0, "10:00"));
    ok(await s.rpc("record_payment", { p_order: paid.order.id, p_kind: "balance", p_method: "cash", p_amount: 200000, p_on: day(0), p_note: null }));
    const demo = await order();
    await delivered(demo.order, at(0, "10:00"));
    await set("clients", demo.order.client_id, { demo: true });

    const first = `${a.order.id}:1`, second = `${a.order.id}:2`;
    expect(subjects((await due(at(2, "19:00"))).balance_reminder)).not.toContain(first);
    const d3 = (await due(at(3, "11:00"))).balance_reminder;
    expect(d3).toContainEqual(expect.objectContaining({ subject: first, nth: 1, number: a.order.number, email: "rappel@example.com", owed_c: 200000 }));
    for (const o of [paid, demo]) expect(subjects(d3)).not.toContain(`${o.order.id}:1`);

    // the first goes out on day 3: no second before day 10
    ok(await service().from("automation_sends").insert({ key: "balance_reminder", subject: first, ok: true, at: at(3, "11:00") }));
    const d9 = subjects((await due(at(9, "19:00"))).balance_reminder);
    expect(d9).not.toContain(first);
    expect(d9).not.toContain(second);
    expect((await due(at(10, "12:00"))).balance_reminder).toContainEqual(expect.objectContaining({ subject: second, nth: 2 }));
    ok(await service().from("automation_sends").insert({ key: "balance_reminder", subject: second, ok: true, at: at(10, "12:00") }));
    expect(subjects((await due(at(40, "12:00"))).balance_reminder).filter((x) => x.startsWith(a.order.id))).toEqual([]);

    // a first never sent is not chased past 30 days
    const late = await order();
    await delivered(late.order, at(0, "10:00"));
    expect(subjects((await due(at(31, "12:00"))).balance_reminder)).not.toContain(`${late.order.id}:1`);

    // switched off: nothing
    ok(await service().from("automations").update({ enabled: false }).eq("id", "balance_reminder").select("id"));
    expect(subjects((await due(at(4, "12:00"))).balance_reminder)).not.toContain(`${late.order.id}:1`);
    ok(await service().from("automations").update({ enabled: true }).eq("id", "balance_reminder").select("id"));
  });

  test("the delivery: the evening before, from the chosen hour; a moved delivery is reminded again", async () => {
    const a = await order();
    const d = ok(await service().from("deliveries").insert({ order_id: a.order.id, mode: "van", status: "planned", planned_on: day(1), slot: "morning", install: true }).select("id").single()) as { id: string };
    const courier = await order();
    ok(await service().from("deliveries").insert({ order_id: courier.order.id, mode: "courier", courier: "Amana", status: "planned", planned_on: day(1) }).select("id"));

    expect(subjects((await due(at(0, "17:59"))).delivery_reminder)).not.toContain(`${d.id}:${day(1)}`);
    const evening = (await due(at(0, "18:00"))).delivery_reminder;
    expect(evening).toContainEqual(expect.objectContaining({ subject: `${d.id}:${day(1)}`, number: a.order.number, on: day(1), slot: "morning", install: true, owed_c: 200000 }));
    expect(evening.map((x) => x.number)).not.toContain(courier.order.number);
    // two days before: not yet
    expect(subjects((await due(at(-1, "19:00"))).delivery_reminder)).not.toContain(`${d.id}:${day(1)}`);

    ok(await service().from("automation_sends").insert({ key: "delivery_reminder", subject: `${d.id}:${day(1)}`, ok: true }));
    await set("deliveries", d.id, { planned_on: day(2) });
    expect(subjects((await due(at(1, "19:00"))).delivery_reminder)).toContain(`${d.id}:${day(2)}`);
  });

  test("the visit: the evening before, the client's page when the visit has a request", async () => {
    const a = await order();
    const v = ok(await service().from("appointments").insert({ kind: "measure", client_id: a.order.client_id, request_id: a.request, starts_at: at(1, "10:30"), address: "12 rue Atlas", city: "Oujda" }).select("id").single()) as { id: string };
    const gone = ok(await service().from("appointments").insert({ kind: "showroom", client_id: a.order.client_id, starts_at: at(1, "15:00"), status: "cancelled", cancelled_at: at(0, "09:00") }).select("id").single()) as { id: string };

    expect(subjects((await due(at(0, "17:00"))).visit_reminder)).not.toContain(`${v.id}:${day(1)}T10:30`);
    const list = (await due(at(0, "18:30"))).visit_reminder;
    expect(list).toContainEqual(expect.objectContaining({ subject: `${v.id}:${day(1)}T10:30`, kind: "measure", address: "12 rue Atlas" }));
    expect(subjects(list).some((x) => x.startsWith(gone.id))).toBe(false);
  });

  test("sent by hand from the home page: once, and only what is due", async () => {
    // delivered four days ago for real, no e-mail: the card shows it
    const a = await order();
    await delivered(a.order, new Date(Date.now() - 4 * 86_400_000).toISOString());
    const subject = `${a.order.id}:1`;
    const todo = ok(await s.rpc("reminders_todo")) as (Item & { key: string; has_email: boolean })[];
    expect(todo).toContainEqual(expect.objectContaining({ key: "balance_reminder", subject, has_email: false, number: a.order.number }));

    expect(ok(await s.rpc("reminder_sent_by_hand", { p_key: "balance_reminder", p_subject: `${a.order.id}:2` }))).toBe(false);
    expect(ok(await s.rpc("reminder_sent_by_hand", { p_key: "balance_reminder", p_subject: subject }))).toBe(true);
    const row = ok(await service().from("automation_sends").select("ok, detail").eq("key", "balance_reminder").eq("subject", subject).single());
    expect(row).toMatchObject({ ok: true, detail: { by_hand: true, by: staff.id } });
    expect(subjects(ok(await s.rpc("reminders_todo")) as Item[])).not.toContain(subject);
    expect(ok(await s.rpc("reminder_sent_by_hand", { p_key: "balance_reminder", p_subject: subject }))).toBe(false);
  });
});
