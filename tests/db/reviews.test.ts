import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let staff: TestUser, boss: TestUser;
let s: SupabaseClient, m: SupabaseClient;

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

/** a request, its quote accepted, the order; delivered `delivered` days ago when given */
async function order(p: Record<string, unknown> = {}, delivered?: number) {
  const r = (ok(await service().rpc("submit_request", { p: { name: "Salma Bennani", phone: phone(), lang: "fr", source: "contact", message: "Un miroir", city: "Oujda", ...p } })) as { id: string }[])[0];
  const qn = ok(await s.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Miroir rond", qty: 1, unit_c: 150000 }] })) as string;
  const q = ok(await s.from("quotes").select("*").eq("number", qn).single());
  ok(await s.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const q2 = ok(await s.from("quotes").select("*").eq("id", q.id).single());
  const on = ok(await s.rpc("accept_quote", { p_id: q2.id, p_version: q2.version })) as string;
  const o = ok(await service().from("orders").select("id, number, client_id").eq("number", on).single());
  const link = ok(await service().rpc("link_of_quote", { p_quote: q.id })) as { token: string };
  if (delivered !== undefined) {
    ok(await service().from("deliveries").insert({ order_id: o.id, mode: "van", status: "delivered", out_at: daysAgo(delivered), delivered_at: daysAgo(delivered) }).select("id"));
    ok(await service().from("orders").update({ status: "delivered" }).eq("id", o.id).select("id"));
  }
  return { ...o, quote: q.id as string, token: link.token };
}
const write = (token: string, stars: number, text: string | null, publish = true) =>
  anon().rpc("client_review", { p_token: token, p_stars: stars, p_text: text, p_publish: publish });
const view = async (token: string) => ok(await anon().rpc("client_view", { p_token: token })) as {
  state: string; can_review?: boolean; review?: { stars: number; text: string | null; status: string; reply: string | null } | null;
};

let saved: { enabled: boolean; wait: number } | null = null;
beforeAll(async () => {
  staff = await makeUser("staff", "Vendeuse Avis");
  boss = await makeUser("manager", "Gérant Avis");
  s = await signedIn(staff);
  m = await signedIn(boss);
  saved = ok(await service().from("automations").select("enabled, wait").eq("id", "review_request").single());
  ok(await service().from("automations").update({ enabled: true, wait: 5 }).eq("id", "review_request").select("id"));
});
afterAll(async () => {
  if (saved) await service().from("automations").update(saved).eq("id", "review_request");
});

describe("reviews", () => {
  test("only a delivered order can be reviewed, from its own link", async () => {
    const open = await order();
    expect((await view(open.token)).can_review).toBe(false);
    expect((await write(open.token, 5, "Super")).error?.message).toBe("not_delivered");
    expect((await write("0".repeat(64), 5, "Super")).error?.message).toBe("not_found");

    const done = await order({}, 2);
    expect((await view(done.token)).can_review).toBe(true);
    expect((await write(done.token, 0, "x")).error?.message).toBe("bad_stars");
    expect((await write(done.token, 6, "x")).error?.message).toBe("bad_stars");
    expect((await write(done.token, 4, "x".repeat(1501))).error?.message).toBe("too_long");
    expect(ok(await write(done.token, 4, "  Très beau miroir.  "))).toBe(done.number);
    // the client corrects it until the atelier decides
    ok(await write(done.token, 5, "صراحة مرايات زوينين"));
    const v = await view(done.token);
    expect(v.review).toMatchObject({ stars: 5, text: "صراحة مرايات زوينين", status: "new" });
    const row = ok(await service().from("reviews").select("stars, lang, author, city, publish").eq("order_id", done.id).single());
    expect(row).toEqual({ stars: 5, lang: "ar", author: "Salma", city: "Oujda", publish: true });
    expect(ok(await service().from("reviews").select("id").eq("order_id", done.id))).toHaveLength(1);
  });

  test("the team reads, only the manager approves, hides or replies; then the client can no longer change it", async () => {
    const o = await order({}, 3);
    ok(await write(o.token, 5, "Livraison rapide, pose impeccable."));
    const r = ok(await s.from("reviews").select("id, status").eq("order_id", o.id).single());
    expect(r.status).toBe("new");
    expect((await anon().from("reviews").select("id")).error).toBeTruthy();
    // staff cannot decide
    expect(ok(await s.from("reviews").update({ status: "approved" }).eq("id", r.id).select("id"))).toEqual([]);
    // nor can anyone change the words
    expect((await m.from("reviews").update({ text: "autre" }).eq("id", r.id)).error).toBeTruthy();
    expect((await m.from("reviews").update({ status: "shown" }).eq("id", r.id)).error).toBeTruthy();
    const a = ok(await m.from("reviews").update({ status: "approved", reply: "  Merci Salma !  " }).eq("id", r.id).select("status, decided_at, reply, replied_at, updated_by").single());
    expect(a).toMatchObject({ status: "approved", reply: "Merci Salma !", updated_by: boss.id });
    expect(a.decided_at && a.replied_at).toBeTruthy();
    expect((await write(o.token, 1, "changé")).error?.message).toBe("review_locked");
    const v = await view(o.token);
    expect(v).toMatchObject({ can_review: false, review: { status: "approved", reply: "Merci Salma !" } });
    // an empty reply clears it
    const c = ok(await m.from("reviews").update({ reply: "  " }).eq("id", r.id).select("reply, replied_at").single());
    expect(c).toEqual({ reply: null, replied_at: null });
  });

  test("the site shows approved reviews whose author agreed, never demo clients", async () => {
    const yes = await order({}, 3), no = await order({}, 3), hidden = await order({}, 3), demo = await order({}, 3);
    ok(await write(yes.token, 5, "Publié, merci."));
    ok(await write(no.token, 4, "Pas sur le site.", false));
    ok(await write(hidden.token, 1, "Caché."));
    ok(await write(demo.token, 5, "Démo."));
    ok(await service().from("clients").update({ demo: true }).eq("id", demo.client_id).select("id"));
    for (const x of [yes, no, demo]) ok(await m.from("reviews").update({ status: "approved" }).eq("order_id", x.id).select("id"));
    ok(await m.from("reviews").update({ status: "hidden" }).eq("order_id", hidden.id).select("id"));
    const pub = ok(await anon().rpc("public_reviews")) as { count: number; avg: number; items: { text: string; author: string; city: string | null }[] };
    const texts = pub.items.map((i) => i.text);
    expect(texts).toContain("Publié, merci.");
    for (const t of ["Pas sur le site.", "Caché.", "Démo."]) expect(texts).not.toContain(t);
    expect(pub.items.find((i) => i.text === "Publié, merci.")).toMatchObject({ author: "Salma", city: "Oujda" });
    expect(pub.count).toBeGreaterThanOrEqual(1);
    // no ids, no client, no order on the public side
    expect(Object.keys(pub.items[0]).sort()).toEqual(["at", "author", "city", "lang", "reply", "stars", "text"]);
  });

  test("the review request is due N days after delivery, once, and never after a review", async () => {
    const due = async () => (ok(await service().rpc("automation_due", { p_now: new Date().toISOString() })) as { review_request: { subject: string; quote: string; email: string | null }[] }).review_request;
    const ready = await order({ email: "avis@example.com" }, 6);
    const soon = await order({}, 2);
    const old = await order({}, 40);
    const reviewed = await order({}, 6);
    ok(await write(reviewed.token, 5, "Déjà fait."));
    const ids = (await due()).map((x) => x.subject);
    expect(ids).toContain(ready.id);
    for (const x of [soon, old, reviewed]) expect(ids).not.toContain(x.id);
    expect((await due()).find((x) => x.subject === ready.id)).toMatchObject({ quote: ready.quote, email: "avis@example.com" });
    ok(await service().rpc("automation_claim", { p_key: "review_request", p_subjects: [ready.id] }));
    expect((await due()).map((x) => x.subject)).not.toContain(ready.id);
    ok(await service().from("automations").update({ enabled: false }).eq("id", "review_request").select("id"));
    expect(await due()).toEqual([]);
    ok(await service().from("automations").update({ enabled: true }).eq("id", "review_request").select("id"));
    // the other lists are still there
    const all = ok(await service().rpc("automation_due", { p_now: new Date().toISOString() })) as Record<string, unknown>;
    for (const k of ["unanswered", "quote_followup", "late_orders", "balance_due", "weekly_summary", "automations"]) expect(all).toHaveProperty(k);
    // the browser cannot ask
    expect((await m.rpc("automation_due", { p_now: new Date().toISOString() })).error).toBeTruthy();
    expect((await anon().rpc("automation_due_core", { p_now: new Date().toISOString() })).error).toBeTruthy();
    expect((await anon().rpc("client_view_core", { p_token: ready.token })).error).toBeTruthy();
  });
});
