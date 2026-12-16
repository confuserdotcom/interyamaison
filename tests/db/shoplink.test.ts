// The link from an atelier order to the web order it came from (CON-23, ADR 0002).
// Only the convert action (CON-24, a security-definer function) will set it; nobody sets it by hand,
// and a web order can be linked to one atelier order at most.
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

/** an atelier order, made the normal way: request, quote, accept */
async function order() {
  const r = ok(await service().rpc("submit_request", { p: { source: "configurator", name: "Client Lien", phone: phone(), lang: "fr" } }))[0] as { id: string };
  const lines = [{ kind: "item", label: "Miroir", qty: 1, unit_c: 240000 }];
  const qn = ok(await s.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: lines })) as string;
  const q = ok(await s.from("quotes").select("id, version").eq("number", qn).single());
  ok(await s.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const v = ok(await s.from("quotes").select("version").eq("id", q.id).single());
  const on = ok(await s.rpc("accept_quote", { p_id: q.id, p_version: v.version })) as string;
  return ok(await s.from("orders").select("id, number").eq("number", on).single());
}

/** a web order, as checkout writes it */
async function shopOrder() {
  const ref = `T-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
  return ok(
    await service()
      .from("shop_orders")
      .insert({ ref, payment_method: "cod", customer_name: "Client Lien", phone: phone(), city: "Oujda", zone: "oujda", lines: [], subtotal_c: 240000, delivery_c: 0, total_c: 240000 })
      .select("id")
      .single(),
  );
}

beforeAll(async () => {
  staff = await makeUser("staff", "Staff Lien");
  s = await signedIn(staff);
});

describe("orders.shop_order_id", () => {
  test("starts empty and the team can read it", async () => {
    const o = await order();
    const r = ok(await s.from("orders").select("shop_order_id").eq("id", o.id).single());
    expect(r.shop_order_id).toBeNull();
  });

  test("the team cannot set it by hand; only the server side can", async () => {
    const o = await order();
    const so = await shopOrder();
    const upd = await s.from("orders").update({ shop_order_id: so.id }).eq("id", o.id).select("shop_order_id");
    expect(upd.error).not.toBeNull();
    ok(await service().from("orders").update({ shop_order_id: so.id }).eq("id", o.id));
    expect(ok(await s.from("orders").select("shop_order_id").eq("id", o.id).single()).shop_order_id).toBe(so.id);
  });

  test("anonymous visitors and artisans see no orders at all", async () => {
    const a = await anon().from("orders").select("shop_order_id");
    expect(a.error ?? a.data?.length === 0).toBeTruthy();
    const artisan = await signedIn(await makeUser("artisan"));
    const r = await artisan.from("orders").update({ shop_order_id: null }).neq("id", "00000000-0000-0000-0000-000000000000").select("id");
    expect(r.error ?? r.data?.length === 0).toBeTruthy();
  });

  test("one web order links to one atelier order at most, and must exist", async () => {
    const so = await shopOrder();
    const [o1, o2] = [await order(), await order()];
    ok(await service().from("orders").update({ shop_order_id: so.id }).eq("id", o1.id));
    const twice = await service().from("orders").update({ shop_order_id: so.id }).eq("id", o2.id);
    expect(twice.error?.code).toBe("23505");
    const ghost = await service().from("orders").update({ shop_order_id: "00000000-0000-0000-0000-000000000001" }).eq("id", o2.id);
    expect(ghost.error?.code).toBe("23503");
  });

  test("a linked web order cannot be deleted from under its atelier order", async () => {
    const so = await shopOrder();
    const o = await order();
    ok(await service().from("orders").update({ shop_order_id: so.id }).eq("id", o.id));
    const del = await service().from("shop_orders").delete().eq("id", so.id);
    expect(del.error?.code).toBe("23503");
  });
});
