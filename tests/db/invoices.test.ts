import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let staff: TestUser;
let manager: TestUser;
let s: SupabaseClient;
let m: SupabaseClient;

const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const LEGAL = { legal_name: "Interya Maison SARL", legal_form: "SARL au capital de 100 000 MAD", address: "Rue Test, Oujda",
  ice: "001234567000089", if_number: "12345678", rc: "4567 Oujda", patente: "45678901" };
const blank = Object.fromEntries(Object.keys(LEGAL).map((k) => [k, null]));

/** an accepted order of 2 550 MAD: a 2 400 MAD mirror and 150 MAD delivery */
async function order(kind: "private" | "pro" = "private") {
  const { data, error } = await service().rpc("submit_request", { p: { source: "configurator", name: "Client Facture", phone: phone(), lang: "fr" } });
  if (error) throw error;
  const r = data![0] as { id: string; client_id?: string };
  const lines = [{ kind: "item", label: "Miroir", qty: 1, unit_c: 240000 }, { kind: "delivery", label: "Livraison", qty: 1, unit_c: 15000 }];
  const qn = ok(await s.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: lines })) as string;
  const q = ok(await s.from("quotes").select("id, version").eq("number", qn).single());
  ok(await s.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const v = ok(await s.from("quotes").select("version").eq("id", q.id).single());
  const on = ok(await s.rpc("accept_quote", { p_id: q.id, p_version: v.version })) as string;
  const o = ok(await s.from("orders").select("id, number, version, client_id").eq("number", on).single());
  if (kind === "pro") ok(await service().from("clients").update({ kind: "pro" }).eq("id", o.client_id));
  return o;
}
const payment = async (orderId: string, kind = "deposit", amount = 127500) =>
  ok(await s.rpc("record_payment", { p_order: orderId, p_kind: kind, p_method: "transfer", p_amount: amount, p_on: new Date().toISOString().slice(0, 10), p_note: null })) as string;
const issue = (orderId: string, pay: string | null = null, buyer: object = { name: "Client Facture", address: "1 rue X, Oujda" }) =>
  s.rpc("issue_invoice", { p_order: orderId, p_payment: pay, p_buyer: buyer });
const inv = async (number: string) => ok(await s.from("invoices").select("*, invoice_lines(*)").eq("number", number).single());
const seq = (n: string) => Number(n.split("-")[2]);

beforeAll(async () => {
  staff = await makeUser("staff", "Staff Facture");
  manager = await makeUser("manager", "Gérant Facture");
  s = await signedIn(staff);
  m = await signedIn(manager);
  ok(await service().from("invoice_settings").update(LEGAL).eq("id", 1));
});
afterAll(async () => {
  await service().from("invoice_settings").update(blank).eq("id", 1);
});

describe("invoices", () => {
  test("nothing is issued while a legal mention is missing", async () => {
    const o = await order();
    ok(await service().from("invoice_settings").update({ patente: null }).eq("id", 1));
    expect(ok(await s.rpc("invoicing_ready"))).toBe(false);
    expect((await issue(o.id)).error).toMatchObject({ message: "legal_missing" });
    ok(await service().from("invoice_settings").update(LEGAL).eq("id", 1));
    expect(ok(await s.rpc("invoicing_ready"))).toBe(true);
  });

  test("a whole-order invoice splits each line into price before tax and 20 % VAT, totals add up", async () => {
    const o = await order();
    const n = ok(await issue(o.id)) as string;
    expect(n).toMatch(new RegExp(`^F-${new Date().getFullYear()}-\\d{4}$`));
    const i = await inv(n);
    expect(i).toMatchObject({ kind: "invoice", ht_c: 212500, vat_c: 42500, ttc_c: 255000, paid_c: 0, lang: "fr", payment_id: null });
    expect(i.seller).toMatchObject({ name: LEGAL.legal_name, ice: LEGAL.ice, rc: LEGAL.rc });
    expect(i.buyer).toMatchObject({ name: "Client Facture", address: "1 rue X, Oujda" });
    const lines = (i.invoice_lines as { position: number }[]).sort((a, b) => a.position - b.position);
    expect(lines).toMatchObject([
      { label: "Miroir", qty: 1, unit_ht_c: 200000, vat_bp: 2000, ht_c: 200000, vat_c: 40000, ttc_c: 240000 },
      { label: "Livraison", qty: 1, unit_ht_c: 12500, ht_c: 12500, vat_c: 2500, ttc_c: 15000 },
    ]);
    const { data: ev } = await s.from("order_events").select("kind, meta").eq("order_id", o.id).eq("kind", "invoice");
    expect(ev).toHaveLength(1);
    // one live invoice per order
    expect((await issue(o.id)).error).toMatchObject({ message: "already_invoiced" });
  });

  test("numbers follow each other with no gap; a refused issue uses no number", async () => {
    const a = await order();
    const b = await order();
    const n1 = ok(await issue(a.id)) as string;
    expect((await issue(a.id)).error).toBeTruthy();
    expect((await issue(b.id, null, { name: "X", ice: "123" })).error).toMatchObject({ message: "bad_ice" });
    const n2 = ok(await issue(b.id)) as string;
    expect(seq(n2)).toBe(seq(n1) + 1);
  });

  test("per payment: deposit then balance; a whole-order invoice is then refused, and the reverse", async () => {
    const o = await order();
    const dep = await payment(o.id, "deposit", 127500);
    const n = ok(await issue(o.id, dep)) as string;
    const i = await inv(n);
    expect(i).toMatchObject({ ttc_c: 127500, ht_c: 106250, vat_c: 21250, paid_c: 127500 });
    expect(i.invoice_lines).toMatchObject([{ label: `Acompte sur la commande ${o.number}`, detail: "1 × Miroir", qty: 1 }]);
    expect((await issue(o.id, dep)).error).toMatchObject({ message: "already_invoiced" });
    expect((await issue(o.id)).error).toMatchObject({ message: "has_payment_invoices" });
    const bal = await payment(o.id, "balance", 127500);
    expect((await inv(ok(await issue(o.id, bal)) as string)).invoice_lines).toMatchObject([{ label: `Solde de la commande ${o.number}` }]);

    const o2 = await order();
    const p2 = await payment(o2.id);
    ok(await issue(o2.id));
    expect((await issue(o2.id, p2)).error).toMatchObject({ message: "already_invoiced" });
  });

  test("a professional client needs an ICE; a voided payment can't be invoiced", async () => {
    const o = await order("pro");
    expect((await issue(o.id)).error).toMatchObject({ message: "ice_needed" });
    ok(await issue(o.id, null, { name: "Société Y", address: "Zone indus., Oujda", ice: "009876543000012" }));
    const o2 = await order();
    const p = await payment(o2.id);
    ok(await m.rpc("void_payment", { p_payment: p, p_reason: "erreur" }));
    expect((await issue(o2.id, p)).error).toMatchObject({ message: "not_found" });
  });

  test("an issued invoice can't be changed or deleted, even by the server; only its PDF path is set, once", async () => {
    const o = await order();
    const n = ok(await issue(o.id)) as string;
    const i = await inv(n);
    expect((await service().from("invoices").update({ ttc_c: 1, ht_c: 1, vat_c: 0 }).eq("id", i.id)).error).toMatchObject({ message: "invoice_frozen" });
    expect((await service().from("invoices").delete().eq("id", i.id)).error).toBeTruthy();
    expect((await service().from("invoice_lines").update({ label: "autre" }).eq("invoice_id", i.id)).error).toMatchObject({ message: "invoice_frozen" });
    ok(await service().from("invoices").update({ pdf_path: `${n}.pdf` }).eq("id", i.id));
    expect((await service().from("invoices").update({ pdf_path: "other.pdf" }).eq("id", i.id)).error).toMatchObject({ message: "invoice_frozen" });
    // the team reads; it writes nothing directly
    expect((await s.from("invoices").update({ pdf_path: null }).eq("id", i.id)).error).toBeTruthy();
    expect((await s.from("invoices").insert({ number: "F-0000-0001" })).error).toBeTruthy();
  });

  test("the manager cancels with a credit note; the order can then be invoiced again", async () => {
    const o = await order();
    const n = ok(await issue(o.id)) as string;
    const i = await inv(n);
    expect((await s.rpc("cancel_invoice", { p_invoice: i.id, p_reason: "Erreur d'adresse" })).error).toMatchObject({ message: "manager_only" });
    expect((await m.rpc("cancel_invoice", { p_invoice: i.id, p_reason: " " })).error).toMatchObject({ message: "reason_needed" });
    const av = ok(await m.rpc("cancel_invoice", { p_invoice: i.id, p_reason: "Erreur d'adresse" })) as string;
    expect(av).toMatch(/^AV-\d{4}-\d{4}$/);
    const c = await inv(av);
    expect(c).toMatchObject({ kind: "credit", credits: i.id, reason: "Erreur d'adresse", ttc_c: 255000, ht_c: 212500 });
    expect(c.invoice_lines).toHaveLength(2);
    expect((await m.rpc("cancel_invoice", { p_invoice: i.id, p_reason: "encore" })).error).toMatchObject({ message: "already_cancelled" });
    expect((await m.rpc("cancel_invoice", { p_invoice: c.id, p_reason: "x" })).error).toMatchObject({ message: "not_found" });
    const n2 = ok(await issue(o.id, null, { name: "Client Facture", address: "2 rue Y, Oujda" })) as string;
    expect(n2).not.toBe(n);
  });

  test("outsiders see nothing and run nothing", async () => {
    const a = anon();
    expect((await a.from("invoices").select("id")).data ?? []).toHaveLength(0);
    expect((await a.from("invoice_settings").select("id")).data ?? []).toHaveLength(0);
    expect((await a.rpc("issue_invoice", { p_order: crypto.randomUUID(), p_payment: null, p_buyer: {} })).error).toBeTruthy();
    expect((await s.rpc("next_invoice_number", { p_kind: "invoice", p_on: "2027-01-01" })).error).toBeTruthy();
    // staff reads the settings but can't change them
    expect(ok(await s.from("invoice_settings").select("legal_name").single()).legal_name).toBe(LEGAL.legal_name);
    await s.from("invoice_settings").update({ legal_name: "Pirate" }).eq("id", 1);
    expect(ok(await s.from("invoice_settings").select("legal_name").single()).legal_name).toBe(LEGAL.legal_name);
  });

  // CON-96: the frozen trigger also refused the database's own `on delete set null` on created_by
  test("removing the account of someone who issued invoices keeps the invoices, without the author", async () => {
    const leaving = await makeUser("staff", "Staff Partant");
    const g = await signedIn(leaving);
    const o = await order();
    const n = ok(await g.rpc("issue_invoice", { p_order: o.id, p_payment: null, p_buyer: { name: "Client Facture", address: "1 rue X, Oujda" } })) as string;
    const before = await inv(n);
    expect(before.created_by).toBe(leaving.id);

    // a hand-made update that clears the author is still refused, even with the service key
    expect((await service().from("invoices").update({ created_by: null }).eq("id", before.id)).error).toMatchObject({ message: "invoice_frozen" });

    const del = await service().auth.admin.deleteUser(leaving.id);
    expect(del.error).toBeNull();
    const after = await inv(n);
    expect(after.created_by).toBeNull();
    expect(after).toEqual({ ...before, created_by: null });
  });
});
