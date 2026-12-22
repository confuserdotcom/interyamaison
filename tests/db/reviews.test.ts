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
    // staff cannot change the words either (the manager may, below)
    expect(ok(await s.from("reviews").update({ text: "autre" }).eq("id", r.id).select("id"))).toEqual([]);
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
    expect(Object.keys(pub.items[0]).sort()).toEqual(["at", "author", "city", "lang", "photo", "reply", "stars", "text"]);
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
  // ---- CON-387: a typo fixed by the atelier, the client's photo, a product's reviews, who to ask
  test("the manager corrects a typo; the client's words are kept, and theirs again if they rewrite it", async () => {
    const o = await order({}, 3);
    ok(await write(o.token, 5, "Tres beau mirroir."));
    const r = ok(await m.from("reviews").select("id").eq("order_id", o.id).single());
    const fixed = ok(await m.from("reviews").update({ text: "  Très beau miroir.  " }).eq("id", r.id).select("text, client_text, status").single());
    expect(fixed).toEqual({ text: "Très beau miroir.", client_text: "Tres beau mirroir.", status: "new" });
    // a second correction keeps the first words, not the atelier's
    ok(await m.from("reviews").update({ text: "Très beau miroir !" }).eq("id", r.id).select("id"));
    expect(ok(await service().from("reviews").select("client_text").eq("id", r.id).single()).client_text).toBe("Tres beau mirroir.");
    // an empty text is refused: hiding is how a review leaves the site
    expect((await m.from("reviews").update({ text: "   " }).eq("id", r.id)).error?.message).toBe("empty_text");
    // the client rewrites it while it waits: the words are theirs again
    ok(await write(o.token, 4, "Mes propres mots."));
    expect(ok(await service().from("reviews").select("text, client_text").eq("id", r.id).single())).toEqual({ text: "Mes propres mots.", client_text: null });
    // every change is in the history
    const log = ok(await service().from("activity").select("action").eq("table_name", "reviews").eq("row_id", r.id));
    expect(log.length).toBeGreaterThanOrEqual(4);
  });

  test("a review's photo: set only by the server from a valid link while the review waits; private until approved", async () => {
    const o = await order({}, 3);
    const name = `${crypto.randomUUID()}.webp`, other = `${crypto.randomUUID()}.webp`;
    const photo = (token: string, p: string | null, as = service()) => as.rpc("client_review_photo", { p_token: token, p_photo: p });
    // no review yet
    expect((await photo(o.token, name)).error?.message).toBe("no_review");
    ok(await write(o.token, 5, "Avec une photo."));
    // the browser cannot call it, a wrong link or a name that is not ours is refused
    expect((await photo(o.token, name, anon())).error).toBeTruthy();
    expect((await photo(o.token, name, m)).error).toBeTruthy();
    expect((await photo("0".repeat(64), name)).error?.message).toBe("not_found");
    expect((await photo(o.token, "../secret.webp")).error?.message).toBe("bad_photo");
    expect(ok(await photo(o.token, name))).toBeNull();
    // replacing gives back the old name, so the server deletes that file
    expect(ok(await photo(o.token, other))).toBe(name);
    // the manager reads it; a stranger reads no review at all, nor the private bucket
    expect(ok(await m.from("reviews").select("photo").eq("order_id", o.id).single()).photo).toBe(other);
    expect((await anon().from("reviews").select("photo")).error).toBeTruthy();
    ok(await service().storage.from("review-photos").upload(other, new Blob([new Uint8Array([82, 73, 70, 70])], { type: "image/webp" }), { contentType: "image/webp" }));
    expect((await anon().storage.from("review-photos").download(other)).error).toBeTruthy();
    expect(ok(await anon().storage.from("review-photos").list())).toEqual([]);
    expect((await m.storage.from("review-photos").download(other)).error).toBeTruthy();
    // nobody but the server may set the public copy
    expect((await m.from("reviews").update({ photo_public: other }).eq("order_id", o.id)).error).toBeTruthy();
    // not on the site while it waits
    const pub = ok(await anon().rpc("public_reviews")) as { items: { text: string; photo: unknown }[] };
    expect(pub.items.map((i) => i.text)).not.toContain("Avec une photo.");
    // approved, with its public copy: the site shows the copy's name only
    ok(await m.from("reviews").update({ status: "approved" }).eq("order_id", o.id).select("id"));
    const copy = `${crypto.randomUUID()}.webp`;
    ok(await service().from("reviews").update({ photo_public: copy, photo_w: 1600, photo_h: 1200 }).eq("order_id", o.id).select("id"));
    const shown = (ok(await anon().rpc("public_reviews")) as { items: { text: string; photo: unknown }[] }).items.find((i) => i.text === "Avec une photo.");
    expect(shown?.photo).toEqual({ path: copy, w: 1600, h: 1200 });
    expect(JSON.stringify(shown)).not.toContain(other);
    // once decided, the client can no longer change the photo
    expect((await photo(o.token, null)).error?.message).toBe("review_locked");
    // leave the shared local site clean: no public copy pointing at a file that was never made
    ok(await service().from("reviews").update({ status: "hidden", photo_public: null, photo_w: null, photo_h: null }).eq("order_id", o.id).select("id"));
    await service().storage.from("review-photos").remove([other]);
  });

  test("a product's page shows that product's approved reviews only", async () => {
    const slug = `miroir-test-${Math.floor(Math.random() * 1e6)}`;
    const a = await order({}, 3), b = await order({}, 3), c = await order({}, 3);
    for (const x of [a, b]) ok(await service().from("order_items").update({ design: { slug } }).eq("order_id", x.id).eq("kind", "item").select("id"));
    ok(await write(a.token, 5, "Ce miroir-là."));
    ok(await write(b.token, 2, "Pas encore lu."));
    ok(await write(c.token, 4, "Un autre produit."));
    for (const x of [a, c]) ok(await m.from("reviews").update({ status: "approved" }).eq("order_id", x.id).select("id"));
    const got = ok(await anon().rpc("product_reviews", { p_slug: slug })) as { count: number; avg: number; items: { text: string }[] };
    expect(got.count).toBe(1);
    expect(Number(got.avg)).toBe(5);
    expect(got.items.map((i) => i.text)).toEqual(["Ce miroir-là."]);
    expect((ok(await anon().rpc("product_reviews", { p_slug: "x'; drop table reviews; --" })) as { count: number }).count).toBe(0);
  });

  test("the team sees who waits to be asked; a stranger does not", async () => {
    const waiting = await order({}, 8), early = await order({}, 1), done = await order({}, 8), asked = await order({}, 8);
    ok(await write(done.token, 5, "Déjà donné."));
    ok(await service().from("order_events").insert({ order_id: asked.id, kind: "whatsapp", body: "Avis demandé sur WhatsApp" }).select("id"));
    const list = ok(await s.rpc("review_asks")) as { number: string; asked: boolean }[];
    const numbers = list.map((x) => x.number);
    expect(numbers).toContain(waiting.number);
    expect(numbers).not.toContain(early.number);
    expect(numbers).not.toContain(done.number);
    expect(list.find((x) => x.number === asked.number)?.asked).toBe(true);
    expect(list.find((x) => x.number === waiting.number)?.asked).toBe(false);
    expect((await anon().rpc("review_asks")).error).toBeTruthy();
  });

  // CON-411: a removed demo takes its reviews' photos with it, in both buckets
  test("removing the demo names its reviews' photos, and the sweep lists any left in either bucket", async () => {
    const webp = () => new Blob([new Uint8Array([82, 73, 70, 70])], { type: "image/webp" });
    const put = async (bucket: string, name: string) => ok(await service().storage.from(bucket).upload(name, webp(), { contentType: "image/webp" }));
    const swept = async (bucket: string) => ok(await service().rpc("orphan_files", { p_bucket: bucket, p_limit: 1000, p_older: "0 seconds" })) as string[];
    /** a delivered order whose approved review carries a photo and its public copy */
    const withPhotos = async () => {
      const o = await order({}, 3);
      const photo = `${crypto.randomUUID()}.webp`, copy = `${crypto.randomUUID()}.webp`;
      ok(await write(o.token, 5, "Avec sa photo."));
      await put("review-photos", photo);
      ok(await service().rpc("client_review_photo", { p_token: o.token, p_photo: photo }));
      ok(await m.from("reviews").update({ status: "approved" }).eq("order_id", o.id).select("id"));
      await put("review-photos-public", copy);
      ok(await service().from("reviews").update({ photo_public: copy, photo_w: 10, photo_h: 10 }).eq("order_id", o.id).select("id"));
      return { ...o, photo, copy };
    };
    const real = await withPhotos(), demo = await withPhotos();
    ok(await service().from("clients").update({ demo: true }).eq("id", demo.client_id).select("id"));

    // the photos a review still names are never swept
    expect(await swept("review-photos")).not.toContain(real.photo);
    expect(await swept("review-photos")).not.toContain(demo.photo);
    expect(await swept("review-photos-public")).not.toContain(demo.copy);

    const out = ok(await m.rpc("purge_demo")) as { review_photos: string[]; review_photos_public: string[] };
    expect(out.review_photos).toContain(demo.photo);
    expect(out.review_photos_public).toContain(demo.copy);
    expect(out.review_photos).not.toContain(real.photo);
    expect(out.review_photos_public).not.toContain(real.copy);

    // until the server deletes them, the sweep lists the demo's files; the real review's stay out
    expect(await swept("review-photos")).toContain(demo.photo);
    expect(await swept("review-photos-public")).toContain(demo.copy);
    expect(await swept("review-photos")).not.toContain(real.photo);
    expect(await swept("review-photos-public")).not.toContain(real.copy);

    // what the server does with the names (clearFiles): then no file in either bucket lacks its review
    ok(await service().storage.from("review-photos").remove(out.review_photos));
    ok(await service().storage.from("review-photos-public").remove(out.review_photos_public));
    expect(await swept("review-photos")).not.toContain(demo.photo);
    expect(await swept("review-photos-public")).not.toContain(demo.copy);
    expect((await service().storage.from("review-photos-public").download(demo.copy)).error).toBeTruthy();
    expect((await service().storage.from("review-photos-public").download(real.copy)).error).toBeNull();

    // the sweep is still the server's alone
    expect((await anon().rpc("orphan_files", { p_bucket: "review-photos" })).error).toBeTruthy();
    expect((await m.rpc("orphan_files", { p_bucket: "review-photos-public" })).error).toBeTruthy();

    await service().storage.from("review-photos").remove([real.photo]);
    await service().storage.from("review-photos-public").remove([real.copy]);
  });
});
