import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, test } from "vitest";
import { CAPS, ROLES, can, needsMfa } from "@/lib/admin/permissions/matrix";
import { type TestUser, makeUser, service, signedIn } from "./clients";

let artisan: TestUser, accountant: TestUser, staff: TestUser, owner: TestUser;
const denied = (e: { message?: string } | null) => expect(e?.message ?? "").toMatch(/forbidden|manager_only|not allowed|permission denied|row-level/i);

beforeAll(async () => {
  [artisan, accountant, staff, owner] = await Promise.all([
    makeUser("artisan", "Artisan Test"), makeUser("accountant", "Compta Test"),
    makeUser("staff", "Staff Test"), makeUser("owner", "Owner Test"),
  ]);
});

describe("role_caps follows the matrix", () => {
  test("the table holds exactly the matrix pairs with their two-step flag", async () => {
    const { data } = await service().from("role_caps").select("role, cap, mfa");
    const got = (data ?? []).map((r) => `${r.role} ${r.cap} ${r.mfa}`).sort();
    const want = ROLES.flatMap((r) => (Object.keys(CAPS) as (keyof typeof CAPS)[]).filter((c) => can(r, c)).map((c) => `${r} ${c} ${needsMfa(r, c)}`)).sort();
    expect(got).toEqual(want);
  });

  test("the checked-in seed is what gen:caps writes", () => {
    const seed = readFileSync("supabase/seed/role_caps.sql", "utf8");
    for (const r of ROLES) for (const c of Object.keys(CAPS) as (keyof typeof CAPS)[]) {
      expect(seed.includes(`('${r}', '${c}', `), `${r} ${c}`).toBe(can(r, c));
    }
  });
});

describe("the artisan", () => {
  test("reads no money: payments, quotes, requests, purchase costs", async () => {
    const a = await signedIn(artisan);
    for (const t of ["payments", "quotes", "quote_lines", "requests", "payment_links", "leads"]) {
      const { data } = await a.from(t).select("id").limit(1);
      expect(data ?? [], t).toEqual([]);
    }
    const { error } = await a.rpc("purchase_costs", { p_id: "00000000-0000-0000-0000-000000000000" });
    denied(error);
  });

  test("cannot write sales, payments or purchasing", async () => {
    const a = await signedIn(artisan);
    denied((await a.rpc("record_payment", { p_order: "00000000-0000-0000-0000-000000000000", p_kind: "deposit", p_method: "cash", p_amount: 100, p_on: "2026-11-27", p_note: null })).error);
    denied((await a.rpc("save_supplier", { p_id: null, p_version: null, p: { name: "x" } })).error);
  });

  test("my_work answers with no price anywhere", async () => {
    const a = await signedIn(artisan);
    const { data, error } = await a.rpc("my_work");
    expect(error).toBeNull();
    expect(JSON.stringify(data)).not.toMatch(/price|total|_c"|cost|amount/);
  });
});

describe("the accountant", () => {
  test("needs the second step: without it, sales reads come back empty", async () => {
    const c = await signedIn(accountant, { secondStep: false });
    const { data } = await c.rpc("can", { p_cap: "sales.read" });
    expect(data).toBe(false);
  });

  test("reads sales and purchase costs with the second step", async () => {
    const c = await signedIn(accountant);
    expect((await c.rpc("can", { p_cap: "sales.read" })).data).toBe(true);
    expect((await c.rpc("can", { p_cap: "purchasing.read" })).data).toBe(true);
  });

  test("writes nothing: payments, suppliers, stock moves, clients", async () => {
    const c = await signedIn(accountant);
    denied((await c.rpc("record_payment", { p_order: "00000000-0000-0000-0000-000000000000", p_kind: "deposit", p_method: "cash", p_amount: 100, p_on: "2026-11-27", p_note: null })).error);
    denied((await c.rpc("save_supplier", { p_id: null, p_version: null, p: { name: "x" } })).error);
    denied((await c.rpc("move_stock", { p_material: "00000000-0000-0000-0000-000000000000", p_version: 1, p_kind: "in", p_qty: 1, p_cost: null, p_reason: "x" })).error);
    const { data: cl } = await service().from("clients").select("id, name").limit(1).maybeSingle();
    if (cl) {
      const { data } = await c.from("clients").update({ name: "Changé" }).eq("id", cl.id).select("id");
      expect(data ?? []).toEqual([]);
    }
  });
});

describe("staff and owner", () => {
  test("staff cannot manage purchasing", async () => {
    denied((await (await signedIn(staff)).rpc("save_supplier", { p_id: null, p_version: null, p: { name: "x" } })).error);
  });

  test("the owner holds every capability with the second step", async () => {
    const o = await signedIn(owner);
    for (const cap of Object.keys(CAPS)) expect((await o.rpc("can", { p_cap: cap })).data, cap).toBe(true);
  });
});
