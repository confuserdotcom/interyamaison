// What the assistant costs (CON-341): the figures add up and follow the caller's rights, only the
// owner sets the caps, and only the owner's devices hear about it.
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Figures } from "../../lib/assistant/figures";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let owner: TestUser, manager: TestUser, staff: TestUser;
let ow: SupabaseClient, ma: SupabaseClient, st: SupabaseClient;
const s = service();
const BIG = 1_000_000_000_000;
const CAPS = "person_day_cents, company_day_cents, month_cents, mad_per_usd_c";
let before: Record<string, number>;

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const talk = async (u: TestUser) =>
  ok(await s.from("assistant_conversations").insert({ owner_id: u.id, title: "Test", model: "claude-opus-5-6", prompt_version: "1" }).select("id").single()).id as string;
const hold = async (u: TestUser, c: string, cost: number) =>
  ok(await s.rpc("assistant_hold", { p_person: u.id, p_conversation: c, p_model: "claude-opus-5-6", p_max_cost: cost, p_person_cap: BIG, p_company_cap: BIG })).id as string;
/** one finished call: 100 tokens sent, `read` of them from the cache */
async function call(u: TestUser, c: string, cost: number, read = 80) {
  const id = await hold(u, c, cost);
  ok(await s.rpc("assistant_settle", { p_id: id, p_cost: cost, p_input: 100 - read, p_cache_read: read, p_cache_write: 0, p_output: 5, p_tools: [], p_latency_ms: 1, p_stop_reason: "end_turn" }));
}
// with no time given, the database's own clock: ours stops at the millisecond, so a call recorded in the
// same millisecond would be in its future and left out
const figures = async (c: SupabaseClient, now?: Date) => ok(await c.rpc("assistant_figures", now ? { p_now: now.toISOString() } : {})) as Figures;
const DAY = 86_400_000;

beforeAll(async () => {
  [owner, manager, staff] = await Promise.all([makeUser("owner", "Propriétaire Coûts"), makeUser("manager", "Gérant Coûts"), makeUser("staff", "Vendeuse Coûts")]);
  [ow, ma, st] = await Promise.all([signedIn(owner), signedIn(manager), signedIn(staff)]);
  before = ok(await s.from("assistant_settings").select(CAPS).eq("id", 1).single()) as never;
});
afterAll(async () => { ok(await ow.from("assistant_settings").update(before).eq("id", 1).select("id")); });

describe("the figures", () => {
  // a new member sees their own rows only, so the sums are exact whatever else the database holds
  test("add up per day, per task and per person; an open call counts at its most, outside the cache rate", async () => {
    const [a, b] = [await talk(staff), await talk(staff)];
    await call(staff, a, 100);
    await call(staff, a, 200, 40);
    await call(staff, b, 700, 90);
    await hold(staff, b, 1000);
    const f = await figures(st);
    expect(f.today).toEqual({ cost: 2000, calls: 4 });
    expect(f.month).toEqual({ cost: 2000, calls: 4 });
    expect(f.days).toHaveLength(30);
    expect(f.days.at(-1)).toEqual({ day: f.day, cost: 2000 });
    expect(f.days.slice(0, -1).every((d) => d.cost === 0)).toBe(true);
    expect(f.people).toEqual([{ id: staff.id, name: "Vendeuse Coûts", today: 2000, month: 2000 }]);
    // tasks of 300 and 1700
    expect(f.tasks).toEqual({ count: 2, median: 1000, p90: 1560 });
    expect(f.recent.map((r) => [r.id, r.cost, r.who])).toEqual([[b, 1700, "Vendeuse Coûts"], [a, 300, "Vendeuse Coûts"]]);
    expect(f.cache).toEqual({ calls: 3, prompt: 300, read: 210 });
    expect(f.yesterday.calls).toBe(0);
  });

  test("the next day they are yesterday's, and after 30 days they are gone", async () => {
    const f = await figures(st, new Date(Date.now() + DAY));
    expect(f.today).toEqual({ cost: 0, calls: 0 });
    expect(f.yesterday).toMatchObject({ calls: 3, prompt: 300, read: 210 });
    expect(f.days.at(-2)?.cost).toBe(2000);
    expect(f.recent).toHaveLength(2);
    const later = await figures(st, new Date(Date.now() + 40 * DAY));
    expect(later.month.calls + later.tasks.count + later.recent.length + later.people.length).toBe(0);
    expect(later.tasks).toMatchObject({ median: null, p90: null });
  });

  test("the owner, the manager and the hourly check see everyone; a visitor and a half signed-in owner nothing", async () => {
    for (const c of [ow, ma, s]) expect((await figures(c)).people.find((p) => p.id === staff.id)).toMatchObject({ name: "Vendeuse Coûts", month: 2000 });
    expect((await anon().rpc("assistant_figures")).error?.code).toBe("42501");
    expect((await figures(await signedIn(owner, { secondStep: false }))).people.some((p) => p.id === staff.id)).toBe(false);
  });
});

describe("the caps", () => {
  test("the owner sets them, the manager reads them, the staff and visitors neither", async () => {
    const row = ok(await ow.from("assistant_settings").update({ person_day_cents: 150 }).eq("id", 1).select("person_day_cents, version, updated_by").single());
    expect(row).toMatchObject({ person_day_cents: 150, updated_by: owner.id });
    expect(ok(await ma.from("assistant_settings").select("person_day_cents"))).toEqual([{ person_day_cents: 150 }]);
    expect(ok(await ma.from("assistant_settings").update({ person_day_cents: 1 }).eq("id", 1).select("id"))).toEqual([]);
    expect(ok(await st.from("assistant_settings").select("id"))).toEqual([]);
    expect(ok(await st.from("assistant_settings").update({ person_day_cents: 1 }).eq("id", 1).select("id"))).toEqual([]);
    expect((await anon().from("assistant_settings").select("id")).error?.code).toBe("42501");
    const half = await signedIn(owner, { secondStep: false });
    expect(ok(await half.from("assistant_settings").update({ person_day_cents: 1 }).eq("id", 1).select("id"))).toEqual([]);
  });

  test("nobody adds, deletes or stamps the row, and amounts stay in range", async () => {
    expect((await ow.from("assistant_settings").insert({ id: 1 })).error?.code).toBe("42501");
    expect((await ow.from("assistant_settings").delete().eq("id", 1)).error?.code).toBe("42501");
    expect((await ow.from("assistant_settings").update({ version: 99 }).eq("id", 1)).error?.code).toBe("42501");
    for (const bad of [{ person_day_cents: -1 }, { month_cents: 0 }, { mad_per_usd_c: 0 }, { person_day_cents: 600, company_day_cents: 500 }])
      expect((await ow.from("assistant_settings").update(bad).eq("id", 1)).error?.code, JSON.stringify(bad)).toBe("23514");
  });
});

describe("the alert", () => {
  test("goes to the owner's devices only, even when a manager's own row asks for it", async () => {
    for (const [u, c] of [[owner, ow], [manager, ma]] as const) {
      ok(await c.rpc("push_subscribe", { p_endpoint: `https://push.example/${u.id}`, p_p256dh: "B".repeat(87), p_auth: "a".repeat(22), p_label: "Test" }));
      ok(await c.from("notify_prefs").upsert({ user_id: u.id, assistant_cost: true }).select("user_id"));
    }
    const told = async () => ok(await s.rpc("push_recipients", { p_alert: "assistant_cost" })).map((r: { user_id: string }) => r.user_id);
    expect(await told()).toContain(owner.id);
    expect(await told()).not.toContain(manager.id);
    ok(await ow.from("notify_prefs").update({ assistant_cost: false }).eq("user_id", owner.id).select("user_id"));
    expect(await told()).not.toContain(owner.id);
    for (const c of [ow, ma]) ok(await c.from("push_subscriptions").delete().eq("label", "Test").select("id"));
  });

  test("the hourly check reads the switch and the caps, and each alert is taken once", async () => {
    expect(ok(await s.from("automations").select("enabled").eq("id", "assistant_cost").single())).toEqual({ enabled: expect.any(Boolean) });
    expect(ok(await s.from("assistant_settings").select(CAPS).eq("id", 1).single())).toHaveProperty("month_cents");
    const subject = `task:${crypto.randomUUID()}`;
    const claim = async () => ok(await s.rpc("automation_claim", { p_key: "assistant_cost", p_subjects: [subject] }));
    const done = (sent: boolean) => s.rpc("automation_done", { p_key: "assistant_cost", p_subjects: [subject], p_ok: sent, p_detail: null });
    expect(await claim()).toEqual([subject]);
    expect((await done(false)).error).toBeNull(); // no device took it: the next hour tries again
    expect(await claim()).toEqual([subject]);
    expect((await done(true)).error).toBeNull();
    expect(await claim()).toEqual([]);
  });

  test("is on for an owner and off for anyone else until they choose", async () => {
    const fresh = await signedIn(await makeUser("owner", "Nouveau Propriétaire"));
    expect(ok(await fresh.rpc("my_notify_prefs"))).toMatchObject({ assistant_cost: true, late_orders: true });
    expect(ok(await st.rpc("my_notify_prefs"))).toMatchObject({ assistant_cost: false, new_request: true });
  });
});
