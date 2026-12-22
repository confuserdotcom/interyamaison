// Phase 9b: reviews. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/client-reviews.mjs http://localhost:3187 390 844
// A client whose order was delivered writes a review on their private link; the team sees it on
// the home page; staff only read it, the manager answers and publishes it; the site then shows it
// with the reply, and the client's page shows the reply and no longer lets them change it. An
// order with no review offers the staff a ready WhatsApp message asking for one.
// CON-387: the client adds a photo (stored cleaned, private until approved), the manager fixes a
// typo (the client's words are kept), the photo then shows on the home page and on the product's
// page with that product's rating, and an order waiting to be asked is listed in "Avis à demander".
import { supabaseStatus } from "../db/local-status.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { checker, open, sleep } from "./browser.mjs";
import { pickSend, sendLink } from "./record.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const staffDb = createClient(st.API_URL, st.ANON_KEY, opts);
const ok = ({ data, error }) => { if (error) throw error; return data; };
ok(await staffDb.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password }));
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();

/** a request, its quote accepted, the order delivered some days ago, and the client's link */
async function delivered(name, city, days = 6) {
  const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name, phone: phone(), lang: "fr", city, message: "Un miroir rond" } }))[0];
  const qn = ok(await staffDb.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Miroir rond 70", qty: 1, unit_c: 150000 }] }));
  const q = ok(await staffDb.from("quotes").select("id, version").eq("number", qn).single());
  ok(await staffDb.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const q2 = ok(await staffDb.from("quotes").select("id, version").eq("id", q.id).single());
  const on = ok(await staffDb.rpc("accept_quote", { p_id: q2.id, p_version: q2.version }));
  const o = ok(await svc.from("orders").select("id, number").eq("number", on).single());
  const link = ok(await svc.rpc("link_of_quote", { p_quote: q.id }));
  ok(await svc.from("deliveries").insert({ order_id: o.id, mode: "van", status: "delivered", out_at: daysAgo(days), delivered_at: daysAgo(days) }).select("id"));
  ok(await svc.from("orders").update({ status: "delivered" }).eq("id", o.id).select("id"));
  return { ...o, token: link.token };
}
const words = `Miroir parfait, pose soignée ${run}.`;
const typo = `Miroir parfiat, pose soignée ${run}.`;
const reply = `Merci beaucoup, à bientôt ${run} !`;
const reviewed = await delivered(`Nadia Alaoui ${run}`, "Berkane");
// past the week the ask waits (CON-387), so it is listed in "Avis à demander"
const silent = await delivered(`Karim Idrissi ${run}`, "Oujda", 9);
// the reviewed order holds a catalogue product, as a web order does
const product = ok(await svc.from("products").select("slug").eq("active", true).limit(1)).at(0)?.slug;
if (product) ok(await svc.from("order_items").update({ design: { slug: product } }).eq("order_id", reviewed.id).eq("kind", "item").select("id"));
// a phone photo: big, with the place it was taken and the phone's name in it
const photoFile = join(tmpdir(), `review-${run}.jpg`);
writeFileSync(photoFile, await sharp({ create: { width: 3200, height: 2400, channels: 3, background: "#b98a5e" } })
  .jpeg({ quality: 90 }).withExif({ IFD0: { Make: "PhoneCo", Model: "X1" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "34/1 41/1 0/1" } }).toBuffer());

const roomy = async (b, name) => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll(':is(main, [role=main]) button, :is(main, [role=main]) a.btn, :is(main, [role=main]) input:not([type=hidden]), :is(main, [role=main]) textarea')]
    .filter((e) => e.offsetParent && e.type !== 'radio').filter((e) => (((e.type === 'checkbox' || e.type === 'file') && e.closest('label')) || e).getBoundingClientRect().height < 44).map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};

// ---- the client writes the review on their page
const c = await open(w, h);
await c.go(`${base}/suivi/${reviewed.token}`);
check(await c.wait("!!document.querySelector('[data-track-review-form]')"), `${tag} client: the page asks for a review once delivered`);
check(!(await c.ev("document.querySelector('[data-track-review-send]').disabled === false")), `${tag} client: can't send without stars`);
await c.click('label:has([data-track-star="4"])');
check(await c.ev(`document.querySelector('[data-track-star="4"]').checked`), `${tag} client: a tap on the fourth star picks 4`);
const starH = await c.ev(`document.querySelector('label:has([data-track-star="4"])').getBoundingClientRect().height`);
check(starH >= 44, `${tag} client: each star is a 44px target (${Math.round(starH)}px)`);
await c.fill("[data-track-review-text]", typo);
{
  const { root } = await c.send("DOM.getDocument", { depth: 1 });
  const { nodeId } = await c.send("DOM.querySelector", { nodeId: root.nodeId, selector: "[data-track-review-file]" });
  await c.send("DOM.setFileInputFiles", { nodeId, files: [photoFile] });
}
check(await c.wait("document.querySelector('[data-track-review-preview]')?.naturalWidth > 0"), `${tag} client: the photo shows before sending`);
const sentSize = await c.ev("document.querySelector('[data-track-review-file]').files[0]?.size ?? 0");
check(sentSize > 0 && sentSize < 3.5 * 1024 * 1024, `${tag} client: the photo is shrunk in the browser before it goes (${Math.round(sentSize / 1024)} kB)`);
const pickH = await c.ev("document.querySelector('.track-photo-pick').getBoundingClientRect().height");
check(pickH >= 44, `${tag} client: the photo button is a 44px target (${Math.round(pickH)}px)`);
if (process.env.SHOTS) { await c.ev("document.querySelector('[data-track-review-form]').scrollIntoView({block:'start',behavior:'instant'})"); await sleep(300); await c.shot(`${process.env.SHOTS}/client-review-${w}.png`); }
await c.click("[data-track-review-publish]");
await c.click("[data-track-review-send]");
check(await c.wait("!!document.querySelector('[data-track-review-ok]')"), `${tag} client: thanked after sending`);
check(await c.ev(`document.querySelector('[data-track-review]')?.textContent.includes(${JSON.stringify(typo)})`), `${tag} client: sees their review on the page`);
check(await c.ev("document.querySelector('[data-track-review-photo]')?.dataset.trackReviewPhoto === 'kept' && !!document.querySelector('[data-track-review-photo-kept]')"), `${tag} client: the page says the photo is attached`);
const row = ok(await svc.from("reviews").select("id, stars, text, publish, status, author, city, photo, photo_public").eq("order_id", reviewed.id).single());
check(row.stars === 4 && row.text === typo && row.publish && row.status === "new" && row.author === "Nadia" && row.city === "Berkane", `${tag} client: stored as written, first name and city only (${JSON.stringify({ ...row, id: undefined })})`);
check(/^[0-9a-f-]{36}\.webp$/.test(row.photo ?? "") && !row.photo_public, `${tag} client: the photo is kept privately, nothing public yet`);
{
  const { data: blob } = await svc.storage.from("review-photos").download(row.photo);
  const meta = blob ? await sharp(Buffer.from(await blob.arrayBuffer())).metadata() : null;
  check(meta?.format === "webp" && !meta.exif && Math.max(meta.width, meta.height) <= 1600, `${tag} client: stored as WebP, 1600 px at most, no location or phone name (${meta?.format} ${meta?.width}x${meta?.height} exif=${!!meta?.exif})`);
  const anonDb = createClient(st.API_URL, st.ANON_KEY, opts);
  check(!!(await anonDb.storage.from("review-photos").download(row.photo)).error, `${tag} client: a stranger cannot read the private photo`);
}
await roomy(c, "client review");

// ---- staff read, can't decide; the order with no review offers a WhatsApp ask
const s = await open(w, h);
await s.go(`${base}/admin/login`);
await s.fill('input[name="email"]', team.staff.email);
await s.fill('input[name="password"]', team.staff.password);
await s.click("[data-login]");
await s.wait("location.pathname === '/admin'");
// Today streams in after the URL changes (loading.tsx): wait for the row, don't read once
check(await s.wait(`!!document.querySelector('[data-today-review="${reviewed.number}"]')`, 10000), `${tag} staff home: the new review is in "Avis à lire"`);
await s.go(`${base}/admin/reviews`);
check(await s.wait(`!!document.querySelector('[data-review="${reviewed.number}"]')`), `${tag} staff: reads the review`);
// lazy in the admin: bring it on screen first (on a phone it starts below the fold)
await s.ev(`document.querySelector('[data-review="${reviewed.number}"] [data-review-photo]')?.scrollIntoView({block:'center',behavior:'instant'})`);
check(await s.wait(`document.querySelector('[data-review="${reviewed.number}"] [data-review-photo] img')?.naturalWidth > 0`), `${tag} staff: sees the client's photo (a short signed link)`);
check(await s.ev(`!!document.querySelector('[data-review-ask="${silent.number}"]')`), `${tag} staff: the order delivered 9 days ago is in "Avis à demander"`);
check(!(await s.ev(`!!document.querySelector('[data-review-ask="${reviewed.number}"]')`)), `${tag} staff: a reviewed order is not`);
check(!(await s.ev("!!document.querySelector('[data-review-edit]')")), `${tag} staff: cannot correct the text`);
check(!(await s.ev("!!document.querySelector('[data-review-approve], [data-review-reply]')")), `${tag} staff: no publish or reply controls`);
// the sidebar on desk, the bottom bar on phone: whichever shows marks Clients
check(await s.ev(`[...document.querySelectorAll('nav [aria-current="page"]')].some((a) => a.getAttribute('href') === '/admin/clients')`), `${tag} staff: the menu shows reviews under Clients`);
await s.go(`${base}/admin/orders/${silent.number}`);
// the ask is the primary once everything is paid, else an entry of "Envoyer"
const primaryAsk = await s.ev(`!!document.querySelector('[data-next="review"]')`);
const ask = primaryAsk ? await s.ev(`document.querySelector('[data-next="review"]').href`) : await sendLink(s, "Demander un avis");
check(!!ask, `${tag} order: no review yet, "Demander un avis" is offered`);
const askText = decodeURIComponent(ask.split("text=")[1] ?? "");
check(ask.startsWith("https://wa.me/2126") && askText.includes(silent.number) && askText.includes(`/suivi/${silent.token}#avis`), `${tag} order: the message has the number and the review link`);
if (primaryAsk) await s.click('[data-next="review"]');
else await pickSend(s, "Demander un avis");
await sleep(1500);
const ev = ok(await svc.from("order_events").select("kind, body").eq("order_id", silent.id).eq("kind", "whatsapp"));
check(ev.some((e) => e.body === "Avis demandé sur WhatsApp"), `${tag} order: the ask is noted in the history`);
await s.go(`${base}/admin/orders/${silent.number}`);
check(await s.ev("/déjà demandé/.test(document.querySelector('[data-order-review]')?.textContent ?? '')"), `${tag} order: then says it was already asked`);
await s.go(`${base}/admin/reviews`);
check(await s.wait(`/Déjà demandé/.test(document.querySelector('[data-review-ask="${silent.number}"]')?.textContent ?? '')`), `${tag} staff: "Avis à demander" marks it as already asked`);
await s.go(`${base}/admin/orders/${reviewed.number}`);
check(await s.ev(`document.querySelector('[data-order-review]')?.dataset.orderReview === '4'`), `${tag} order: the reviewed order shows its 4 stars`);
await roomy(s, "order review card");
s.close();

// ---- the manager answers and publishes
const m = await open(w, h);
await m.go(`${base}/admin/login`);
await m.fill('input[name="email"]', team.manager.email);
await m.fill('input[name="password"]', team.manager.password);
await m.click("[data-login]");
await m.wait("!location.pathname.startsWith('/admin/login')");
await m.fill('input[name="code"]', await freshCode(team.manager.totpSecret));
await m.click("[data-verify]");
await m.wait("location.pathname === '/admin'");
await m.go(`${base}/admin/clients`);
await m.click("[data-reviews-link]");
await m.wait("location.pathname === '/admin/reviews'");
const card = `[data-review="${reviewed.number}"]`;
// wait, not read: the address changes while the route's loading skeleton is still on screen
check(await m.wait(`!!document.querySelector('${card} [data-review-approve]')`), `${tag} manager: can publish it (the client agreed)`);
// a typo: the manager corrects it, the client's own words stay visible to the team
await m.click(`${card} [data-review-edit] summary`);
await m.fill(`${card} [data-review-text]`, words);
await m.click(`${card} [data-review-text-save]`);
check(await m.wait(`/Correction enregistrée/.test(document.querySelector('${card}')?.textContent ?? '')`), `${tag} manager: the correction is saved`);
const fixed = ok(await svc.from("reviews").select("text, client_text").eq("id", row.id).single());
check(fixed.text === words && fixed.client_text === typo, `${tag} manager: the text is corrected, the client's words kept (${JSON.stringify(fixed)})`);
await m.go(`${base}/admin/reviews`);
check(await m.wait(`document.querySelector('${card} [data-review-client-text]')?.textContent.includes(${JSON.stringify(typo)})`), `${tag} manager: "Corrigé par l'atelier" shows what the client wrote`);
await m.fill(`${card} [data-review-reply]`, reply);
await m.click(`${card} [data-review-reply-save]`);
await m.wait(`/Réponse enregistrée/.test(document.querySelector('${card}')?.textContent ?? '')`);
check(ok(await svc.from("reviews").select("reply").eq("id", row.id).single()).reply === reply, `${tag} manager: the reply is saved`);
await m.click(`${card} [data-review-approve]`);
await m.wait(`!document.querySelector('${card}')`);
const live = ok(await svc.from("reviews").select("status, photo, photo_public").eq("id", row.id).single());
check(live.status === "approved", `${tag} manager: published`);
check(/^[0-9a-f-]{36}\.webp$/.test(live.photo_public ?? "") && live.photo_public !== live.photo, `${tag} manager: publishing made a public copy under another name`);
await m.go(`${base}/admin/reviews?tab=approved`);
check(await m.ev(`!!document.querySelector('${card} [data-review-live]')`), `${tag} manager: "Gardés" marks it as on the site`);
await roomy(m, "reviews page");
// each card reads top to bottom, nothing on top of anything else
const clash = await m.ev(`[...document.querySelectorAll('[data-review]')].flatMap((li)=>{
  const parts=[...li.children].map((e)=>e.getBoundingClientRect()).filter((r)=>r.height>0);
  return parts.slice(1).filter((r,i)=>r.top < parts[i].bottom - 1).map(()=>li.dataset.review);
})`);
check(clash.length === 0, `${tag} reviews page: card parts stack without overlap (${clash.join(", ")})`);
m.close();

// ---- the site shows it with the reply, before the reviews from elsewhere
const v = await open(w, h);
const own = `[...document.querySelectorAll('[data-quote="own"]')].find((f) => f.querySelector('blockquote')?.textContent === ${JSON.stringify(words)})`;
let seen = false;
for (let i = 0; i < 4 && !seen; i++) {
  await v.go(`${base}/fr`);
  seen = await v.ev(`!!${own}`);
}
check(seen, `${tag} site: the approved review is on the home page`);
const q = await v.ev(`(()=>{const f=${own};if(!f)return null;
  return {by:f.querySelector('figcaption').textContent, reply:f.querySelector('[data-quote-reply]')?.textContent, stars:f.querySelector('[data-quote-stars]')?.dataset.quoteStars,
    first:document.querySelector('[data-quote]')===f||document.querySelector('[data-quote]')?.dataset.quote==='own'}})()`);
check(q?.by.includes("Nadia") && q.by.includes("Berkane") && !q.by.includes("Alaoui") && q.stars === "4", `${tag} site: first name and city only, four stars (${q?.by})`);
check(q?.reply?.includes(reply) && /atelier/i.test(q.reply), `${tag} site: with the workshop's reply, said to be the workshop's (${q?.reply})`);
check(q?.first, `${tag} site: clients' own reviews come first`);
check(await v.ev(`/\\d+ avis/.test(document.querySelector('[data-own-reviews]')?.textContent ?? '')`), `${tag} site: the score line counts the clients' reviews`);
await v.ev(`(${own}).scrollIntoView({block:'center',behavior:'instant'})`);
check(!(await v.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} site: no sideways scroll`);
// the attribute, not currentSrc: a lazy picture off screen has not picked its source yet
const pic = decodeURIComponent(await v.ev(`(${own}).querySelector('.chat-photo img')?.getAttribute('src') ?? ''`));
check(pic.includes(live.photo_public) && !pic.includes(live.photo), `${tag} site: the review shows its photo, the public copy only`);
check(await v.wait(`(${own}).querySelector('.chat-photo img')?.naturalWidth > 0`), `${tag} site: the photo loads`);
for (const l of ["fr", "en"]) {
  if (!product) { check(false, `${tag} product page: no active product in the local database`); break; }
  await v.go(`${base}/${l}/produit/${product}`);
  const pr = await v.ev(`(()=>{const f=[...document.querySelectorAll('[data-review-own]')].find((x)=>x.querySelector('blockquote')?.textContent.includes(${JSON.stringify(words)}));
    const ld=[...document.querySelectorAll('script[type="application/ld+json"]')].map((s)=>JSON.parse(s.textContent)).find((j)=>j['@type']==='Product');
    return f ? {img:decodeURIComponent(f.querySelector('img')?.getAttribute('src') ?? ''), alt:f.querySelector('img')?.alt ?? '', rating:ld?.aggregateRating ?? null} : null})()`);
  check(!!pr, `${tag} product page ${l}: the client's review of this product is shown`);
  check(pr?.img.includes(live.photo_public) && pr.alt.length > 10, `${tag} product page ${l}: with its photo and a description of it (${pr?.alt})`);
  check(pr?.rating?.reviewCount >= 1 && Number(pr.rating.ratingValue) > 0, `${tag} product page ${l}: the JSON-LD rating counts this product's reviews (${JSON.stringify(pr?.rating)})`);
  check(!(await v.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} product page ${l}: no sideways scroll`);
  if (process.env.SHOTS) {
    await v.ev(`document.querySelector('[data-review-own]')?.scrollIntoView({block:'center',behavior:'instant'})`);
    await v.wait(`document.querySelector('[data-review-own] img')?.complete`);
    await sleep(1200);
    await v.shot(`${process.env.SHOTS}/product-review-${l}-${w}.png`);
  }
}
await v.go(`${base}/en`);
check(await v.wait(`!!${own}`), `${tag} site en: the approved review is on the English home page too`);
check(await v.ev(`/home/.test((${own}).querySelector('.chat-photo img')?.alt ?? '')`), `${tag} site en: its photo is described in English`);
await v.go(`${base}/fr`);
check(await v.ev(`document.querySelectorAll('[data-quote="google"]').length >= 1 && document.querySelectorAll('[data-quote="message"]').length >= 1`), `${tag} site: the Google review and the messages are still there`);
if (process.env.SHOTS) {
  await v.ev(`(${own}).scrollIntoView({block:'start',behavior:'instant'})`);
  await v.wait(`(${own}).querySelector('.chat-photo img')?.complete`);
  await sleep(1200);
  await v.shot(`${process.env.SHOTS}/home-review-${w}.png`);
}
v.close();

// ---- the client sees the reply, and can't change the review any more
await c.go(`${base}/suivi/${reviewed.token}`);
check(await c.ev(`document.querySelector('[data-track-review-reply]')?.textContent.includes(${JSON.stringify(reply)})`), `${tag} client: sees the workshop's reply`);
check(!(await c.ev("!!document.querySelector('[data-track-review-form]')")), `${tag} client: no form once the workshop decided`);
c.close();

// ---- hidden again: the public copy goes away (the private one stays for the team)
{
  const m2 = await open(w, h);
  await m2.go(`${base}/admin/login`);
  await m2.fill('input[name="email"]', team.manager.email);
  await m2.fill('input[name="password"]', team.manager.password);
  await m2.click("[data-login]");
  await m2.wait("!location.pathname.startsWith('/admin/login')");
  if (await m2.ev("!!document.querySelector('input[name=code]')")) {
    await m2.fill('input[name="code"]', await freshCode(team.manager.totpSecret));
    await m2.click("[data-verify]");
  }
  await m2.wait("location.pathname === '/admin'");
  await m2.go(`${base}/admin/reviews?tab=approved`);
  await m2.wait(`!!document.querySelector('${card} [data-review-hide]')`);
  await m2.click(`${card} [data-review-hide]`);
  await m2.wait(`!document.querySelector('${card}')`);
  const gone = ok(await svc.from("reviews").select("status, photo, photo_public").eq("id", row.id).single());
  check(gone.status === "hidden" && !gone.photo_public && !!gone.photo, `${tag} manager: hiding takes the public copy away (${JSON.stringify(gone)})`);
  const { data: files } = await svc.storage.from("review-photos-public").list("", { search: live.photo_public });
  check(!(files ?? []).some((f) => f.name === live.photo_public), `${tag} manager: the public file is deleted`);
  m2.close();
}

process.exit(done() ? 1 : 0);
