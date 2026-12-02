import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let staff: TestUser, boss: TestUser;
let s: SupabaseClient, m: SupabaseClient;

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
// a Monday of its own in the past, so nothing else the tests write falls near it
const MON = new Date(Date.UTC(2001, 0, 1) + Math.floor(Math.random() * 900) * 7 * 86_400_000);
const day = (n: number) => new Date(MON.getTime() + n * 86_400_000).toISOString().slice(0, 10);
const D = day(0);
const at = (n: number, hm: string) => `${day(n)}T${hm}:00+01:00`;
const NOW = at(0, "10:30");

type Due = {
  unanswered: { subject: string; number: string }[];
  quote_followup: { subject: string; number: string; email: string | null; lang: string }[];
  late_orders: { number: string }[];
  late_subject: string;
  balance_due: { subject: string; number: string; owed_c: number }[];
  weekly_summary: null | { subject: string; from: string; to: string; requests: number; quotes: number; orders: number; ordered_c: number; received_c: number; shapes: { key: string; n: number }[] };
};

const set = async (table: string, id: string, values: Record<string, unknown>) => {
  const { error } = await service().from(table).update(values).eq("id", id);
  if (error) throw error;
};
const submit = async (p: Record<string, unknown>) =>
  (ok(await service().rpc("submit_request", { p: { name: "Client Relance", phone: phone(), lang: "fr", ...p } })) as { id: string; number: string }[])[0];
const due = async (now = NOW) => ok(await service().rpc("automation_due", { p_now: now })) as Due;
const SPEC = { shape: "round", width: 70, height: 70, frame: "brass", glass: "clear", led: "none", bevel: false, antifog: false, qty: 1 };

/** a request, its quote sent at `sent`, and (when accepted) its order */
async function quoted(sent: string, p: Record<string, unknown> = {}, accept = false) {
  const r = await submit({ source: "contact", message: "Un miroir", ...p });
  const qn = ok(await s.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Miroir rond", qty: 1, unit_c: 200000 }] })) as string;
  const q = ok(await s.from("quotes").select("*").eq("number", qn).single());
  ok(await s.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  let order: { id: string; number: string } | null = null;
  if (accept) {
    const q2 = ok(await s.from("quotes").select("*").eq("id", q.id).single());
    const on = ok(await s.rpc("accept_quote", { p_id: q2.id, p_version: q2.version })) as string;
    order = ok(await s.from("orders").select("id, number").eq("number", on).single());
  }
  await set("quotes", q.id, { sent_at: sent });
  return { request: r, quote: q as { id: string; number: string }, order };
}

const saved = new Map<string, { enabled: boolean; wait: number }>();
beforeAll(async () => {
  staff = await makeUser("staff", "Vendeuse Relance");
  boss = await makeUser("manager", "Gérant Relance");
  s = await signedIn(staff);
  m = await signedIn(boss);
  for (const a of ok(await service().from("automations").select("id, enabled, wait"))) saved.set(a.id, a);
  // the defaults, whatever another run left
  for (const [id, wait] of Object.entries({ unanswered: 24, quote_followup: 3, late_orders: 8, balance_due: 3, weekly_summary: 8 }))
    ok(await service().from("automations").update({ enabled: true, wait }).eq("id", id).select("id"));
});
afterAll(async () => {
  for (const [id, v] of saved) await service().from("automations").update(v).eq("id", id);
});

describe("automations", () => {
  test("only the team reads the switches, only the manager changes them, within each job's range", async () => {
    expect(ok(await s.from("automations").select("id")).length).toBe(12);
    expect((await anon().from("automations").select("id")).error).toBeTruthy();
    expect(ok(await s.from("automations").update({ wait: 12 }).eq("id", "unanswered").select("id"))).toEqual([]);
    expect((await m.from("automations").update({ wait: 500 }).eq("id", "unanswered")).error).toBeTruthy();
    expect((await m.from("automations").update({ wait: 3 }).eq("id", "auto_reply")).error).toBeTruthy();
    expect((await m.from("automations").update({ version: 99 }).eq("id", "unanswered")).error).toBeTruthy();
    const u = ok(await m.from("automations").update({ wait: 24 }).eq("id", "unanswered").select("wait, version, updated_by").single());
    expect(u).toMatchObject({ wait: 24, updated_by: boss.id });
    // the ledger and the functions are not for the browser
    expect(ok(await s.from("automation_sends").select("id"))).toEqual([]);
    expect((await s.rpc("automation_due", { p_now: NOW })).error).toBeTruthy();
    expect((await m.rpc("automation_due", { p_now: NOW })).error).toBeTruthy();
    expect((await m.rpc("automation_claim", { p_key: "unanswered", p_subjects: ["x"] })).error).toBeTruthy();
    expect((await anon().rpc("automation_due", { p_now: NOW })).error).toBeTruthy();
  });

  test("says what is due, in Oujda's days, demo clients and answered or spam requests left out", async () => {
    const old = await submit({ source: "contact", message: "Bonjour", email: "a@example.com" });
    await set("requests", old.id, { created_at: at(-2, "09:00") });
    const fresh = await submit({ source: "contact", message: "Bonjour" });
    await set("requests", fresh.id, { created_at: at(0, "09:00") });
    const answered = await submit({ source: "contact", message: "Bonjour" });
    await set("requests", answered.id, { created_at: at(-2, "09:00"), first_reply_at: at(-2, "10:00") });
    const spam = await submit({ source: "contact", message: "spam" });
    await set("requests", spam.id, { created_at: at(-2, "09:00"), status: "spam" });
    const ancient = await submit({ source: "contact", message: "Bonjour" });
    await set("requests", ancient.id, { created_at: at(-9, "09:00") });
    const demo = await submit({ source: "contact", message: "Bonjour" });
    const dc = ok(await service().from("requests").select("client_id").eq("id", demo.id).single());
    await set("requests", demo.id, { created_at: at(-2, "09:00") });
    await set("clients", dc.client_id, { demo: true });

    // a quote with no answer for four days, one sent yesterday, one accepted and now late
    const follow = await quoted(at(-4, "11:00"), { email: "relance@example.com", lang: "en" });
    const recent = await quoted(at(-1, "11:00"));
    const late = await quoted(at(-6, "11:00"), {}, true);
    await set("orders", late.order!.id, { due_on: day(-1) });
    // delivered five days ago, 2 000 DH still owed
    const owed = await quoted(at(-10, "11:00"), {}, true);
    await service().from("deliveries").insert({ order_id: owed.order!.id, mode: "van", status: "delivered", out_at: at(-5, "09:00"), delivered_at: at(-5, "10:00") });
    await set("orders", owed.order!.id, { status: "delivered" });

    const d = await due();
    const nums = (xs: { number: string }[]) => xs.map((x) => x.number);
    expect(nums(d.unanswered)).toEqual(expect.arrayContaining([old.number]));
    for (const n of [fresh, answered, spam, ancient, demo]) expect(nums(d.unanswered)).not.toContain(n.number);
    // the quoted requests are no longer new
    expect(d.unanswered).toHaveLength(1);
    expect(d.quote_followup).toEqual([expect.objectContaining({ number: follow.quote.number, email: "relance@example.com", lang: "en" })]);
    expect(nums(d.quote_followup)).not.toContain(recent.quote.number);
    expect(nums(d.late_orders)).toContain(late.order!.number);
    expect(nums(d.late_orders)).not.toContain(owed.order!.number);
    expect(d.late_subject).toBe(D);
    expect(d.balance_due).toEqual(expect.arrayContaining([expect.objectContaining({ number: owed.order!.number, owed_c: 200000 })]));
    expect(nums(d.balance_due)).not.toContain(late.order!.number);
    // Monday from 8:00: last week's summary
    expect(d.weekly_summary).toMatchObject({ subject: expect.stringMatching(/^\d{4}-W\d{2}$/), from: day(-7), to: day(-1) });
    // two real requests last week (the spam, demo and older ones left out), three quotes sent, no order taken in it
    expect(d.weekly_summary).toMatchObject({ requests: 2, quotes: 3, orders: 0, quoted_c: 600000 });

    // too early in the morning: no digest yet; a Tuesday: no summary
    const early = await due(at(0, "06:30"));
    expect(early.late_orders).toEqual([]);
    expect(early.weekly_summary).toBeNull();
    expect((await due(at(1, "10:30"))).weekly_summary).toBeNull();
    // switched off: nothing
    ok(await service().from("automations").update({ enabled: false }).eq("id", "quote_followup").select("id"));
    expect((await due()).quote_followup).toEqual([]);
    ok(await service().from("automations").update({ enabled: true }).eq("id", "quote_followup").select("id"));
    // a longer wait leaves the four-day-old quote for later
    ok(await service().from("automations").update({ wait: 5 }).eq("id", "quote_followup").select("id"));
    expect((await due()).quote_followup).toEqual([]);
    ok(await service().from("automations").update({ wait: 3 }).eq("id", "quote_followup").select("id"));
    expect((await service().rpc("automation_due", { p_now: null })).error).toBeTruthy();
  });

  test("a claim is taken once; a failed send is given back, a sent one stays", async () => {
    const r = await submit({ source: "contact", message: "Bonjour" });
    await set("requests", r.id, { created_at: at(-1, "08:00") });
    expect(ok(await service().rpc("automation_claim", { p_key: "unanswered", p_subjects: [r.id] }))).toEqual([r.id]);
    // a second run at the same moment gets nothing
    expect(ok(await service().rpc("automation_claim", { p_key: "unanswered", p_subjects: [r.id] }))).toEqual([]);
    expect((await due()).unanswered.map((x) => x.subject)).not.toContain(r.id);
    // the mail failed: back in the list for the next hour
    ok(await service().rpc("automation_done", { p_key: "unanswered", p_subjects: [r.id], p_ok: false }));
    expect((await due()).unanswered.map((x) => x.subject)).toContain(r.id);
    expect(ok(await service().rpc("automation_claim", { p_key: "unanswered", p_subjects: [r.id] }))).toEqual([r.id]);
    ok(await service().rpc("automation_done", { p_key: "unanswered", p_subjects: [r.id], p_ok: true, p_detail: { email_id: "x" } }));
    expect((await due()).unanswered.map((x) => x.subject)).not.toContain(r.id);
    // a failure after success never takes it back
    ok(await service().rpc("automation_done", { p_key: "unanswered", p_subjects: [r.id], p_ok: false }));
    const row = ok(await m.from("automation_sends").select("ok, detail").eq("key", "unanswered").eq("subject", r.id).single());
    expect(row).toEqual({ ok: true, detail: { email_id: "x" } });
    // the late digest is once a day
    const dd = await due();
    ok(await service().rpc("automation_claim", { p_key: "late_orders", p_subjects: [dd.late_subject] }));
    expect((await due()).late_orders).toEqual([]);
  });
});
