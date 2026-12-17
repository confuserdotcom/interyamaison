// Saved views (CON-90, ADR 0007): the owner writes their own rows; everyone allowed to open the
// page reads their own plus the shared ones.
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, signedIn } from "./clients";

let staff: TestUser;
let other: TestUser;
let artisan: TestUser;
let st: SupabaseClient;
let ot: SupabaseClient;
let ar: SupabaseClient;

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const view = (over: Record<string, unknown> = {}) => ({ page: "clients", name: `À relancer ${Math.random().toString(36).slice(2, 6)}`, query: { view: "board", f: { stage: ["follow-up"] } }, ...over });

beforeAll(async () => {
  [staff, other, artisan] = await Promise.all([makeUser("staff", "Staff Vues"), makeUser("staff", "Autre Vues"), makeUser("artisan", "Artisan Vues")]);
  [st, ot, ar] = await Promise.all([signedIn(staff), signedIn(other), signedIn(artisan)]);
});

// leave no rows behind: a shared one would show in every local sidebar under Clients
afterAll(async () => {
  await Promise.all([st, ot, ar].map((c) => c?.from("admin_views").delete().not("id", "is", null)));
});

describe("saved views", () => {
  test("a staff member saves a view; it is theirs and private by default", async () => {
    const v = ok(await st.from("admin_views").insert(view()).select("id, owner_id, shared").single());
    expect(v).toMatchObject({ owner_id: staff.id, shared: false });
    expect(ok(await ot.from("admin_views").select("id").eq("id", v.id))).toHaveLength(0);
  });

  test("a shared view shows for a colleague who may open the page, not for one who may not", async () => {
    const v = ok(await st.from("admin_views").insert(view({ shared: true })).select("id").single());
    expect(ok(await ot.from("admin_views").select("id").eq("id", v.id))).toHaveLength(1);
    expect(ok(await ar.from("admin_views").select("id").eq("id", v.id))).toHaveLength(0);
  });

  test("only the owner renames, shares or deletes it", async () => {
    const v = ok(await st.from("admin_views").insert(view({ shared: true })).select("id").single());
    expect(ok(await ot.from("admin_views").update({ name: "Pris" }).eq("id", v.id).select("id"))).toHaveLength(0);
    await ot.from("admin_views").delete().eq("id", v.id);
    expect(ok(await st.from("admin_views").select("id").eq("id", v.id))).toHaveLength(1);
    const r = ok(await st.from("admin_views").update({ name: "Oujda", shared: false }).eq("id", v.id).select("name, shared").single());
    expect(r).toMatchObject({ name: "Oujda", shared: false });
    await st.from("admin_views").delete().eq("id", v.id);
    expect(ok(await st.from("admin_views").select("id").eq("id", v.id))).toHaveLength(0);
  });

  test("the owner cannot be changed, and nobody saves a view in someone else's name", async () => {
    const v = ok(await st.from("admin_views").insert(view()).select("id").single());
    const r = ok(await st.from("admin_views").update({ owner_id: other.id }).eq("id", v.id).select("owner_id").single());
    expect(r.owner_id).toBe(staff.id);
    expect((await st.from("admin_views").insert(view({ owner_id: other.id })).select("id")).error).not.toBeNull();
  });

  test("no views of a page you cannot open, of an unknown page, or with a bad name", async () => {
    expect((await ar.from("admin_views").insert(view()).select("id")).error).not.toBeNull();
    expect((await st.from("admin_views").insert(view({ page: "nope" })).select("id")).error).not.toBeNull();
    expect((await st.from("admin_views").insert(view({ name: "  " })).select("id")).error).not.toBeNull();
    expect((await st.from("admin_views").insert(view({ name: "x".repeat(61) })).select("id")).error).not.toBeNull();
    expect((await st.from("admin_views").insert(view({ query: [] })).select("id")).error).not.toBeNull();
  });

  test("visitors read and write nothing", async () => {
    expect((await anon().from("admin_views").insert(view()).select("id")).error).not.toBeNull();
    expect(ok(await anon().from("admin_views").select("id"))).toHaveLength(0);
  });

  test("every list can hold views, each under the right of its own page (CON-231)", async () => {
    for (const page of ["requests", "quotes", "production", "deliveries", "stock", "suppliers"]) {
      ok(await st.from("admin_views").insert(view({ page })).select("id").single());
    }
    // the artisan opens the workshop and the stock, never the Boîte or the quotes
    for (const page of ["production", "stock", "suppliers"]) ok(await ar.from("admin_views").insert(view({ page })).select("id").single());
    for (const page of ["requests", "quotes"]) expect((await ar.from("admin_views").insert(view({ page }))).error).not.toBeNull();
    // invoices need invoices.read, which staff does not have
    expect((await st.from("admin_views").insert(view({ page: "invoices" }))).error).not.toBeNull();
    // a page the database does not know is refused
    expect((await st.from("admin_views").insert(view({ page: "nowhere" }))).error).not.toBeNull();
  });
});
