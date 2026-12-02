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

describe("invoices, after-sales, gallery, journal and reminders follow the roles", () => {
  const none = "00000000-0000-0000-0000-000000000000";
  const article = (slug: string) => ({ slug, title_fr: "Titre", description_fr: "Description", body_fr: "Texte" });

  test("the accountant reads the reminders but sends, invoices and publishes nothing", async () => {
    const c = await signedIn(accountant);
    expect((await c.rpc("reminders_todo")).error).toBeNull();
    denied((await c.rpc("reminder_sent_by_hand", { p_key: "x", p_subject: "x" })).error);
    denied((await c.rpc("issue_invoice", { p_order: none, p_payment: none, p_buyer: {} })).error);
    denied((await c.rpc("cancel_invoice", { p_invoice: none, p_reason: "x" })).error);
    denied((await c.rpc("set_gallery_ok", { p_order: none, p_ok: true })).error);
    denied((await c.rpc("publish_gallery_photo", { p_photo: none, p_path: "x", p_width: 1, p_height: 1, p_caption_fr: "x", p_caption_en: "x" })).error);
    denied((await c.rpc("add_case_photo", { p_case: none, p_path: "x" })).error);
  });

  test("the artisan sees no reminders, invoices or invoice settings", async () => {
    const a = await signedIn(artisan);
    denied((await a.rpc("reminders_todo")).error);
    for (const t of ["invoices", "invoice_lines", "invoice_settings", "aftersales_cases", "gallery_photos", "request_files"]) {
      const { data } = await a.from(t).select("id").limit(1);
      expect(data ?? [], t).toEqual([]);
    }
  });

  test("staff work cases but leave the journal and the seller's legal identity to owner and manager", async () => {
    const s = await signedIn(staff);
    denied((await s.from("journal_articles").insert(article("staff-essai"))).error);
    const { data } = await s.from("invoice_settings").update({ patente: "1" }).eq("id", 1).select("id");
    expect(data ?? []).toEqual([]);
    expect((await s.rpc("can", { p_cap: "sales.write" })).data).toBe(true);
  });

  test("the owner writes and deletes a journal article", async () => {
    const o = await signedIn(owner);
    const { data, error } = await o.from("journal_articles").insert(article("owner-essai")).select("id").single();
    expect(error).toBeNull();
    const del = await o.from("journal_articles").delete().eq("id", data!.id).select("id");
    expect(del.data ?? []).toHaveLength(1);
  });
});
