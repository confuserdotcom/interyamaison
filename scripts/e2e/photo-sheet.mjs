// The contact sheet (ADR 0013), through the catalogue.approve_photo and catalogue.reject_photo
// commands (CON-351): a manager publishes a proposed picture on its product, then removes it,
// which takes it off the product and deletes the file. Local database only.
//   npm run db:seed-users && node scripts/e2e/photo-sheet.mjs http://localhost:3112 390 844
import { supabaseStatus } from "../db/local-status.mjs";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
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
await m.wait("!location.pathname.startsWith('/admin/login')");
if (team.manager.totpSecret) {
  await m.fill('input[name="code"]', await freshCode(team.manager.totpSecret));
  await m.click("[data-verify]");
  await m.wait("location.pathname === '/admin'");
}

// a product in the database, and a picture the photo script would have put in its folder
let [product] = ok(await svc.from("products").select("slug, data").order("position").limit(1));
if (!product) {
  await m.go(`${base}/admin/produits`);
  await m.wait("!!document.querySelector('[data-catalogue-empty] button')", 15000);
  await m.click("[data-catalogue-empty] button");
  await m.wait("!!document.querySelector('[data-product]')", 15000);
  [product] = ok(await svc.from("products").select("slug, data").order("position").limit(1));
}
const slug = product.slug;
const file = `${slug}/scale.jpg`;
const url = `${st.API_URL}/storage/v1/object/public/products/${file}`;
const imagesBefore = product.data.images;
ok(await svc.storage.from("products").upload(file, readFileSync(new URL("../../public/photos/bain-rond-led.jpg", import.meta.url)), { contentType: "image/jpeg", upsert: true }));

const card = `[...document.querySelectorAll('figure.sheet-card')].find((f) => f.querySelector('img')?.getAttribute('src') === ${JSON.stringify(url)})`;
const press = (label) => m.ev(`(${card})?.querySelector('button:${label === "Publier" ? "first-of-type" : "last-of-type"}').click()`);
const status = () => m.ev(`(${card})?.querySelector('[role=status]')?.textContent ?? ""`);
const stored = async () => ok(await svc.from("products").select("data").eq("slug", slug).single()).data.images;

try {
  await m.go(`${base}/admin/produits/studio?vue=planche`);
  check(await m.wait(`!!(${card})`, 15000), `${tag} the sheet shows the proposed picture`);
  check(!(await m.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} no sideways scroll`);

  await press("Publier");
  check(await m.wait(`(${card})?.querySelector('[role=status]')?.textContent.includes('Photo publiée')`, 15000), `${tag} Publier says the photo is on the product (${await status()})`);
  check((await stored()).some((i) => i.src === url && i.shot === "scale"), `${tag} the picture is stored on the product, as a scale shot`);

  await press("Retirer");
  // the file is gone, so the page, refreshed, no longer shows its card
  check(await m.wait(`!(${card})`, 15000), `${tag} Retirer takes the picture off the sheet (${await status()})`);
  check(!(await stored()).some((i) => i.src === url), `${tag} the picture is off the product`);
  const left = ok(await svc.storage.from("products").list(slug, { search: "scale.jpg" }));
  check(!left.some((f) => f.name === "scale.jpg"), `${tag} the file is deleted`);
  check(m.errors.length === 0, `${tag} no console errors (${m.errors.slice(0, 2).join(" | ")})`);
} finally {
  // leave the product and its folder as they were
  ok(await svc.from("products").update({ data: { ...(ok(await svc.from("products").select("data").eq("slug", slug).single()).data), images: imagesBefore } }).eq("slug", slug).select("slug"));
  await svc.storage.from("products").remove([file]);
}
m.close();

process.exit(done() ? 1 : 0);
