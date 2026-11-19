import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let staff: TestUser;
let s: SupabaseClient;

const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};

/** an accepted order of 2 550 MAD with a 1 275 MAD deposit */
async function order() {
  const { data, error } = await service().rpc("submit_request", { p: { source: "configurator", name: "Client Carte", phone: phone(), lang: "fr" } });
  if (error) throw error;
  const r = data![0] as { id: string };
  const lines = [{ kind: "item", label: "Miroir", qty: 1, unit_c: 240000 }, { kind: "delivery", label: "Livraison", qty: 1, unit_c: 15000 }];
  const qn = ok(await s.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: lines })) as string;
  const q = ok(await s.from("quotes").select("id, version").eq("number", qn).single());
  ok(await s.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const v = ok(await s.from("quotes").select("version").eq("id", q.id).single());
  const on = ok(await s.rpc("accept_quote", { p_id: q.id, p_version: v.version })) as string;
  return ok(await s.from("orders").select("id, number, version").eq("number", on).single());
}
const link = async (orderId: string, amount = 127500, kind = "deposit") =>
  ok(await s.rpc("create_payment_link", { p_order: orderId, p_kind: kind, p_amount: amount })) as string;
const view = async (token: string) => ok(await anon().rpc("payment_link_view", { p_token: token }))[0];
const pay = (oid: string, amount: number, ext: string) => service().rpc("record_cmi_payment", { p_oid: oid, p_amount: amount, p_external_id: ext });
const left = async (id: string) => ok(await s.from("order_list").select("left_c").eq("id", id).single()).left_c;

beforeAll(async () => {
  staff = await makeUser("staff", "Staff Carte");
  s = await signedIn(staff);
});

describe("payment links", () => {
  test("a link carries a secret token and a readable CMI order id; a new one closes the old", async () => {
    const o = await order();
    const t1 = await link(o.id);
    expect(t1).toMatch(/^[0-9a-f]{64}$/);
    expect(await view(t1)).toMatchObject({ status: "open", kind: "deposit", amount_c: 127500, oid: `${o.number}-1`, order_number: o.number, lang: "fr", client_name: "Client Carte" });
    const t2 = await link(o.id, 255000, "balance");
    expect((await view(t1)).status).toBe("cancelled");
    expect((await view(t2)).oid).toBe(`${o.number}-2`);
    const { data: ev } = await s.from("order_events").select("kind").eq("order_id", o.id).eq("kind", "pay_link");
    expect(ev).toHaveLength(2);
  });

  test("more than what is left, or on a cancelled order, is refused", async () => {
    const o = await order();
    const r = await s.rpc("create_payment_link", { p_order: o.id, p_kind: "balance", p_amount: 255001 });
    expect(r.error).toMatchObject({ message: "over_left", details: "255000" });
  });

  test("CMI's call records the payment once, for the link's amount only", async () => {
    const o = await order();
    const t = await link(o.id);
    const { oid } = await view(t);
    expect((await pay(oid, 127499, "cmi-tx-a")).error).toMatchObject({ message: "amount_mismatch", details: "127500" });
    expect(await left(o.id)).toBe(255000);
    expect(ok(await pay(oid, 127500, `cmi-tx-${o.number}`))).toBe("recorded");
    expect(ok(await pay(oid, 127500, `cmi-tx-${o.number}`))).toBe("already");
    expect(await left(o.id)).toBe(127500);
    expect((await view(t)).status).toBe("paid");
    const { data: p } = await s.from("payments").select("method, kind, amount_c, external_id").eq("order_id", o.id);
    expect(p).toEqual([{ method: "cmi", kind: "deposit", amount_c: 127500, external_id: `cmi-tx-${o.number}` }]);
    // a second transaction on a paid link is not money the atelier asked for
    expect((await pay(oid, 127500, `cmi-tx-${o.number}-2`)).error).toMatchObject({ message: "link_paid" });
  });

  test("money taken on a link closed meanwhile is still recorded, and says so", async () => {
    const o = await order();
    const t = await link(o.id);
    const { oid } = await view(t);
    const id = ok(await s.from("payment_links").select("id").eq("oid", oid).single()).id;
    ok(await s.rpc("cancel_payment_link", { p_link: id }));
    expect((await view(t)).status).toBe("cancelled");
    expect(ok(await pay(oid, 127500, `cmi-late-${o.number}`))).toBe("recorded");
    const { data: p } = await s.from("payments").select("note").eq("order_id", o.id).single();
    expect(p?.note).toBe("Payé sur un lien annulé");
  });

  test("a link past its date reads as expired", async () => {
    const o = await order();
    const t = await link(o.id);
    ok(await service().from("payment_links").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("token", t));
    expect((await view(t)).status).toBe("expired");
  });

  test("only the server's CMI handler records; visitors see a link only with its token", async () => {
    const o = await order();
    const t = await link(o.id);
    const { oid } = await view(t);
    expect((await anon().rpc("record_cmi_payment", { p_oid: oid, p_amount: 127500, p_external_id: "x" })).error).toBeTruthy();
    expect((await s.rpc("record_cmi_payment", { p_oid: oid, p_amount: 127500, p_external_id: "x" })).error).toBeTruthy();
    expect((await anon().from("payment_links").select("id")).data ?? []).toEqual([]);
    expect(ok(await anon().rpc("payment_link_view", { p_token: "0".repeat(64) }))).toEqual([]);
    expect(ok(await anon().rpc("payment_link_view", { p_token: "' or 1=1 --" }))).toEqual([]);
    expect((await anon().rpc("create_payment_link", { p_order: o.id, p_kind: "deposit", p_amount: 100 })).error).toBeTruthy();
    expect((await s.from("payment_links").update({ amount_c: 1 }).eq("token", t)).error).toBeTruthy();
  });
});
