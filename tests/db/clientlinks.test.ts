import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let staff: TestUser, manager: TestUser;
let s: SupabaseClient, m: SupabaseClient;

const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const LINES = [{ kind: "item", label: "Miroir arche", qty: 1, unit_c: 240000 }, { kind: "delivery", label: "Livraison", qty: 1, unit_c: 15000 }];

/** a request with a sent quote of 2 550 MAD (50 % deposit) */
async function sentQuote() {
  const { data, error } = await service().rpc("submit_request", { p: { source: "configurator", name: "Salma Benali", phone: phone(), lang: "fr" } });
  if (error) throw error;
  const r = data![0] as { id: string };
  const qn = ok(await s.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: LINES })) as string;
  const q = ok(await s.from("quotes").select("id, version").eq("number", qn).single());
  ok(await s.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const link = ok(await s.rpc("client_link_for", { p_quote: q.id, p_order: null }))[0] as { id: string; token: string; expires_at: string | null };
  return { requestId: r.id, quote: { id: q.id, number: qn }, link };
}
// the view is loose JSON; the tests read into it freely
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type View = Record<string, any>;
const view = async (token: string) => ok(await anon().rpc("client_view", { p_token: token })) as View;

beforeAll(async () => {
  staff = await makeUser("staff", "Staff Lien");
  manager = await makeUser("manager", "Gérant Lien");
  s = await signedIn(staff);
  m = await signedIn(manager);
});

describe("client link", () => {
  test("a quote's thread gets one secret link; a new version keeps it", async () => {
    const { quote, link } = await sentQuote();
    expect(link.token).toMatch(/^[0-9a-f]{64}$/);
    expect(link.expires_at).toBeNull();
    const v2 = ok(await s.rpc("revise_quote", { p_id: quote.id })) as string;
    const q2 = ok(await s.from("quotes").select("id").eq("number", v2).single());
    const again = ok(await s.rpc("client_link_for", { p_quote: q2.id, p_order: null }))[0];
    expect(again.token).toBe(link.token);
  });

  test("the client sees the sent quote, first name only, nothing internal", async () => {
    const { quote, link } = await sentQuote();
    const v = await view(link.token);
    expect(v).toMatchObject({ state: "open", lang: "fr", name: "Salma", quote: { number: quote.number, status: "sent", total_c: 255000, deposit_pct: 50 } });
    expect(v.quote.lines).toHaveLength(2);
    expect(v.order).toBeNull();
    const raw = JSON.stringify(v);
    expect(raw).not.toContain("Benali");
    expect(raw).not.toContain("Staff Lien");
  });

  test("a draft is not shown; a wrong token shows nothing", async () => {
    const { data, error } = await service().rpc("submit_request", { p: { source: "contact", name: "Brouillon", phone: phone(), lang: "en" } });
    if (error) throw error;
    const qn = ok(await s.rpc("create_quote", { p_client: null, p_request: (data![0] as { id: string }).id, p_lines: LINES })) as string;
    const q = ok(await s.from("quotes").select("id").eq("number", qn).single());
    const l = ok(await s.rpc("client_link_for", { p_quote: q.id, p_order: null }))[0];
    expect((await view(l.token)).quote).toBeNull();
    expect((await anon().rpc("client_view", { p_token: "0".repeat(64) })).data).toBeNull();
    expect((await anon().rpc("client_view", { p_token: "nope" })).data).toBeNull();
  });

  test("the client accepts on the link: an order, once, with its steps and money", async () => {
    const { quote, link } = await sentQuote();
    const on = ok(await anon().rpc("client_accept", { p_token: link.token, p_quote: quote.id })) as string;
    expect(on).toMatch(/^C-\d{4}-\d{4}$/);
    expect(ok(await anon().rpc("client_accept", { p_token: link.token, p_quote: quote.id }))).toBe(on);
    const o = ok(await s.from("orders").select("id, version, agreed_c, deposit_c").eq("number", on).single());
    expect(o).toMatchObject({ agreed_c: 255000, deposit_c: 127500 });
    // the order page finds the same link through the order
    expect(ok(await s.rpc("client_link_for", { p_quote: null, p_order: o.id }))[0].token).toBe(link.token);
    const ev = ok(await s.from("order_events").select("kind, meta").eq("order_id", o.id).eq("kind", "created").single());
    expect(ev.meta).toMatchObject({ by: "client" });

    ok(await s.from("orders").update({ status: "in_production" }).eq("id", o.id));
    ok(await s.rpc("record_payment", { p_order: o.id, p_kind: "deposit", p_method: "transfer", p_amount: 127500, p_on: new Date().toISOString().slice(0, 10), p_note: "réf. interne" }));
    const v = await view(link.token);
    expect(v.quote.status).toBe("accepted");
    expect(v.order).toMatchObject({ number: on, status: "in_production", agreed_c: 255000, paid_c: 127500 });
    expect(v.order.steps.map((x: { to: string }) => x.to)).toEqual(["in_production"]);
    expect(v.order.payments).toEqual([expect.objectContaining({ kind: "deposit", method: "transfer", amount_c: 127500 })]);
    expect(JSON.stringify(v)).not.toContain("réf. interne");
  });

  test("a link can't accept another thread's quote, an expired quote, or a refused one", async () => {
    const a = await sentQuote(), b = await sentQuote();
    expect((await anon().rpc("client_accept", { p_token: a.link.token, p_quote: b.quote.id })).error).toMatchObject({ message: "not_found" });
    ok(await s.rpc("decline_quote", { p_id: b.quote.id, p_reason: "trop cher" }));
    expect((await anon().rpc("client_accept", { p_token: b.link.token, p_quote: b.quote.id })).error).toMatchObject({ message: "not_sent" });
    expect(JSON.stringify(await view(b.link.token))).not.toContain("trop cher");
    // the quote's date passed while it sat with the client
    await service().from("quotes").update({ valid_until: "2020-01-01" }).eq("id", a.quote.id);
    expect((await anon().rpc("client_accept", { p_token: a.link.token, p_quote: a.quote.id })).error).toMatchObject({ message: "expired" });
  });

  test("pay by card: the deposit first, the same link on a second tap, then the balance", async () => {
    const { quote, link } = await sentQuote();
    expect((await anon().rpc("client_pay", { p_token: link.token })).error).toMatchObject({ message: "no_order" });
    const on = ok(await anon().rpc("client_accept", { p_token: link.token, p_quote: quote.id })) as string;
    const t1 = ok(await anon().rpc("client_pay", { p_token: link.token })) as string;
    expect(ok(await anon().rpc("client_pay", { p_token: link.token }))).toBe(t1);
    expect(ok(await anon().rpc("payment_link_view", { p_token: t1 }))[0]).toMatchObject({ kind: "deposit", amount_c: 127500 });
    expect((await view(link.token)).order.pay_link).toBe(t1);
    const { oid } = ok(await anon().rpc("payment_link_view", { p_token: t1 }))[0];
    ok(await service().rpc("record_cmi_payment", { p_oid: oid, p_amount: 127500, p_external_id: `tx-${on}` }));
    const t2 = ok(await anon().rpc("client_pay", { p_token: link.token })) as string;
    expect(ok(await anon().rpc("payment_link_view", { p_token: t2 }))[0]).toMatchObject({ kind: "balance", amount_c: 127500 });
  });

  test("delivered: open 90 more days; the manager extends or replaces it; closed shows nothing but its number", async () => {
    const { quote, link } = await sentQuote();
    const on = ok(await anon().rpc("client_accept", { p_token: link.token, p_quote: quote.id })) as string;
    const o = ok(await s.from("orders").select("id").eq("number", on).single());
    ok(await s.from("orders").update({ status: "delivered" }).eq("id", o.id));
    const l = ok(await s.from("client_links").select("id, expires_at").eq("token", link.token).single());
    const days = (new Date(l.expires_at!).getTime() - Date.now()) / 86400000;
    expect(days).toBeGreaterThan(89.9);
    expect(days).toBeLessThan(90.1);

    expect((await s.rpc("extend_client_link", { p_link: l.id, p_days: 30 })).error).toMatchObject({ message: "manager_only" });
    ok(await m.rpc("extend_client_link", { p_link: l.id, p_days: 30 }));

    await service().from("client_links").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("id", l.id);
    expect(await view(link.token)).toEqual({ state: "expired", lang: "fr", number: on });
    expect((await anon().rpc("client_pay", { p_token: link.token })).error).toMatchObject({ message: "link_closed" });

    const fresh = ok(await m.rpc("reset_client_link", { p_link: l.id })) as string;
    expect(fresh).not.toBe(link.token);
    expect((await anon().rpc("client_view", { p_token: link.token })).data).toBeNull();
  });

  test("anyone outside the team reads no link and calls no team function", async () => {
    const { quote } = await sentQuote();
    expect((await anon().from("client_links").select("token")).data ?? []).toEqual([]);
    expect((await anon().rpc("client_link_for", { p_quote: quote.id, p_order: null })).error).toBeTruthy();
    expect((await anon().rpc("accept_quote_core", { p_id: quote.id, p_by: "x" })).error).toBeTruthy();
    expect((await anon().rpc("create_payment_link_core", { p_order: quote.id, p_kind: "deposit", p_amount: 1, p_days: 1, p_by: "x" })).error).toBeTruthy();
  });
});
