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
const spec = (x: Record<string, unknown>) => ({ v: 1, query: "", spec: { frame: "brass", led: "none", antifog: false, qty: 1, ...x } });

/** an accepted order with the given lines; returns the order and its link token */
async function order(lines: Record<string, unknown>[]) {
  const { data, error } = await service().rpc("submit_request", { p: { source: "contact", name: "Nadia Alaoui", phone: phone(), lang: "fr" } });
  if (error) throw error;
  const qn = ok(await s.rpc("create_quote", { p_client: null, p_request: (data![0] as { id: string }).id, p_lines: lines })) as string;
  const q = ok(await s.from("quotes").select("id, version").eq("number", qn).single());
  ok(await s.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const q2 = ok(await s.from("quotes").select("version").eq("id", q.id).single());
  const on = ok(await s.rpc("accept_quote", { p_id: q.id, p_version: q2.version })) as string;
  const o = ok(await s.from("orders").select("id, number, status").eq("number", on).single());
  const link = ok(await s.rpc("client_link_for", { p_quote: q.id, p_order: null }))[0] as { token: string };
  return { o, token: link.token };
}
const steps = async (orderId: string) =>
  ok(await s.from("production_steps").select("id, step, done_at, order_items(label)").eq("order_id", orderId).order("step")) as unknown as
    { id: string; step: string; done_at: string | null; order_items: { label: string } }[];
const statusOf = async (id: string) => ok(await s.from("orders").select("status").eq("id", id).single()).status;

beforeAll(async () => {
  staff = await makeUser("staff", "Staff Atelier");
  s = await signedIn(staff);
});

describe("production", () => {
  test("each mirror gets the steps its design needs; delivery lines get none", async () => {
    const { o } = await order([
      { kind: "item", label: "Arche LED anti-buée", qty: 1, unit_c: 300000, design: spec({ led: "back", antifog: true }) },
      { kind: "item", label: "Rond sans cadre", qty: 2, unit_c: 100000, design: spec({ frame: "none" }) },
      { kind: "item", label: "Miroir saisi à la main", qty: 1, unit_c: 50000 },
      { kind: "delivery", label: "Livraison", qty: 1, unit_c: 15000 },
    ]);
    const all = await steps(o.id);
    const of = (label: string) => all.filter((x) => x.order_items.label === label).map((x) => x.step);
    expect(of("Arche LED anti-buée")).toEqual(["cut", "frame", "glass", "led", "antifog", "check", "pack"]);
    expect(of("Rond sans cadre")).toEqual(["cut", "glass", "check", "pack"]);
    expect(of("Miroir saisi à la main")).toEqual(["cut", "frame", "glass", "check", "pack"]);
    expect(of("Livraison")).toEqual([]);
  });

  test("the first tick starts production, the last makes it ready, unticking puts it back", async () => {
    const { o } = await order([{ kind: "item", label: "Rond", qty: 1, unit_c: 100000, design: spec({ frame: "none" }) }]);
    const all = await steps(o.id);
    expect(ok(await s.rpc("tick_step", { p_step: all[0].id, p_done: true }))).toMatchObject({ from: "confirmed", to: "in_production" });
    for (const x of all.slice(1, -1)) ok(await s.rpc("tick_step", { p_step: x.id, p_done: true }));
    expect(await statusOf(o.id)).toBe("in_production");
    expect(ok(await s.rpc("tick_step", { p_step: all.at(-1)!.id, p_done: true }))).toMatchObject({ from: "in_production", to: "ready" });
    // ticking again changes nothing
    expect(ok(await s.rpc("tick_step", { p_step: all.at(-1)!.id, p_done: true }))).toMatchObject({ from: "ready", to: "ready" });
    expect(ok(await s.rpc("tick_step", { p_step: all[1].id, p_done: false }))).toMatchObject({ from: "ready", to: "in_production" });
    const ev = ok(await s.from("order_events").select("kind, meta").eq("order_id", o.id).eq("kind", "step").order("id"));
    expect(ev).toHaveLength(all.length + 1);
    expect(ev[0].meta).toMatchObject({ step: "cut", item: "Rond", done: true });
    expect((await steps(o.id)).find((x) => x.step === "cut")!.done_at).not.toBeNull();
  });

  test("a held order stays held; a cancelled one can't be ticked", async () => {
    const { o } = await order([{ kind: "item", label: "Rond", qty: 1, unit_c: 100000 }]);
    ok(await s.from("orders").update({ status: "on_hold" }).eq("id", o.id));
    const all = await steps(o.id);
    for (const x of all) ok(await s.rpc("tick_step", { p_step: x.id, p_done: true }));
    expect(await statusOf(o.id)).toBe("on_hold");
    const m = await makeUser("manager", "Gérant Atelier");
    const mc = await signedIn(m);
    const v = ok(await mc.from("orders").select("version").eq("id", o.id).single());
    ok(await mc.rpc("cancel_order", { p_order: o.id, p_version: v.version, p_reason: "test", p_outcome: null }));
    expect((await s.rpc("tick_step", { p_step: all[0].id, p_done: false })).error).toMatchObject({ message: "order_cancelled" });
  });

  test("the team changes an item's steps; done steps stay", async () => {
    const { o } = await order([{ kind: "item", label: "Rond", qty: 1, unit_c: 100000 }]);
    const all = await steps(o.id);
    const item = ok(await s.from("order_items").select("id").eq("order_id", o.id).eq("kind", "item").single());
    ok(await s.rpc("tick_step", { p_step: all.find((x) => x.step === "frame")!.id, p_done: true }));
    ok(await s.rpc("set_item_steps", { p_item: item.id, p_steps: ["cut", "glass", "led", "pack"] }));
    expect((await steps(o.id)).map((x) => x.step)).toEqual(["cut", "frame", "glass", "led", "pack"]);
    expect((await s.rpc("set_item_steps", { p_item: item.id, p_steps: [] })).error).toMatchObject({ message: "no_steps" });
  });

  test("the client sees the work without ids or names; the board lists progress", async () => {
    const { o, token } = await order([{ kind: "item", label: "Arche", qty: 1, unit_c: 100000, design: spec({}) }]);
    const all = await steps(o.id);
    ok(await s.rpc("tick_step", { p_step: all[0].id, p_done: true }));
    const v = ok(await anon().rpc("client_view", { p_token: token })) as { order: { work: { id: unknown; label: string; steps: { id: unknown; step: string; done_at: string | null; done_by: unknown }[] }[]; photos: unknown[] } };
    expect(v.order.work).toHaveLength(1);
    expect(v.order.work[0]).toMatchObject({ id: null, label: "Arche" });
    expect(v.order.work[0].steps[0]).toMatchObject({ id: null, step: "cut", done_by: null });
    expect(v.order.work[0].steps[0].done_at).not.toBeNull();
    expect(v.order.work[0].steps[1].done_at).toBeNull();
    expect(v.order.photos).toEqual([]);
    expect(JSON.stringify(v)).not.toContain("Staff Atelier");
    const b = ok(await s.from("production_board").select("number, status, steps_n, done_n, items_n").eq("id", o.id).single());
    expect(b).toMatchObject({ number: o.number, status: "in_production", steps_n: all.length, done_n: 1, items_n: 1 });
  });

  test("a photo joins its order only once uploaded; the client sees it until hidden", async () => {
    const { o, token } = await order([{ kind: "item", label: "Rond", qty: 1, unit_c: 100000 }]);
    const path = `orders/${o.id}/${crypto.randomUUID()}.jpg`;
    // not uploaded yet: refused
    expect((await s.rpc("add_order_photo", { p_order: o.id, p_path: path, p_item: null, p_step: "cut" })).error).toMatchObject({ message: "bad_photo" });
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const up = await service().storage.from("work").upload(path, jpeg, { contentType: "image/jpeg" });
    expect(up.error).toBeNull();
    // another order's folder: refused
    const other = await order([{ kind: "item", label: "Autre", qty: 1, unit_c: 100000 }]);
    expect((await s.rpc("add_order_photo", { p_order: other.o.id, p_path: path, p_item: null, p_step: null })).error).toMatchObject({ message: "bad_photo" });
    const id = ok(await s.rpc("add_order_photo", { p_order: o.id, p_path: path, p_item: null, p_step: "cut" })) as string;
    // the same file twice is one photo
    expect((await s.rpc("add_order_photo", { p_order: o.id, p_path: path, p_item: null, p_step: "cut" })).data).toBeNull();
    const seen = async () => (ok(await anon().rpc("client_view", { p_token: token })) as { order: { photos: { path: string; step: string }[] } }).order.photos;
    expect(await seen()).toEqual([expect.objectContaining({ path, step: "cut" })]);
    ok(await s.rpc("show_order_photo", { p_photo: id, p_shown: false }));
    expect(await seen()).toEqual([]);
    // nobody outside our server reads the bucket
    expect((await anon().storage.from("work").download(path)).error).toBeTruthy();
    expect((await s.storage.from("work").download(path)).error).toBeTruthy();
  });

  test("outsiders read no steps or photos and tick nothing", async () => {
    const { o } = await order([{ kind: "item", label: "Rond", qty: 1, unit_c: 100000 }]);
    const all = await steps(o.id);
    expect((await anon().from("production_steps").select("id")).data ?? []).toEqual([]);
    expect((await anon().from("order_photos").select("id")).data ?? []).toEqual([]);
    expect((await anon().rpc("tick_step", { p_step: all[0].id, p_done: true })).error).toBeTruthy();
    expect((await anon().rpc("order_work", { p_order: o.id, p_client: false })).error).toBeTruthy();
    expect((await s.rpc("order_work", { p_order: o.id, p_client: false })).error).toBeTruthy();
    expect((await anon().rpc("add_order_photo", { p_order: o.id, p_path: `orders/${o.id}/x.jpg`, p_item: null, p_step: null })).error).toBeTruthy();
    expect((await s.rpc("add_order_photo", { p_order: o.id, p_path: `orders/${o.id}/${o.id}.jpg`, p_item: null, p_step: null })).error).toBeTruthy();
  });
});
