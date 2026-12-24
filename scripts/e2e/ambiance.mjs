// Ambiance pictures on product pages (CON-453): a manager publishes one proposed picture, and the
// product page shows it after every picture it had, captioned « Images d'ambiance », never « IA ».
// Puts the product back as it was. Local database only.
//   npm run db:seed-users && node scripts/e2e/ambiance.mjs http://localhost:3112 390 844 [shots-folder]
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open, sleep } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900", shots] = process.argv.slice(2);
const w = +W, h = +H, tag = `${w}px`, slug = "tableau-pivoine";
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };

const m = await open(w, h);
await m.go(`${base}/admin/login`);
await m.fill('input[name="email"]', team.manager.email);
await m.fill('input[name="password"]', team.manager.password);
await m.click("[data-login]");
await m.wait("!location.pathname.startsWith('/admin/login')", 30000);
if (team.manager.totpSecret) {
  await m.fill('input[name="code"]', await freshCode(team.manager.totpSecret));
  await m.click("[data-verify]");
  await m.wait("location.pathname === '/admin'", 30000);
}
// a fresh database has no product yet: the admin copies the site's own in, as an owner would
if (!ok(await svc.from("products").select("slug").eq("slug", slug)).length) {
  await m.go(`${base}/admin/produits`);
  await m.wait("!!document.querySelector('[data-catalogue-empty] button')", 15000);
  await m.click("[data-catalogue-empty] button");
  await m.wait("!!document.querySelector('[data-product]')", 15000);
}
const before = ok(await svc.from("products").select("data").eq("slug", slug).single()).data;
const bytes = readFileSync(new URL("../../public/ambiance/salon-avant.webp", import.meta.url));
const sha256 = createHash("sha256").update(bytes).digest("hex");
const file = `${slug}/room-${sha256.slice(0, 12)}.webp`;
const url = `${st.API_URL}/storage/v1/object/public/products/${file}`;
ok(await svc.storage.from("products").upload(file, bytes, { contentType: "image/webp", upsert: true }));
ok(await svc.from("products").update({ data: { ...before, proposed: [{ src: url, shot: "room", shows: {}, source: "ambiance", sha256, bytes: bytes.byteLength, w: 1024, h: 1024, from: "e2e 1", at: new Date().toISOString() }] } }).eq("slug", slug));

try {
  const card = `[...document.querySelectorAll('figure.sheet-card')].find((f) => f.querySelector('img')?.getAttribute('src') === ${JSON.stringify(url)})`;
  await m.go(`${base}/admin/produits/studio?vue=planche`);
  check(await m.wait(`!!(${card})`, 30000), `${tag} the picture waits for approval`);
  check(ok(await svc.from("products").select("data").eq("slug", slug).single()).data.images.length === before.images.length, `${tag} nothing is on the product before that`);
  await m.ev(`(${card}).querySelector('button:first-of-type').click()`);
  check(await m.wait(`(${card})?.querySelector('[role=status]')?.textContent.includes('Photo publiée')`, 30000), `${tag} Publier puts it on the product`);
  const images = ok(await svc.from("products").select("data").eq("slug", slug).single()).data.images;
  check(images.length === before.images.length + 1 && images.at(-1).src === url && images.at(-1).source === "ambiance", `${tag} last, after the ${before.images.length} pictures it had`);

  for (const [lang, caption, alt] of [["fr", /^Images d’ambiance/, /\(image d’ambiance\)$/], ["en", /^Ambiance pictures/, /\(ambiance picture\)$/]]) {
    let read;
    // the shop pages are cached: the new picture shows within a few reloads
    for (let i = 0; i < 8; i++) {
      await m.go(`${base}/${lang}/produit/${slug}`, { wait: 1500 });
      read = await m.ev(`JSON.stringify({ alts: [...document.querySelectorAll(".gal-track img")].map((i) => i.alt), caption: document.querySelector(".gal-caption[data-label]")?.textContent ?? "", wide: document.documentElement.scrollWidth > innerWidth })`).then(JSON.parse);
      if (alt.test(read.alts.at(-1) ?? "")) break;
      await sleep(1500);
    }
    check(alt.test(read.alts.at(-1) ?? "") && !alt.test(read.alts[0]), `${tag} ${lang}: it comes last in the gallery (${read.alts.at(-1)})`);
    check(caption.test(read.caption) && !/\bIA\b|\bAI\b/.test(read.caption), `${tag} ${lang}: the caption (${read.caption})`);
    check(!read.wide, `${tag} ${lang}: nothing widens the page`);
    if (shots) await m.shot(`${shots}/ambiance-${lang}-${w}.png`, { full: false });
  }
} finally {
  ok(await svc.from("products").update({ data: before }).eq("slug", slug));
  ok(await svc.storage.from("products").remove([file]));
  m.close();
}
process.exit(done() ? 1 : 0);
