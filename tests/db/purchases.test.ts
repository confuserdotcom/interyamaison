import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, signedIn } from "./clients";

let staff: TestUser, boss: TestUser;
let s: SupabaseClient, m: SupabaseClient;

const tag = () => `t${Math.random().toString(36).slice(2, 10)}`;
const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const material = async (p: Record<string, unknown>) => ok(await m.rpc("save_material", { p_id: null, p_version: 0, p })) as string;
const supplier = async (name = "Miroiterie du Nord") => ok(await m.rpc("save_supplier", { p_id: null, p_version: 0, p: { name, lead_days: "5" } })) as string;
const onHand = async (id: string) => Number(ok(await s.from("material_list").select("on_hand").eq("id", id).single()).on_hand);
const po = async (number: string) => ok(await s.from("purchase_list").select("*").eq("number", number).single());
const lines = async (id: string) => ok(await s.from("purchase_line_list").select("*").eq("purchase_id", id).order("position"));

beforeAll(async () => {
  staff = await makeUser("staff", "Coupeur Atelier");
  boss = await makeUser("manager", "Gérante Atelier");
  s = await signedIn(staff);
  m = await signedIn(boss);
});

describe("purchase orders", () => {
  test("the manager writes, edits and sends one; staff and outsiders can't, and staff never sees its prices", async () => {
    const sup = await supplier();
    const glass = await material({ name: "Verre clair", kind: "glass", variant: tag(), unit: "m2", cost_c: 18000 });
    const led = await material({ name: "Ruban LED", kind: "led", variant: tag(), unit: "m" });
    const p = { supplier_id: sup, note: "Livrer le matin", expected_on: "2026-12-01", lines: [{ material: glass, qty: "10", cost_c: "17500" }, { material: led, qty: 25 }] };

    expect((await s.rpc("save_purchase", { p_id: null, p_version: 0, p })).error).toMatchObject({ message: "manager_only" });
    expect((await anon().rpc("save_purchase", { p_id: null, p_version: 0, p })).error).toBeTruthy();
    expect((await m.rpc("save_purchase", { p_id: null, p_version: 0, p: { ...p, lines: [] } })).error).toMatchObject({ message: "lines_needed" });
    expect((await m.rpc("save_purchase", { p_id: null, p_version: 0, p: { ...p, supplier_id: null } })).error).toMatchObject({ message: "supplier_needed" });
    expect((await m.rpc("save_purchase", { p_id: null, p_version: 0, p: { ...p, lines: [{ material: glass, qty: 0 }] } })).error).toMatchObject({ message: "bad_qty" });

    const number = ok(await m.rpc("save_purchase", { p_id: null, p_version: 0, p })) as string;
    expect(number).toMatch(/^BC-\d{4}-\d{4,}$/);
    const a = await po(number);
    expect(a).toMatchObject({ status: "draft", supplier_id: sup, note: "Livrer le matin", expected_on: "2026-12-01", lines: 2, lead_days: 5 });
    expect((await lines(a.id)).map((l: { qty: number; received_qty: number }) => [Number(l.qty), Number(l.received_qty)])).toEqual([[10, 0], [25, 0]]);

    // prices: hidden from staff, visible to the manager
    expect((await s.from("purchase_lines").select("unit_cost_c").eq("purchase_id", a.id)).error).toBeTruthy();
    expect((await s.rpc("purchase_costs", { p_id: a.id })).error).toMatchObject({ message: "manager_only" });
    expect((ok(await m.rpc("purchase_costs", { p_id: a.id })) as { unit_cost_c: number | null }[]).map((x) => x.unit_cost_c).sort()).toEqual([17500, null]);

    // edit replaces the lines; a stale version is refused
    expect((await m.rpc("save_purchase", { p_id: a.id, p_version: a.version + 1, p })).error).toMatchObject({ message: "stale" });
    ok(await m.rpc("save_purchase", { p_id: a.id, p_version: a.version, p: { ...p, lines: [{ material: glass, qty: 12 }] } }));
    const b = await po(number);
    expect(b.lines).toBe(1);

    // send: manager only; a sent order is no longer edited
    expect((await s.rpc("send_purchase", { p_id: b.id, p_version: b.version })).error).toMatchObject({ message: "manager_only" });
    ok(await m.rpc("send_purchase", { p_id: b.id, p_version: b.version }));
    const c = await po(number);
    expect(c.status).toBe("sent");
    expect(c.sent_at).toBeTruthy();
    expect((await m.rpc("save_purchase", { p_id: c.id, p_version: c.version, p })).error).toMatchObject({ message: "not_draft" });
  });

  test("receiving in parts adds stock at the order's price, and closes the order when all has come", async () => {
    const sup = await supplier();
    const glass = await material({ name: "Verre bronze", kind: "glass", variant: tag(), unit: "m2", cost_c: 18000, on_hand: 2 });
    const box = await material({ name: "Carton", kind: "packaging", variant: tag(), unit: "piece", on_hand: 0 });
    const number = ok(await m.rpc("save_purchase", { p_id: null, p_version: 0, p: { supplier_id: sup, lines: [{ material: glass, qty: 10, cost_c: 21000 }, { material: box, qty: 20 }] } })) as string;
    const a = await po(number);
    const [lg, lb] = await lines(a.id);
    ok(await m.rpc("send_purchase", { p_id: a.id, p_version: a.version }));

    // nothing typed is refused; the staff receives part of the glass
    let v = (await po(number)).version;
    expect((await s.rpc("receive_purchase", { p_id: a.id, p_version: v, p_lines: [{ line: lg.id, qty: "" }] })).error).toMatchObject({ message: "nothing_received" });
    expect(ok(await s.rpc("receive_purchase", { p_id: a.id, p_version: v, p_lines: [{ line: lg.id, qty: 4 }] }))).toBe("partial");
    expect(await onHand(glass)).toBe(6);
    // the order's price became the material's cost; the move names the order
    expect((ok(await m.rpc("material_costs")) as { id: string; cost_c: number }[]).find((x) => x.id === glass)?.cost_c).toBe(21000);
    expect(ok(await s.from("move_list").select("kind, qty, reason").eq("material_id", glass).eq("kind", "receive"))).toEqual([{ kind: "receive", qty: 4, reason: `Bon ${number}` }]);

    // a line from another order is refused
    const other = ok(await m.rpc("save_purchase", { p_id: null, p_version: 0, p: { supplier_id: sup, lines: [{ material: box, qty: 1 }] } })) as string;
    const ol = (await lines((await po(other)).id))[0];
    v = (await po(number)).version;
    expect((await s.rpc("receive_purchase", { p_id: a.id, p_version: v, p_lines: [{ line: ol.id, qty: 1 }] })).error).toMatchObject({ message: "bad_lines" });

    // the rest arrives
    expect(ok(await s.rpc("receive_purchase", { p_id: a.id, p_version: v, p_lines: [{ line: lg.id, qty: 6 }, { line: lb.id, qty: 20 }] }))).toBe("received");
    expect(await onHand(glass)).toBe(12);
    expect(await onHand(box)).toBe(20);
    const done = await po(number);
    expect(done.status).toBe("received");
    expect(done.received_at).toBeTruthy();
    expect((await s.rpc("receive_purchase", { p_id: a.id, p_version: done.version, p_lines: [{ line: lb.id, qty: 1 }] })).error).toMatchObject({ message: "purchase_closed" });
    expect((await m.rpc("cancel_purchase", { p_id: a.id, p_version: done.version })).error).toMatchObject({ message: "purchase_closed" });
  });

  test("cancelling keeps what came; numbering runs on", async () => {
    const sup = await supplier();
    const mat = await material({ name: "Driver 24 V", kind: "driver", variant: tag(), unit: "piece" });
    const n1 = ok(await m.rpc("save_purchase", { p_id: null, p_version: 0, p: { supplier_id: sup, lines: [{ material: mat, qty: 5 }] } })) as string;
    const n2 = ok(await m.rpc("save_purchase", { p_id: null, p_version: 0, p: { supplier_id: sup, lines: [{ material: mat, qty: 5 }] } })) as string;
    expect(Number(n2.split("-")[2])).toBe(Number(n1.split("-")[2]) + 1);
    const a = await po(n1);
    const [l] = await lines(a.id);
    ok(await s.rpc("receive_purchase", { p_id: a.id, p_version: a.version, p_lines: [{ line: l.id, qty: 2 }] }));
    const b = await po(n1);
    expect((await s.rpc("cancel_purchase", { p_id: b.id, p_version: b.version })).error).toMatchObject({ message: "manager_only" });
    ok(await m.rpc("cancel_purchase", { p_id: b.id, p_version: b.version }));
    expect((await po(n1)).status).toBe("cancelled");
    expect(await onHand(mat)).toBe(2);
  });
});

describe("demo", () => {
  test("removing the demo takes purchase orders to demo suppliers, and the numbering follows the last real one", async () => {
    const real = await supplier("Vrai fournisseur");
    const mat = await material({ name: "Pastille", kind: "antifog", variant: tag(), unit: "piece" });
    const kept = ok(await m.rpc("save_purchase", { p_id: null, p_version: 0, p: { supplier_id: real, lines: [{ material: mat, qty: 1 }] } })) as string;
    const demoSup = await supplier("Fournisseur démo");
    ok(await m.rpc("mark_demo", { p_clients: [], p_suppliers: [demoSup], p_materials: [] }));
    const gone = ok(await m.rpc("save_purchase", { p_id: null, p_version: 0, p: { supplier_id: demoSup, lines: [{ material: mat, qty: 3 }] } })) as string;
    ok(await m.rpc("purge_demo"));
    expect((await s.from("purchase_list").select("id").eq("number", gone)).data).toEqual([]);
    expect((await po(kept)).status).toBe("draft");
    const next = ok(await m.rpc("save_purchase", { p_id: null, p_version: 0, p: { supplier_id: real, lines: [{ material: mat, qty: 1 }] } })) as string;
    expect(next).toBe(gone);
  });
});

describe("stock count", () => {
  test("a count session records each difference with one reason and skips what matches", async () => {
    const a = await material({ name: "Vis inox", kind: "fixing", variant: tag(), unit: "piece", on_hand: 100 });
    const b = await material({ name: "Profilé laiton", kind: "frame", variant: tag(), unit: "m", on_hand: "12.5" });
    expect((await s.rpc("count_stock", { p_counts: [{ material: a, qty: 90 }], p_reason: " " })).error).toMatchObject({ message: "reason_needed" });
    expect((await s.rpc("count_stock", { p_counts: [], p_reason: "Inventaire" })).error).toMatchObject({ message: "nothing_counted" });
    expect((await s.rpc("count_stock", { p_counts: [{ material: a, qty: -1 }], p_reason: "Inventaire" })).error).toMatchObject({ message: "bad_qty" });
    expect((await anon().rpc("count_stock", { p_counts: [{ material: a, qty: 1 }], p_reason: "Inventaire" })).error).toBeTruthy();

    const diffs = ok(await s.rpc("count_stock", { p_counts: [{ material: a, qty: 96 }, { material: b, qty: "12.5" }], p_reason: "Inventaire de novembre" })) as { material: string; diff: number }[];
    expect(diffs).toHaveLength(1);
    expect(diffs[0]).toMatchObject({ material: a, diff: -4 });
    expect(await onHand(a)).toBe(96);
    expect(await onHand(b)).toBe(12.5);
    expect(ok(await s.from("move_list").select("kind, qty, reason").eq("material_id", a).eq("kind", "count").order("created_at", { ascending: false }).limit(1)))
      .toEqual([{ kind: "count", qty: -4, reason: "Inventaire de novembre" }]);
  });
});
