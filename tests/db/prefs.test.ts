// A person's own sidebar (CON-91, ADR 0007): each active staff member reads and writes only their
// own admin_prefs row.
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let staff: TestUser;
let artisan: TestUser;
let st: SupabaseClient;
let ar: SupabaseClient;
let shopper: SupabaseClient;
let shopperId: string;

const nav = { hidden: ["invoices"], order: ["clients", "orders"] };

beforeAll(async () => {
  [staff, artisan] = await Promise.all([makeUser("staff", "Staff Prefs"), makeUser("artisan", "Artisan Prefs")]);
  [st, ar] = await Promise.all([signedIn(staff), signedIn(artisan)]);
  // a signed-in shop client: an account with no staff profile
  const email = `shopper-${Date.now()}@interya.test`;
  const password = "test-password-123456";
  const { data, error } = await service().auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  shopperId = data.user.id;
  shopper = await signedIn({ email, password });
});

afterAll(async () => {
  await Promise.all([st, ar].map((c) => c?.from("admin_prefs").delete().not("user_id", "is", null)));
  if (shopperId) await service().auth.admin.deleteUser(shopperId);
});

describe("admin_prefs", () => {
  test("a staff member saves their sidebar and reads it back", async () => {
    const { error } = await st.from("admin_prefs").upsert({ nav });
    expect(error).toBeNull();
    const { data } = await st.from("admin_prefs").select("user_id, nav").single();
    expect(data).toMatchObject({ user_id: staff.id, nav });
  });

  test("nobody reads or changes another person's row", async () => {
    await st.from("admin_prefs").upsert({ nav });
    expect((await ar.from("admin_prefs").select("user_id").eq("user_id", staff.id)).data).toHaveLength(0);
    expect((await ar.from("admin_prefs").update({ nav: {} }).eq("user_id", staff.id).select("user_id")).data).toHaveLength(0);
    await ar.from("admin_prefs").delete().eq("user_id", staff.id);
    expect((await st.from("admin_prefs").select("nav").single()).data?.nav).toEqual(nav);
  });

  test("nobody writes a row in someone else's name, or moves their row to another person", async () => {
    expect((await ar.from("admin_prefs").insert({ user_id: staff.id, nav }).select("user_id")).error).not.toBeNull();
    await ar.from("admin_prefs").upsert({ nav: {} });
    const { data } = await ar.from("admin_prefs").update({ user_id: staff.id }).eq("user_id", artisan.id).select("user_id").single();
    expect(data?.user_id).toBe(artisan.id);
  });

  test("the stored value stays a small object", async () => {
    expect((await st.from("admin_prefs").upsert({ nav: [] })).error).not.toBeNull();
    expect((await st.from("admin_prefs").upsert({ nav: { hidden: ["x".repeat(5000)] } })).error).not.toBeNull();
  });

  test("the language is saved beside the sidebar, and only fr or en (CON-97)", async () => {
    await st.from("admin_prefs").upsert({ nav });
    expect((await st.from("admin_prefs").update({ lang: "en" }).eq("user_id", staff.id)).error).toBeNull();
    expect((await st.from("admin_prefs").select("nav, lang").single()).data).toEqual({ nav, lang: "en" });
    expect((await st.from("admin_prefs").update({ lang: "de" }).eq("user_id", staff.id)).error).not.toBeNull();
    expect((await ar.from("admin_prefs").update({ lang: "fr" }).eq("user_id", staff.id).select("user_id")).data).toHaveLength(0);
  });

  test("hiding the set-up guide is saved on one's own row, a small object, and nobody else's (CON-310)", async () => {
    await st.from("admin_prefs").upsert({ nav });
    expect((await st.from("admin_prefs").select("onboarding").single()).data?.onboarding).toEqual({});
    expect((await st.from("admin_prefs").update({ onboarding: { guideHidden: true } }).eq("user_id", staff.id)).error).toBeNull();
    expect((await st.from("admin_prefs").select("nav, onboarding").single()).data).toEqual({ nav, onboarding: { guideHidden: true } });
    expect((await st.from("admin_prefs").update({ onboarding: [] }).eq("user_id", staff.id)).error).not.toBeNull();
    expect((await st.from("admin_prefs").update({ onboarding: { x: "y".repeat(3000) } }).eq("user_id", staff.id)).error).not.toBeNull();
    expect((await ar.from("admin_prefs").update({ onboarding: {} }).eq("user_id", staff.id).select("user_id")).data).toHaveLength(0);
  });

  test("a shop client with no staff profile, and visitors, write nothing", async () => {
    expect((await shopper.from("admin_prefs").insert({ nav }).select("user_id")).error).not.toBeNull();
    expect((await anon().from("admin_prefs").insert({ nav }).select("user_id")).error).not.toBeNull();
    expect((await anon().from("admin_prefs").select("user_id")).data).toHaveLength(0);
  });
});
