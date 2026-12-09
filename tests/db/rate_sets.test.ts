// Price history (CON-78, ADR 0008): every published rate set is kept, only owner and manager with the
// second step can publish or read, a stale page is refused, and a past set can never change.
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let manager: TestUser;
let staff: TestUser;
let m: SupabaseClient;
let st: SupabaseClient;
let original: unknown;

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const version = async () => ok(await service().from("shop_settings").select("version").eq("id", 1).single()).version as number;
const rates = (n: number) => ({ spread: 0.1, mirror: { min: n } });

beforeAll(async () => {
  [manager, staff] = await Promise.all([makeUser("manager", "Manager Rates"), makeUser("staff", "Staff Rates")]);
  [m, st] = await Promise.all([signedIn(manager), signedIn(staff)]);
  original = ok(await service().from("shop_settings").select("data").eq("id", 1).single()).data;
});

// the browser tests share this database: put the shop settings back as found (history rows stay, they are append-only)
afterAll(async () => {
  await service().from("shop_settings").update({ data: original as never }).eq("id", 1);
});

describe("publish_shop_rates", () => {
  test("a manager publishes: the rates go live, the set is kept with author and note", async () => {
    const v = await version();
    const r = ok(await m.rpc("publish_shop_rates", { p_rates: rates(111), p_expected_version: v, p_note: "Hausse test" }));
    expect(r).toBe(v + 1);
    const live = ok(await service().from("shop_settings").select("data").eq("id", 1).single()).data as { rates: unknown };
    expect(live.rates).toEqual(rates(111));
    const kept = ok(await m.from("shop_rate_sets").select("*").eq("shop_version", v + 1).single());
    expect(kept).toMatchObject({ rates: rates(111), note: "Hausse test", created_by: manager.id, restored_from: null });
  });

  test("a restore publishes the old set again and points at it", async () => {
    let v = await version();
    await m.rpc("publish_shop_rates", { p_rates: rates(222), p_expected_version: v });
    v += 1;
    const old = ok(await m.from("shop_rate_sets").select("id").eq("shop_version", v).single());
    v = ok(await m.rpc("publish_shop_rates", { p_rates: rates(333), p_expected_version: v }));
    const back = await m.rpc("publish_shop_rates", { p_rates: rates(222), p_expected_version: v, p_restored_from: old.id });
    expect(back.error).toBeNull();
    const kept = ok(await m.from("shop_rate_sets").select("rates, restored_from").eq("shop_version", v + 1).single());
    expect(kept).toEqual({ rates: rates(222), restored_from: old.id });
  });

  test("a page that is out of date is refused and nothing is kept", async () => {
    const v = await version();
    const before = ok(await m.from("shop_rate_sets").select("id"));
    const r = await m.rpc("publish_shop_rates", { p_rates: rates(444), p_expected_version: v - 1 });
    expect(r.error?.code).toBe("40001");
    expect(ok(await m.from("shop_rate_sets").select("id")).length).toBe(before.length);
  });

  test("an unknown set to restore from is refused", async () => {
    const r = await m.rpc("publish_shop_rates", { p_rates: rates(555), p_expected_version: await version(), p_restored_from: "00000000-0000-0000-0000-000000000000" });
    expect(r.error).not.toBeNull();
  });

  test("a manager without the second step, staff and visitors cannot publish", async () => {
    const v = await version();
    const half = await signedIn(manager, { secondStep: false });
    for (const c of [half, st, anon()]) {
      const r = await c.rpc("publish_shop_rates", { p_rates: rates(666), p_expected_version: v });
      expect(r.error).not.toBeNull();
    }
    expect(await version()).toBe(v);
  });

  test("a change made the old way (the settings form) is kept too", async () => {
    const v = await version();
    const cur = ok(await service().from("shop_settings").select("data").eq("id", 1).single()).data as Record<string, unknown>;
    ok(await service().from("shop_settings").update({ data: { ...cur, rates: rates(777) } as never }).eq("id", 1).select("id"));
    const kept = ok(await service().from("shop_rate_sets").select("rates").eq("shop_version", v + 1).single());
    expect(kept.rates).toEqual(rates(777));
  });

  test("changing something other than the rates keeps no set", async () => {
    const v = await version();
    const n = ok(await service().from("shop_rate_sets").select("id")).length;
    const cur = ok(await service().from("shop_settings").select("data").eq("id", 1).single()).data as Record<string, unknown>;
    ok(await service().from("shop_settings").update({ data: { ...cur, depositPct: 0.4 } as never }).eq("id", 1).select("id"));
    expect(await version()).toBe(v + 1);
    expect(ok(await service().from("shop_rate_sets").select("id")).length).toBe(n);
  });
});

describe("shop_rate_sets: who reads, and nobody rewrites", () => {
  test("owner and manager read the history; staff see nothing and visitors are refused", async () => {
    expect(ok(await m.from("shop_rate_sets").select("id")).length).toBeGreaterThan(0);
    expect(ok(await st.from("shop_rate_sets").select("id"))).toEqual([]);
    // a visitor has no grant at all: refused, not just an empty list
    expect((await anon().from("shop_rate_sets").select("id")).error).not.toBeNull();
  });

  test("nobody inserts, changes or deletes a set, not even the service key", async () => {
    const one = ok(await service().from("shop_rate_sets").select("id").limit(1).single());
    expect((await m.from("shop_rate_sets").insert({ rates: {}, shop_version: 1 })).error).not.toBeNull();
    expect((await m.from("shop_rate_sets").update({ note: "x" }).eq("id", one.id)).error).not.toBeNull();
    expect((await service().from("shop_rate_sets").update({ note: "x" }).eq("id", one.id)).error).not.toBeNull();
    expect((await service().from("shop_rate_sets").delete().eq("id", one.id)).error).not.toBeNull();
    // clearing the author by hand is a rewrite too: only the database itself may do it, when the account goes
    expect((await service().from("shop_rate_sets").update({ created_by: null }).eq("id", one.id)).error).not.toBeNull();
  });

  test("removing the account of someone who published keeps their sets, without the author", async () => {
    const gone = await makeUser("manager", "Manager Leaving");
    const c = await signedIn(gone);
    const v = ok(await c.rpc("publish_shop_rates", { p_rates: rates(888), p_expected_version: await version() }));
    const set = ok(await service().from("shop_rate_sets").select("id").eq("shop_version", v).single());
    const del = await service().auth.admin.deleteUser(gone.id);
    expect(del.error).toBeNull();
    const kept = ok(await service().from("shop_rate_sets").select("rates, created_by").eq("id", set.id).single());
    expect(kept).toEqual({ rates: rates(888), created_by: null });
  });
});
