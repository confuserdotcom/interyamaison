import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => { if (r.error) throw r.error; return r.data as NonNullable<T>; };
const ep = () => `https://push.example/${Math.random().toString(36).slice(2)}`;
const P256 = "B".padEnd(87, "A"), AUTH = "a".padEnd(22, "b");
let staff: TestUser, boss: TestUser;
let saved: { enabled: boolean; wait: number } | null = null;

beforeAll(async () => {
  staff = await makeUser("staff", "Vendeuse Push");
  boss = await makeUser("manager", "Gérant Push");
  saved = ok(await service().from("automations").select("enabled, wait").eq("id", "morning_brief").single());
});
afterAll(async () => { if (saved) await service().from("automations").update(saved).eq("id", "morning_brief"); });

describe("push", () => {
  test("each person subscribes, sees and removes only their own devices", async () => {
    const s = await signedIn(staff), m = await signedIn(boss);
    const e = ep();
    const id = ok(await s.rpc("push_subscribe", { p_endpoint: e, p_p256dh: P256, p_auth: AUTH, p_label: "iPhone" })) as string;
    expect(ok(await s.from("push_subscriptions").select("id")).map((x) => x.id)).toContain(id);
    expect(ok(await m.from("push_subscriptions").select("id")).map((x) => x.id)).not.toContain(id);
    expect((await anon().rpc("push_subscribe", { p_endpoint: ep(), p_p256dh: P256, p_auth: AUTH, p_label: "x" })).error).toBeTruthy();
    expect((await s.rpc("push_subscribe", { p_endpoint: "ftp://x", p_p256dh: P256, p_auth: AUTH, p_label: "x" })).error).toBeTruthy();
    // the same browser signed in by someone else moves to them
    const id2 = ok(await m.rpc("push_subscribe", { p_endpoint: e, p_p256dh: P256, p_auth: AUTH, p_label: "iPhone" })) as string;
    expect(ok(await s.from("push_subscriptions").select("id")).map((x) => x.id)).not.toContain(id);
    ok(await m.from("push_subscriptions").delete().eq("id", id2));
    expect(ok(await service().from("push_subscriptions").select("id").eq("id", id2))).toEqual([]);
    expect((await s.from("push_subscriptions").insert({ endpoint: ep(), p256dh: P256, auth: AUTH })).error).toBeTruthy();
  });

  test("choices default by role; each person changes their own", async () => {
    const s = await signedIn(staff), m = await signedIn(boss);
    expect(ok(await s.rpc("my_notify_prefs"))).toMatchObject({ new_request: true, whatsapp_in: true, review_new: true, morning_brief: true, unanswered: false, weekly_summary: false });
    expect(ok(await m.rpc("my_notify_prefs"))).toMatchObject({ unanswered: true, late_orders: true, balance_due: true, weekly_summary: true });
    ok(await s.from("notify_prefs").upsert({ user_id: staff.id, morning_brief: false, unanswered: true }).select("user_id"));
    expect(ok(await s.rpc("my_notify_prefs"))).toMatchObject({ morning_brief: false, unanswered: true, new_request: true });
    expect((await s.from("notify_prefs").upsert({ user_id: boss.id, new_request: false })).error).toBeTruthy();
    expect((await anon().from("notify_prefs").select("user_id")).data ?? []).toEqual([]);
  });

  test("recipients follow the choices; only the service can ask; results clean up", async () => {
    const s = await signedIn(staff), m = await signedIn(boss);
    const a = ok(await s.rpc("push_subscribe", { p_endpoint: ep(), p_p256dh: P256, p_auth: AUTH, p_label: "A" })) as string;
    const b = ok(await m.rpc("push_subscribe", { p_endpoint: ep(), p_p256dh: P256, p_auth: AUTH, p_label: "B" })) as string;
    const who = async (alert: string, user?: string) => (ok(await service().rpc("push_recipients", { p_alert: alert, ...(user ? { p_user: user } : {}) })) as { id: string }[]).map((x) => x.id);
    expect(await who("new_request")).toEqual(expect.arrayContaining([a, b]));
    expect(await who("weekly_summary")).toContain(b);
    expect(await who("weekly_summary")).not.toContain(a);
    expect(await who("new_request", boss.id)).not.toContain(a);
    expect((await service().rpc("push_recipients", { p_alert: "nope" })).error).toBeTruthy();
    expect((await m.rpc("push_recipients", { p_alert: "new_request" })).error).toBeTruthy();
    ok(await service().rpc("push_result", { p_id: a, p_result: "ok" }));
    expect(ok(await service().from("push_subscriptions").select("last_ok_at, fails").eq("id", a).single()).last_ok_at).toBeTruthy();
    for (let i = 0; i < 10; i++) ok(await service().rpc("push_result", { p_id: a, p_result: "failed" }));
    expect(ok(await service().from("push_subscriptions").select("id").eq("id", a))).toEqual([]);
    ok(await service().rpc("push_result", { p_id: b, p_result: "gone" }));
    expect(ok(await service().from("push_subscriptions").select("id").eq("id", b))).toEqual([]);
    // a deactivated person gets nothing
    const c = ok(await m.rpc("push_subscribe", { p_endpoint: ep(), p_p256dh: P256, p_auth: AUTH, p_label: "C" })) as string;
    ok(await service().from("profiles").update({ active: false }).eq("id", boss.id).select("id"));
    expect(await who("new_request")).not.toContain(c);
    ok(await service().from("profiles").update({ active: true }).eq("id", boss.id).select("id"));
  });

  test("the morning brief is due once a day per person from the hour", async () => {
    const due = async (iso: string) => (ok(await service().rpc("automation_due", { p_now: iso })) as { morning_brief: { subject: string; user: string; role: string; owed_c: number | null; reviews: number | null }[] }).morning_brief;
    ok(await service().from("automations").update({ enabled: true, wait: 8 }).eq("id", "morning_brief").select("id"));
    // before 8 in Oujda whether the offset is +0 or +1
    expect(await due("2026-12-01T05:30:00Z")).toEqual([]);
    const at8 = await due("2026-12-01T08:10:00Z");
    const mine = at8.find((x) => x.user === staff.id)!;
    expect(mine).toMatchObject({ subject: `${staff.id}:2026-12-01`, role: "staff", owed_c: null, reviews: null });
    expect(at8.find((x) => x.user === boss.id)).toMatchObject({ role: "manager" });
    expect(typeof at8.find((x) => x.user === boss.id)!.owed_c).toBe("number");
    ok(await service().rpc("automation_claim", { p_key: "morning_brief", p_subjects: [mine.subject] }));
    expect((await due("2026-12-01T10:00:00Z")).map((x) => x.subject)).not.toContain(mine.subject);
    ok(await service().from("automations").update({ enabled: false }).eq("id", "morning_brief").select("id"));
    expect(await due("2026-12-01T10:00:00Z")).toEqual([]);
  });
});
