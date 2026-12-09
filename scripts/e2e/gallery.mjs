// Phase 11: "Our work". A delivered order's photo goes on the site only with the client's yes.
// The client answers on their link; the team publishes a photo with a caption; the site shows a
// cleaned copy (resized, no GPS or camera data); a later "no" takes it off at once, file and all.
// The team can also record the answer for the client, and take one photo off.
// Local build, local database:
//   npm run db:seed-users && node scripts/e2e/gallery.mjs http://localhost:3187 390 844
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { checker, open, sleep } from "./browser.mjs";
import { totp } from "./totp.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const st = JSON.parse((s => s.slice(s.indexOf("{")))(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" })));
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const anon = createClient(st.API_URL, st.ANON_KEY, opts);
const staffDb = createClient(st.API_URL, st.ANON_KEY, opts);
const ok = ({ data, error }) => { if (error) throw error; return data; };
ok(await staffDb.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password }));
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const publicUrl = (path) => `${st.API_URL}/storage/v1/object/public/gallery/${path}`;

// ---- a delivered order, its link, and a 2400 × 1800 photo carrying GPS and camera data
const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name: `Salma Bennani ${run}`, phone: phone(), lang: "fr", city: "Saïdia", message: "Un miroir arche" } }))[0];
const qn = ok(await staffDb.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Miroir arche 60", qty: 1, unit_c: 180000 }] }));
const q = ok(await staffDb.from("quotes").select("id, version").eq("number", qn).single());
ok(await staffDb.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
const q2 = ok(await staffDb.from("quotes").select("id, version").eq("id", q.id).single());
const on = ok(await staffDb.rpc("accept_quote", { p_id: q2.id, p_version: q2.version }));
const order = ok(await svc.from("orders").select("id, number").eq("number", on).single());
const { token } = ok(await svc.rpc("link_of_quote", { p_quote: q.id }));
ok(await svc.from("orders").update({ status: "delivered" }).eq("id", order.id).select("id"));

const jpeg = await sharp({ create: { width: 2400, height: 1800, channels: 3, background: "#b08a4f" } })
  .composite([{ input: await sharp({ create: { width: 1800, height: 1400, channels: 3, background: "#dde9ee" } }).png().toBuffer(), left: 300, top: 200 }])
  .withExif({ IFD0: { Make: "PhoneMaker", Model: "Secret 12" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "34/1 41/1 0/1", GPSLongitudeRef: "W", GPSLongitude: "1/1 54/1 0/1" } })
  .jpeg({ quality: 90 }).toBuffer();
check(!!(await sharp(jpeg).metadata()).exif, `${tag} setup: the original carries EXIF`);
const privatePath = `orders/${order.id}/${randomUUID()}.jpg`;
ok(await svc.storage.from("work").upload(privatePath, jpeg, { contentType: "image/jpeg" }));
const photo = ok(await svc.from("order_photos").insert({ order_id: order.id, path: privatePath }).select("id").single());

const screen = async (b, name, scope) => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(`${scope} button, ${scope} a.btn, ${scope} input:not([type=hidden])`)})]
    .filter((e) => e.offsetParent).filter((e) => e.getBoundingClientRect().height < 44).map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};
const login = async (who) => {
  const s = await open(w, h);
  await s.go(`${base}/admin/login`);
  await s.fill('input[name="email"]', who.email);
  await s.fill('input[name="password"]', who.password);
  await s.click("[data-login]");
  await s.wait("!location.pathname.startsWith('/admin/login')");
  if (who.totpSecret) {
    await s.fill('input[name="code"]', totp(who.totpSecret));
    await s.click("[data-verify]");
    await s.wait("location.pathname === '/admin'");
  }
  return s;
};
const onSite = async (b, lang) => {
  await b.go(`${base}/${lang}/realisations`);
  return b.ev(`[...document.querySelectorAll('.work-grid img')].map((i) => ({ src: i.currentSrc || i.src, alt: i.alt, w: i.naturalWidth, cap: i.closest('figure')?.querySelector('figcaption')?.textContent ?? null }))`);
};
const ours = (list, path) => list.find((x) => decodeURIComponent(x.src).includes(path));

let published = [];
try {
  // ---- nothing can be published before the client says yes
  const denied = await staffDb.rpc("publish_gallery_photo", { p_photo: photo.id, p_path: `${randomUUID()}.webp`, p_width: 10, p_height: 10, p_caption_fr: null, p_caption_en: null });
  check(denied.error?.message === "no_consent", `${tag} db: no publishing without a yes (${denied.error?.message})`);
  const anonTry = await anon.rpc("set_gallery_ok", { p_order: order.id, p_ok: true });
  check(!!anonTry.error, `${tag} db: a visitor can't record an answer`);
  check(((await anon.from("gallery_photos").select("id")).data ?? []).length === 0, `${tag} db: a visitor reads no gallery rows`);

  const m = await login(team.manager);
  await m.go(`${base}/admin/orders/${order.number}?tab=livraison`);
  check(await m.wait(`document.querySelector('[data-gallery]')?.dataset.gallery === "unasked"`), `${tag} order: the "Nos réalisations" card waits for the client`);
  check(!(await m.ev("!!document.querySelector('[data-gallery-pick]')")), `${tag} order: no photo to publish before a yes`);
  await screen(m, "gallery card (unasked)", "[data-gallery]");

  // ---- the client says yes on their link
  const c = await open(w, h);
  await c.go(`${base}/suivi/${token}`);
  check(await c.wait(`document.querySelector('[data-track-gallery-ok]')?.dataset.trackGalleryOk === "unasked"`), `${tag} client: the link asks about the site once delivered`);
  check(await c.ev(`/sans votre nom/i.test(document.querySelector('#photos-site').textContent)`), `${tag} client: the question says no name is shown`);
  await screen(c, "client question", "#photos-site");
  await c.click('[data-track-gallery="yes"]');
  check(await c.wait("!!document.querySelector('[data-track-gallery-thanks]')", 10000), `${tag} client: thanked`);
  check(await c.ev(`document.querySelector('[data-track-gallery="yes"]').getAttribute('aria-pressed') === "true"`), `${tag} client: "yes" shows pressed`);
  const o1 = ok(await svc.from("orders").select("gallery_ok, gallery_ok_by, gallery_ok_at").eq("id", order.id).single());
  check(o1.gallery_ok === true && o1.gallery_ok_by === "client" && !!o1.gallery_ok_at, `${tag} db: stored as the client's yes`);

  // ---- the team publishes the photo with a caption
  await m.go(`${base}/admin/orders/${order.number}?tab=livraison`);
  check(await m.wait(`document.querySelector('[data-gallery]')?.dataset.gallery === "yes"`), `${tag} order: the card shows the yes`);
  check(await m.ev(`/sur son lien de suivi/.test(document.querySelector('[data-gallery-answer]').textContent)`), `${tag} order: says the client answered on the link`);
  await m.tab("historique");
  check(await m.wait(`[...document.querySelectorAll('[data-event]')].some((e) => /a accepté que les photos/.test(e.textContent))`), `${tag} order: the history notes the yes`);
  await m.tab("livraison");
  await m.click("[data-gallery-pick]");
  await m.fill("[data-gallery-fr]", `Miroir arche, laiton ${run}`);
  await screen(m, "gallery form", "[data-gallery]");
  await m.click("[data-gallery-publish]");
  check(await m.wait(`!!document.querySelector('[data-gallery-photo="live"]')`, 20000), `${tag} order: the photo is on the site`);
  const row = ok(await svc.from("gallery_photos").select("path, width, height, caption_fr, caption_en").eq("photo_id", photo.id).single());
  published.push(row.path);
  check(row.caption_fr === `Miroir arche, laiton ${run}` && row.caption_en === null && row.width === 1600 && row.height === 1200, `${tag} db: the copy is 1600 × 1200 with its caption (${row.width}×${row.height})`);
  const res = await fetch(publicUrl(row.path));
  const copy = Buffer.from(await res.arrayBuffer());
  const meta = await sharp(copy).metadata();
  check(res.status === 200 && meta.format === "webp", `${tag} storage: the public copy is a webp (${res.status} ${meta.format})`);
  check(!meta.exif && !copy.includes("Secret 12") && !copy.includes("PhoneMaker"), `${tag} storage: no GPS or camera data in the copy`);
  check((await fetch(`${st.API_URL}/storage/v1/object/public/work/${privatePath}`)).status >= 400, `${tag} storage: the original stays private`);

  // ---- the site shows it, in both languages, no names
  const v = await open(w, h);
  const fr = await onSite(v, "fr");
  const mine = ours(fr, row.path);
  check(!!mine && mine.cap === `Miroir arche, laiton ${run}` && mine.alt === mine.cap, `${tag} site fr: the photo with its caption (${JSON.stringify(mine)})`);
  check(!(await v.ev(`document.body.textContent.includes(${JSON.stringify(`Salma Bennani ${run}`)}) || document.body.textContent.includes(${JSON.stringify(order.number)})`)), `${tag} site: no client name, no order number`);
  check(!(await v.ev(`document.querySelector('meta[name=robots]')?.content.includes('noindex') ?? false`)), `${tag} site: indexable once a photo is up`);
  check(await v.wait("(() => { const i = document.querySelector('.work-grid img'); return !!i && i.complete && i.naturalWidth > 0; })()", 10000), `${tag} site: the image loads`);
  await screen(v, "site page", "main");
  if (process.env.SHOTS) await v.shot(`${process.env.SHOTS}/realisations-${w}.png`, { full: true });
  const en = ours(await onSite(v, "en"), row.path);
  check(!!en && en.cap === `Miroir arche, laiton ${run}`, `${tag} site en: falls back to the French caption`);
  check(await v.ev(`[...document.querySelectorAll('footer a')].some((a) => a.getAttribute('href') === '/en/realisations')`), `${tag} site: the footer links "Our work"`);

  // ---- the client changes their mind: everything comes off at once
  await c.go(`${base}/suivi/${token}`);
  await c.wait("!!document.querySelector('[data-track-gallery-form]')");
  await c.click('[data-track-gallery="no"]');
  check(await c.wait(`document.querySelector('[data-track-gallery-ok]')?.dataset.trackGalleryOk === "no"`, 10000), `${tag} client: the page shows the no`);
  check((await svc.from("gallery_photos").select("id").eq("order_id", order.id)).data?.length === 0, `${tag} db: the rows are gone`);
  check((await fetch(publicUrl(row.path))).status >= 400, `${tag} storage: the public file is gone`);
  check(!ours(await onSite(v, "fr"), row.path), `${tag} site: the photo is off the page at once`);
  published = [];
  await m.go(`${base}/admin/orders/${order.number}?tab=livraison`);
  check(await m.wait(`document.querySelector('[data-gallery]')?.dataset.gallery === "no"`), `${tag} order: the card shows the no`);
  await m.tab("historique");
  check(await m.wait(`[...document.querySelectorAll('[data-event]')].some((e) => /a refusé que les photos.*\\(1 photo retirée\\)/.test(e.textContent))`), `${tag} order: the history notes the no and the photo taken off`);
  await m.tab("livraison");

  // ---- the team records a yes for the client, publishes, then takes the photo off
  await m.click('[data-gallery-ok="yes"]');
  check(await m.wait(`document.querySelector('[data-gallery]')?.dataset.gallery === "yes"`, 10000), `${tag} order: the team records a yes`);
  check(await m.ev(`/noté par l'équipe/.test(document.querySelector('[data-gallery-answer]').textContent)`), `${tag} order: says the team recorded it`);
  await m.click("[data-gallery-pick]");
  await m.click("[data-gallery-publish]");
  check(await m.wait(`!!document.querySelector('[data-gallery-photo="live"]')`, 20000), `${tag} order: published again, no caption`);
  const row2 = ok(await svc.from("gallery_photos").select("path").eq("photo_id", photo.id).single());
  published.push(row2.path);
  const again = ours(await onSite(v, "fr"), row2.path);
  check(!!again && again.cap === null && again.alt.length > 10, `${tag} site: no caption, a plain alt text (${again?.alt})`);
  await m.click("[data-gallery-unpublish]");
  check(await m.wait(`!document.querySelector('[data-gallery-photo="live"]')`, 10000), `${tag} order: "Retirer du site" takes it off`);
  check((await fetch(publicUrl(row2.path))).status >= 400, `${tag} storage: its file is gone`);
  published = [];
  await screen(m, "gallery card", "[data-gallery]");
  m.close(); c.close(); v.close();
} finally {
  // nothing of this run stays public
  await svc.from("gallery_photos").delete().eq("order_id", order.id);
  if (published.length) await svc.storage.from("gallery").remove(published);
  await svc.from("orders").update({ gallery_ok: null, gallery_ok_at: null, gallery_ok_by: null }).eq("id", order.id);
}
await sleep(100);
process.exit(done() ? 1 : 0);
