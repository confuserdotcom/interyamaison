// A price asked for a design made in the studio (CON-21), and its versions (CON-215), with real
// clicks, against a local build and the local database:
//   npm run db:seed-users && node scripts/e2e/design-quote.mjs http://localhost:3112 1440 900
// A client designs a neon and a mirror on one wall, saves it, asks for a price, then changes it and
// saves again. The team sees the wall as it was when asked, both versions with the sent one marked,
// and a quote starts with one line per piece, words and sizes filled in, prices left to set.
// French on a desktop, English on a phone.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open, sleep, underIcons } from "./browser.mjs";
import { formState } from "./formState.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = +W, h = +H, tag = `${w}px`, en = w < 700, lang = en ? "en" : "fr";
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const st = await supabaseStatus();
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(st.API_URL ?? "")) throw new Error("design-quote e2e runs against the local database only");
const db = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const phone = `06${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;

const mirror = "s=round&w=70&f=silver&t=regular&g=clear&l=none&k=warm&m=wall&x=-60&y=120";
const wall = `type=neon&text=Interya&font=script&color=warm&w=90&backing=clear&r=salon&c=sage&x=80&y=160&more=${encodeURIComponent(mirror)}`;
/** the address once it has stopped changing */
const address = async (b) => {
  for (let last = "", i = 0; i < 40; i++) {
    const s = await b.ev("location.search");
    if (s && s === last) return s;
    last = s; await sleep(500);
  }
};
const button = (label) => `[...document.querySelectorAll('.studio-actions button, .studio-actions a')].find((e) => e.textContent.trim() === ${JSON.stringify(label)})`;

// ---- the client
const b = await open(w, h);
await b.go(`${base}/${lang}/configurateur?${wall}`);
check(await b.wait("+document.querySelector('[data-wall-pieces]')?.dataset.wallPieces === 2", 20000), `${tag} studio: two pieces on the wall`);
const asked = await address(b);
await b.click(".studio-save > button");
check(await b.wait("!!document.querySelector('[data-design-link]')?.value", 15000), `${tag} studio: the design is saved`);
const token = (await b.ev("document.querySelector('[data-design-link]').value")).split("/").pop();
await sleep(2600); // past MIN_OPEN_MS: a request sent at once is taken for a robot's
const cta = en ? "Request a quote for these pieces" : "Demander un devis pour ces pièces";
check(await b.ev(`!!${button(cta)}`), `${tag} studio: a price can be asked for a wall of several pieces, a neon in hand`);
await b.ev(`${button(cta)}.focus()`);
await b.key("Enter");
check(await b.wait("document.activeElement?.name === 'name'", 5000), `${tag} studio: by keyboard, the fields open and focus goes to the name`);
check((await b.ev("document.querySelector('.studio-request h2').textContent")) === (en ? "Get a price for this design" : "Recevoir un prix pour cette composition"), `${tag} studio: the form speaks of the design, not of a mirror`);
const hidden = await underIcons(b, ".studio-request");
check(hidden.length === 0, `${tag} studio: what is typed stays clear of the icons (${hidden.join(", ")})`);
await b.fill('.studio-request input[name="name"]', `Devis ${w}`);
await b.fill('.studio-request input[name="phone"]', phone);
await b.tick('.studio-request input[name="consent"]', { block: "end" });
if (en) {
  const small = await b.ev("[...document.querySelectorAll('.studio-request button, .studio-request input:not([type=checkbox]), .studio-request textarea')].filter((e) => e.getBoundingClientRect().height < 44).length");
  check(small === 0, `${tag} studio: the form's controls are 44 px or more`);
}
check(await b.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag} studio: no sideways scroll`);
await b.click("[data-request]", { block: "end" });
const sent = await b.wait("!!document.querySelector('[data-request-sent]')", 15000);
check(sent, `${tag} studio: the request is sent`);
if (!sent) console.log(`  the form shows: ${await formState(b, ".studio-panel")}`);
check(await b.ev("document.querySelector('[data-request-sent]').getAttribute('role') === 'status'"), `${tag} studio: and announced`);
const number = await b.ev("document.querySelector('[data-request-sent]').dataset.requestSent");
// the client goes on: another lettering, saved over the same link
await b.ev("document.querySelector('input[name=font]:not(:checked)').click()");
await address(b);
await b.ev("document.querySelector('.studio-save > button').click()");
const { data: design } = await db.from("designs").select("id").eq("token", token).single();
let rows = [];
for (let i = 0; i < 20 && rows.length < 2; i++) { await sleep(500); rows = (await db.from("design_versions").select("version").eq("design_id", design.id)).data; }
check(rows.length === 2, `${tag} studio: saving again keeps both versions (${rows.length})`);
check(b.errors.length === 0, `${tag} studio: no console errors ${JSON.stringify(b.errors.slice(0, 2))}`);
b.close();

const { data: r } = await db.from("requests").select("id, design_id, design_version").eq("number", number).single();
check(r.design_id === design.id && r.design_version === 1, `${tag} request: it points at the saved design, as it was when asked`);

// ---- the team
const a = await open(w, h);
await a.go(`${base}/admin/login`);
check(await a.wait(`!!document.querySelector('input[name="email"]')`, 15000), `${tag} admin: the sign-in form shows`);
await a.fill('input[name="email"]', team.staff.email);
await a.fill('input[name="password"]', team.staff.password);
await a.click("[data-login]");
check(await a.wait("!location.pathname.startsWith('/admin/login')", 15000), `${tag} admin: staff signs in`);
await a.go(`${base}/admin/requests/${number}`);
check(await a.wait("document.querySelector('[data-request-design]')?.dataset.requestDesign === '2'", 15000), `${tag} request: both pieces are shown`);
const card = await a.ev("document.querySelector('[data-request-design]').innerText");
check(/Interya/.test(card) && /70 cm/.test(card) && /90 ×/.test(card), `${tag} request: with their words and sizes`);
check(await a.ev("!!document.querySelector('[data-request-design] .design-pic path') && !document.querySelector('canvas')"), `${tag} request: the mirror is drawn, without 3D`);
check((await a.ev("[...document.querySelectorAll('[data-design-version]')].map((e) => e.dataset.designVersion).join()")) === "2,1", `${tag} request: the versions are listed, newest first`);
check(await a.ev("!!document.querySelector('[data-design-version=\"1\"] .pill') && !document.querySelector('[data-design-version=\"2\"] .pill')"), `${tag} request: the one sent is marked`);
check(await a.ev("!!document.querySelector('[data-design-versions] .help')"), `${tag} request: it says the client changed the design since`);
check(await a.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag} request: no sideways scroll`);
if (en) {
  const small = await a.ev("[...document.querySelectorAll('[data-request-design] a')].filter((e) => e.getBoundingClientRect().height < 44).length");
  check(small === 0, `${tag} request: its links are 44 px or more (${small} too small)`);
}
if (process.env.SHOTS) await a.shot(`${process.env.SHOTS}/design-quote-request-${w}.png`, { full: true });
const opens = async (sel) => {
  const q = await a.ev(`new URL(document.querySelector(${JSON.stringify(sel)}).href).search`);
  const v = await open(w, h);
  await v.go(`${base}/${lang}/configurateur${q}`);
  const s = await address(v);
  v.close();
  return s;
};
check((await opens("[data-request-design] [data-open-3d]")) === asked, `${tag} request: "Ouvrir en 3D" opens the wall as it was asked`);
check((await opens('[data-design-version="1"] a')) === asked, `${tag} request: version 1 is that same wall`);
check((await opens('[data-design-version="2"] a')) !== asked, `${tag} request: version 2 is the changed one`);

await a.click("[data-new-quote]");
check(await a.wait("location.pathname.startsWith('/admin/quotes/') && !!document.querySelector('[data-line=\"2\"]')", 15000), `${tag} quote: starts with one line per piece`);
const label = (n) => a.ev(`document.querySelector('[data-line="${n}"] input[name="label"]').value`);
check((await label(1)) === "Néon sur mesure" && (await label(2)) === "Miroir sur mesure, forme ronde", `${tag} quote: each line names its piece`);
check(await a.ev("[...document.querySelectorAll('[data-line] input[name=\"price\"]')].every((e) => e.value === '')"), `${tag} quote: the prices are left to set`);
const { data: lines } = await db.from("quote_lines").select("detail, design, unit_c, quotes!inner(request_id)").eq("quotes.request_id", r.id).order("position");
check(lines.length === 2 && /90 × \d+ cm/.test(lines[0].detail) && /70 cm/.test(lines[1].detail), `${tag} quote: the sizes are in the details`);
check(lines.every((l) => l.unit_c === 0 && l.design.design.items.length === 2), `${tag} quote: each line keeps the whole wall`);
// what the team types is saved without losing the design
await a.fill('[data-line="1"] input[name="price"]', "1 800");
check(await a.wait("document.querySelector('[data-draft]')?.dataset.draft === 'saved'", 15000), `${tag} quote: a price saves itself`);
const { data: priced } = await db.from("quote_lines").select("design, unit_c, quotes!inner(request_id)").eq("quotes.request_id", r.id).order("position");
check(priced[0].unit_c === 180000 && priced[0].design?.design?.items.length === 2, `${tag} quote: and the design stays on the line`);
check(a.errors.length === 0, `${tag} admin: no console errors ${JSON.stringify(a.errors.slice(0, 2))}`);
a.close();
process.exit(done() ? 1 : 0);
