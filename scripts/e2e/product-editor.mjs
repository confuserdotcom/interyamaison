// CON-170: a product's sizes, finishes and options are edited as tables, and a price never changes unseen.
// CON-311: removing a choice a photo shows asks first: keep the photo and pick again, or remove it too.
// The coverage can be read by shot, and the whole page works by keyboard alone, with a visible cursor.
// Against a local build with a local database:
//   npm run e2e:product-editor   (or: npm run db:seed-users && node scripts/e2e/product-editor.mjs http://localhost:3112 1440 900)
// On Lune (sizes, finishes, an option and a rule): no pipe text is left; a new price is not saved until
// the dialog showing it before and after is confirmed; a price that is not a number is refused on its
// own row; "70x100" is written out in both languages; a ready-made studio option is added and stored
// with its studio setting; rules are built from pickers; a picture is added, told what it shows, moved
// and removed; leaving with unsaved changes asks first. Every control is big enough to tap,
// nothing scrolls sideways, and the page reads in English too. The product is put back as it was.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open, sleep } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const shots = process.env.SHOTS ?? "/tmp";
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

let rows = ok(await svc.from("products").select("id, slug, data"));
if (!rows.length) {
  await m.go(`${base}/admin/produits`);
  await m.wait("!!document.querySelector('[data-catalogue-empty]')", 15000);
  await m.click("[data-catalogue-empty] button");
  await m.wait("!!document.querySelector('[data-product]')", 15000);
  rows = ok(await svc.from("products").select("id, slug, data"));
}
const lune = rows.find((r) => r.data.options?.length && r.data.finishes?.length && r.data.config?.type === "mirror");
if (!lune) throw new Error("no mirror with finishes and options in the catalogue");
const stored = async () => ok(await svc.from("products").select("data").eq("id", lune.id).single()).data;

const bar = "!!document.querySelector('[data-product-save]')";
/** picks the option whose text is `text` in a select, as a person would */
const choose = (sel, text) => m.ev(`(() => { const s = document.querySelector(${JSON.stringify(sel)}); const o = [...s.options].find((x) => x.text === ${JSON.stringify(text)});
  if (!o) return false; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, o.value); s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
const firstSize = "[data-row-table=sizes] [data-row]:first-of-type";
const screen = async (name) => {
  check(!(await m.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await m.ev(`[...document.querySelectorAll("[data-product-editor] :is(button, input:not([type=hidden]):not([type=checkbox]):not([type=file]), select, summary, label:has(> input[type=checkbox]))")]
    .filter((e) => e.checkVisibility()).filter((e) => e.getBoundingClientRect().height < (innerWidth < 768 ? 44 : 32))
    .map((e) => (e.getAttribute("aria-label") || e.textContent || e.name || e.tagName).trim().slice(0, 30) + " " + Math.round(e.getBoundingClientRect().height) + "px")`);
  check(small.length === 0, `${tag} ${name}: every control is big enough to tap (${small.join(", ")})`);
};

try {
  await m.go(`${base}/admin/produits/${lune.slug}`);
  check(await m.wait("!!document.querySelector('[data-product-editor] [data-row-table=sizes]')", 15000), `${tag} the product page opens`);
  check(await m.ev("!document.querySelector('textarea[name=variants], textarea[name=finishes], textarea[name=options], textarea[name=materials]')"), `${tag} no pipe text left for sizes, finishes, options and materials`);
  check(await m.ev(`document.querySelectorAll('[data-row-table=sizes] [data-row]').length`) === lune.data.variants.length, `${tag} one row per size`);
  check(await m.ev(`document.querySelectorAll('[data-row-table=finishes] [data-row]').length`) === lune.data.finishes.length, `${tag} one row per finish`);
  check(await m.ev(`document.querySelectorAll('[data-option]').length`) === lune.data.options.length, `${tag} one block per option`);
  check(await m.ev(bar) === false, `${tag} nothing changed: no save bar`);
  const range = await m.ev("document.querySelector('[data-price-range]').textContent");
  check(/\d.*DH/.test(range), `${tag} the side panel says the client's price range ("${range}")`);
  await screen("page");
  await m.shot(`${shots}/con-170-page-${w}.png`);
  await m.ev("document.querySelector('[data-section=sizes]').scrollIntoView({ block: 'start' })");
  await m.shot(`${shots}/con-170-sizes-${w}.png`);

  // a new price waits for the dialog
  const was = lune.data.variants[0].price;
  await m.fill(`${firstSize} [data-size-price]`, String(was + 100));
  check(await m.wait(bar, 3000), `${tag} a change brings the save bar`);
  await m.click("[data-product-save]");
  check(await m.wait("!!document.querySelector('[data-price-changes]')", 10000), `${tag} a new price opens the before and after`);
  const table = await m.ev("document.querySelector('[data-price-changes] tbody').innerText");
  check(table.includes(was.toLocaleString("fr-FR")) && table.includes((was + 100).toLocaleString("fr-FR")), `${tag} the dialog shows the price before and after (${table.replace(/\s+/g, " ")})`);
  check((await stored()).variants[0].price === was, `${tag} nothing is stored before the yes`);
  await m.shot(`${shots}/con-170-confirm-${w}.png`);
  await m.click("[data-price-confirm]");
  check(await m.wait("!document.querySelector('[data-product-save]')", 10000), `${tag} saved: the bar goes`);
  check((await stored()).variants[0].price === was + 100, `${tag} the new price is stored`);

  // a price that is not a number is refused on its row
  await m.fill(`${firstSize} [data-size-price]`, "18,90");
  await m.click("[data-product-save]");
  check(await m.wait(`!!document.querySelector('${firstSize} [data-size-price][aria-invalid=true]')`, 5000), `${tag} a price like 18,90 is refused on its own row`);
  check(await m.ev("document.activeElement?.matches('[data-size-price]')"), `${tag} the cursor goes to the field to fix`);
  await m.click("[data-product-reset]");
  check(await m.wait(`document.querySelector('${firstSize} [data-size-price]').value === '${was + 100}' && !document.querySelector('[data-product-save]')`, 3000), `${tag} "Annuler" brings back what is saved`);

  // a size typed once is written out
  await m.click("[data-row-table=sizes] [data-row-add] button");
  check(await m.wait("document.activeElement?.matches('[data-size-fr]')", 3000), `${tag} a new size row takes the cursor`);
  await m.fill("[data-row-table=sizes] [data-row]:last-of-type [data-size-fr]", "70x100");
  await m.ev("document.activeElement.blur()");
  const added = await m.ev("[...document.querySelectorAll('[data-row-table=sizes] [data-row]:last-of-type input')].map((e) => e.value)");
  check(added[0] === "70 × 100 cm" && added[1] === "70 × 100 cm", `${tag} "70x100" is written "70 × 100 cm", in English too (${added.join(" | ")})`);
  await m.click("[data-row-table=sizes] [data-row]:last-of-type [data-row-remove]");
  check(await m.wait(`document.querySelectorAll('[data-row-table=sizes] [data-row]').length === ${lune.data.variants.length} && !document.querySelector('[data-product-save]')`, 3000), `${tag} removing it leaves nothing to save`);

  // a ready-made option from the studio
  await m.click("[data-add=option]");
  await m.click("[data-preset=bevel]");
  check(await m.wait("document.querySelectorAll('[data-option]').length === " + (lune.data.options.length + 1), 3000), `${tag} "Biseau" is added from the menu`);
  await m.click("[data-product-save]");
  const bevel = (await m.wait("!document.querySelector('[data-product-save]')", 10000)) && (await stored()).options?.find((g) => g.id === "bevel");
  check(bevel?.studio === "b" && bevel.values.map((v) => `${v.id}:${v.studio}`).join() === "no:null,yes:1", `${tag} it is stored with its studio setting, no price to confirm (${JSON.stringify(bevel)})`);

  // CON-170 part 2: rules are sentences built from pickers, checked as they are made
  const ruled = rows.find((r) => r.data.rules?.length && r.id !== lune.id);
  if (ruled) {
    await m.go(`${base}/admin/produits/${ruled.slug}`);
    await m.wait("!!document.querySelector('[data-rules-editor]')", 15000);
    check(await m.ev("!document.querySelector('textarea[name=rules]')"), `${tag} no rules text left`);
    check(await m.ev("document.querySelectorAll('[data-rule]').length") === ruled.data.rules.length, `${tag} one card per stored rule`);
    const r0 = ruled.data.rules[0], k0 = Object.keys(r0.if)[0];
    const named = k0 === "size" ? ruled.data.variants.find((v) => v.id === r0.if.size).label.fr : null;
    const card = await m.ev("[...document.querySelectorAll('[data-rule]:first-of-type select')].map((s) => s.selectedOptions[0]?.text).join(' | ')");
    check(!named || card.includes(named), `${tag} a stored rule reads with the product's names, not codes (${card})`);
    check(await m.ev("document.querySelector('[data-rule]:first-of-type [data-rule-fr]').value") === r0.why.fr, `${tag} and with its reason`);
    check(/\d+ combinaisons sur \d+/.test(await m.ev("document.querySelector('[data-rule-reach]')?.textContent ?? ''")), `${tag} each card says how many combinations it takes away`);
    check(!(await m.ev(bar)), `${tag} reading the rules back changes nothing: no save bar`);
    await m.go(`${base}/admin/produits/${lune.slug}`);
    await m.wait("!!document.querySelector('[data-rules-editor]')", 15000);
  }
  const before = await stored();
  const size0 = before.variants[0], opt = before.options[0];
  const cards = await m.ev("document.querySelectorAll('[data-rule]').length");
  await m.click("[data-add-rule]");
  check(await m.wait("document.activeElement?.matches('[data-rule] [data-pair-v]')", 3000), `${tag} a new rule takes the cursor at its first value`);
  const fresh = `[data-rule]:nth-of-type(${cards + 1})`;
  const whenOn = await m.ev(`document.querySelector('${fresh} [data-side=when] [data-pair-on]').selectedOptions[0].text`);
  const notOn = await m.ev(`document.querySelector('${fresh} [data-side=not] [data-pair-on]').selectedOptions[0].text`);
  check(whenOn === "Taille" && notOn === opt.label.fr, `${tag} it starts "Si Taille … Alors pas ${opt.label.fr}" (${whenOn}, ${notOn})`);
  // the opening choice forbidden: said at once, in words
  await choose(`${fresh} [data-side=when] [data-pair-v]`, size0.label.fr);
  await choose(`${fresh} [data-side=not] [data-pair-v]`, opt.values[0].label.fr);
  check(await m.wait("/ouverture/.test(document.querySelector('[data-rules-faults]')?.textContent ?? '')", 3000), `${tag} a rule that forbids the opening choice is said as it is made`);
  await m.ev("document.querySelector('[data-section=rules]').scrollIntoView({ block: 'start' })");
  await m.shot(`${shots}/con-170-rule-fault-${w}.png`);
  await choose(`${fresh} [data-side=not] [data-pair-v]`, opt.values[1].label.fr);
  check(await m.wait("!document.querySelector('[data-rules-faults]')", 3000), `${tag} picking another value clears it`);
  const reach = await m.ev(`document.querySelector('${fresh} [data-rule-reach]')?.textContent ?? ''`);
  check(/^Retire \d+ combinaisons sur \d+$/.test(reach), `${tag} the card says what it takes away ("${reach}")`);
  // no reason: refused on the field, the cursor sent there
  await m.click("[data-product-save]");
  check(await m.wait(`!!document.querySelector('${fresh} [data-rule-fr][aria-invalid=true]')`, 5000), `${tag} a rule with no reason is refused on its card`);
  check(await m.ev("document.activeElement?.matches('[data-rule-fr]')"), `${tag} the cursor goes to the reason`);
  await m.fill(`${fresh} [data-rule-fr]`, "Pas avec la première taille.");
  await m.ev("document.querySelector('[data-section=rules]').scrollIntoView({ block: 'start' })");
  await screen("rules");
  await m.shot(`${shots}/con-170-rules-${w}.png`);
  await m.click("[data-product-save]");
  check(await m.wait("!document.querySelector('[data-product-save]')", 10000), `${tag} the rule saves, with no price to confirm`);
  const kept = (await stored()).rules?.at(-1);
  // the database gives keys back in its own order: compare values, not text
  const same = (a, b) => isDeepStrictEqual(a, b);
  check(same(kept, { if: { size: size0.id }, not: { [opt.id]: [opt.values[1].id] }, why: { fr: "Pas avec la première taille.", en: "Pas avec la première taille." } }),
    `${tag} it is stored with the codes, English taken from French (${JSON.stringify(kept)})`);
  // removed, with Undo; saved back as it was
  await m.click(`${fresh} [data-rule-remove]`);
  check(await m.wait(`document.querySelectorAll('[data-rule]').length === ${cards}`, 3000), `${tag} a rule is removed`);
  await m.click("[data-product-save]");
  check(await m.wait("!document.querySelector('[data-product-save]')", 10000), `${tag} the removal saves`);
  check(same((await stored()).rules ?? [], before.rules ?? []), `${tag} the rules are back as they were`);

  // CON-170 part 3: each picture a card; what it shows picked from the product's own choices
  // as the page saved them above: an older picture's single finish is already written as what it shows
  const pics = (await stored()).images;
  const last = "[data-photo]:last-of-type";
  check(await m.ev("!document.querySelector('textarea[name=images], [data-codes]')"), `${tag} no photo text and no code list left`);
  check(await m.ev("document.querySelectorAll('[data-photo]').length") === pics.length, `${tag} one card per stored picture`);
  check(/Photo principale/.test(await m.ev("document.querySelector('[data-photo]').textContent")), `${tag} the first card says it is the main photo`);
  const covers = (before.finishes?.length ?? 0) > 1 || before.options.some((g) => g.looks !== false && g.values.length > 1);
  if (covers) check(/^\d+ sur \d+ ont leur propre photo/.test(await m.ev("document.querySelector('[data-coverage-count]')?.textContent ?? ''")), `${tag} the page says how many looks have their own photo`);
  // a picture added by its address, then told what it shows
  const fin = before.finishes.at(-1);
  await m.fill("[data-photo-url]", "nope.jpg");
  await m.click("[data-photo-url-add]");
  check(await m.wait("!!document.querySelector('[data-photo-url][aria-invalid=true]')", 3000), `${tag} an address that is not one is refused where it was typed`);
  await m.fill("[data-photo-url]", `${pics[0].src}${pics[0].src.includes("?") ? "&" : "?"}e2e=1`);
  await m.click("[data-photo-url-add]");
  check(await m.wait(`document.querySelectorAll('[data-photo]').length === ${pics.length + 1}`, 5000), `${tag} a pasted address adds a card`);
  check(await m.wait("document.activeElement?.matches('[data-photo]:last-of-type [data-photo-shot]')", 3000), `${tag} and the cursor goes to it`);
  await m.click(`${last} [data-add-show]`);
  check(await m.wait(`document.activeElement?.matches('${last} [data-pair-v]')`, 3000), `${tag} "a particular choice" starts on the finish and takes the cursor at its value`);
  check(await m.ev(`document.querySelector('${last} [data-pair-on]').selectedOptions[0].text`) === "Finition", `${tag} the finish comes first`);
  // a choice left without its value is refused on that card
  await m.click("[data-product-save]");
  check(await m.wait(`/Choisissez une valeur/.test(document.querySelector('${last} .field-error')?.textContent ?? '')`, 5000), `${tag} a choice with no value is refused on its card`);
  await choose(`${last} [data-pair-v]`, fin.label.fr);
  await m.ev("document.querySelector('[data-section=photos], [data-photos]').scrollIntoView({ block: 'start' })");
  await screen("photos");
  await m.shot(`${shots}/con-170-photos-${w}.png`);
  if (covers) {
    await m.ev("document.querySelector('[data-coverage]').scrollIntoView({ block: 'start' })");
    await m.shot(`${shots}/con-170-coverage-${w}.png`);
    // CON-311: the same coverage by shot, a column per shot
    const looks = await m.ev("document.querySelectorAll('[data-coverage] li[data-look]').length");
    await m.click("[data-coverage-view=shots]");
    check(await m.wait("!!document.querySelector('[data-shot-grid]')", 3000), `${tag} coverage: "Par prise de vue" shows the grid`);
    check(await m.ev("document.querySelectorAll('[data-shot-grid] tbody tr').length") === looks, `${tag} coverage: one line per look (${looks})`);
    check(await m.ev("['packshot','angle','macro','room','profile','scale'].every((s) => document.querySelector(`[data-shot-grid] td[data-shot=${s}]`))"), `${tag} coverage: a column for each shot`);
    check(await m.ev("!!document.querySelector('[data-shot-grid] td[data-cell=own] button img')"), `${tag} coverage: a look's own picture shows in its shot's column`);
    check(await m.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag} coverage: the grid scrolls in its own box, not the page`);
    check(await m.ev("document.querySelector('[data-shot-grid]').tabIndex === 0"), `${tag} coverage: the keyboard can reach the grid to scroll it`);
    await m.shot(`${shots}/con-311-shots-${w}.png`);
    await m.click("[data-coverage-view=looks]");
    check(await m.wait("!document.querySelector('[data-shot-grid]') && !!document.querySelector('[data-coverage] li[data-look]')", 3000), `${tag} coverage: and back to the list by look`);
  }
  await m.click("[data-product-save]");
  check(await m.wait("!document.querySelector('[data-product-save]')", 10000), `${tag} the picture saves`);
  const pasted = (await stored()).images.at(-1);
  check(same(pasted.shows, { finish: fin.id }) && pasted.alt.fr === before.name && pasted.w > 0, `${tag} it is stored with what it shows, by its code (${JSON.stringify(pasted)})`);
  // CON-311: removing the finish this picture names asks first, and "Annuler" puts everything back
  const finRow = `[...document.querySelectorAll('[data-row-table=finishes] [data-row]')].find((r) => r.querySelector('[data-choice-fr]')?.value === ${JSON.stringify(fin.label.fr)})`;
  const finCount = before.finishes.length;
  // the "Annuler" of this removal's own toast: older ones can still be in the list
  const undoToast = `[...document.querySelectorAll('.adm-toasts button')].find((b) => b.textContent.trim() === 'Annuler' && b.parentElement?.closest(':has(> button)')?.textContent.includes(${JSON.stringify(`${fin.label.fr} : retiré`)}))`;
  await m.ev(`${finRow}.querySelector('[data-row-remove]').click()`);
  check(await m.wait("!!document.querySelector('[data-prune]')", 3000), `${tag} removing a finish a photo shows asks what to do with the photo`);
  // the dialog rises into place in 150 ms: a click before it settles lands where it was
  await sleep(400);
  check(await m.ev(`document.querySelectorAll('[data-row-table=finishes] [data-row]').length`) === finCount, `${tag} and the finish is still there while it asks`);
  check(await m.ev("document.querySelector('[data-prune-keep]').checked"), `${tag} keeping the photo is the choice made first`);
  await m.click("[data-prune-confirm]");
  check(await m.wait(`document.querySelectorAll('[data-row-table=finishes] [data-row]').length === ${finCount - 1}`, 3000), `${tag} kept: the finish goes`);
  check(await m.ev(`document.querySelectorAll('[data-photo]').length`) === pics.length + 1, `${tag} kept: the photo stays`);
  check(await m.ev(`document.querySelector('${last} [data-pair-v]').value`) === "", `${tag} kept: the photo asks again what it shows`);
  // the first photo that showed it (Lune has others than the one pasted above)
  check(await m.wait("document.activeElement === [...document.querySelectorAll('[data-photo] [data-pair-v]')].find((x) => x.value === '')", 3000), `${tag} kept: and the cursor is on the first photo to tell again`);
  await m.ev(`${undoToast}?.click()`);
  check(await m.wait(`document.querySelectorAll('[data-row-table=finishes] [data-row]').length === ${finCount} && !!document.querySelector('${last} [data-pair-v]').value`, 3000), `${tag} kept: "Annuler" brings back the finish and what the photo showed`);
  // every photo that shows this finish goes with it, not only the one pasted above
  const named = await m.ev(`(() => { const k = ${finRow}.dataset.row; return [...document.querySelectorAll('[data-photo]')].filter((p) => [...p.querySelectorAll('[data-pair-v]')].some((x) => x.value === k)).length; })()`);
  await m.ev(`${finRow}.querySelector('[data-row-remove]').click()`);
  await m.wait("!!document.querySelector('[data-prune]')", 3000);
  await sleep(400);
  await m.click("[data-prune-drop]");
  await m.click("[data-prune-confirm]");
  check(await m.wait(`document.querySelectorAll('[data-row-table=finishes] [data-row]').length === ${finCount - 1} && document.querySelectorAll('[data-photo]').length === ${pics.length + 1 - named}`, 3000), `${tag} removed too: the finish and its ${named} photos go`);
  await m.ev(`${undoToast}?.click()`);
  check(await m.wait(`document.querySelectorAll('[data-row-table=finishes] [data-row]').length === ${finCount} && document.querySelectorAll('[data-photo]').length === ${pics.length + 1} && document.querySelector('${last} img')?.src.includes('e2e=1')`, 3000), `${tag} removed too: "Annuler" brings both back, the photo in its place`);
  check(await m.wait("!document.querySelector('[data-product-save]')", 3000), `${tag} and nothing is left to save`);

  // moved up: the cursor stays on the arrow; then put back with "Annuler"
  await m.click(`${last} [data-photo-up]`);
  check(await m.wait(`document.querySelector('[data-photo]:nth-last-of-type(2) img')?.src.includes('e2e=1')`, 3000), `${tag} a picture moves up`);
  check(await m.ev("document.activeElement?.matches('[data-photo-up], [data-photo-down]')"), `${tag} the cursor stays on the arrows`);
  await m.click("[data-product-reset]");
  // removed, saved back as it was
  await m.click(`${last} [data-photo-remove]`);
  check(await m.wait(`document.querySelectorAll('[data-photo]').length === ${pics.length}`, 3000), `${tag} a picture is removed`);
  // CON-354: its "retirée · Annuler" toast leaves "Enregistrer" free, even at the very end of the page,
  // where the save bar stops being pinned (on a phone it rested under the toasts and lost the press)
  await m.ev("scrollTo(0, document.documentElement.scrollHeight)");
  await sleep(400);
  const covered = await m.ev(`(() => { const r = document.querySelector('[data-product-save]').getBoundingClientRect();
    return [...document.querySelectorAll('.adm-toasts > *')].map((t) => t.getBoundingClientRect()).filter((q) => q.height && q.bottom > r.top && q.top < r.bottom && q.right > r.left && q.left < r.right)
      .map((q) => \`toast \${Math.round(q.top)}–\${Math.round(q.bottom)}, button \${Math.round(r.top)}–\${Math.round(r.bottom)}\`); })()`);
  check(!covered.length, `${tag} the toast leaves the save button free at the end of the page${covered.length ? ` (${covered.join("; ")})` : ""}`);
  await m.click("[data-product-save]");
  // a save goes to the server: on the shared runner it took over 10 s (CON-281)
  check(await m.wait("!document.querySelector('[data-product-save]')", 30000), `${tag} the removal saves`);
  check(same((await stored()).images, pics), `${tag} the pictures are back as they were`);

  // leaving with unsaved changes asks first
  await m.fill("input[name=name]", "Lune test");
  await m.click("[data-record-back]");
  check(await m.wait("!!document.querySelector('[data-leave-confirm]')", 3000), `${tag} leaving with unsaved changes asks first`);
  check(await m.ev("location.pathname").then((p) => p.endsWith(lune.slug)), `${tag} and stays on the page meanwhile`);
  await m.ev("[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Rester').click()");
  await m.ev("document.querySelector('[data-product-reset]').click()");
  await screen("after edits");

  // CON-311: the whole page by keyboard alone. From the top, Tab reaches every control in turn, each one
  // shows where the cursor is, and the cursor is never lost on the page itself, down to the last control.
  // a fresh load: Tab would otherwise go on from the last control used, not from the top
  await m.go(`${base}/admin/produits/${lune.slug}`);
  await m.wait("!!document.querySelector('[data-row-table=sizes]')", 15000);
  // every control that Tab should reach, in page order, marked so it can be told apart later
  const tabbable = await m.ev(`[...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
    .filter((e) => e.tabIndex >= 0 && !e.disabled && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert]')
      && !e.closest('details:not([open]) > :not(summary)'))
    .map((e, i) => { e.dataset.kb = i; return e.outerHTML.slice(0, 80); })`);
  const walk = [];
  for (let i = 0; i < tabbable.length + 5; i++) {
    await m.key("Tab");
    const at = await m.ev(`(() => { const e = document.activeElement; if (!e || e === document.body) return null;
      const r = e.getBoundingClientRect(), s = getComputedStyle(e);
      return { kb: e.dataset.kb, id: e.outerHTML.slice(0, 80), seen: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight,
        ring: (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none',
        where: e.closest('[data-row-table=sizes]') ? 'sizes' : e.closest('[data-row-table=finishes]') ? 'finishes' : e.closest('[data-photo]') ? 'photos' : e.closest('[data-coverage-view], [data-coverage]') ? 'coverage' : '' }; })()`);
    if (!at || (walk.length && at.id === walk[0].id)) break;
    walk.push(at);
  }
  const missed = tabbable.filter((_, i) => !walk.some((x) => x.kb === String(i)));
  check(!missed.length, `${tag} keyboard: Tab goes through the page without losing the cursor (${walk.length} stops, ${tabbable.length} controls${missed.length ? `; missed: ${missed.slice(0, 6).join(" | ")}; stopped after: ${walk.at(-1)?.id}` : ""})`);
  const unseen = walk.filter((x) => !x.seen), ringless = walk.filter((x) => !x.ring);
  check(!unseen.length, `${tag} keyboard: each control is scrolled into view when reached${unseen.length ? ` (${unseen.map((x) => x.id).join(" | ")})` : ""}`);
  check(!ringless.length, `${tag} keyboard: each control shows the cursor${ringless.length ? ` (${ringless.length + ": " + ringless.slice(0, 5).map((x) => x.id).join(" | ")})` : ""}`);
  const reached = new Set(walk.map((x) => x.where));
  check(["sizes", "finishes", "photos", "coverage"].every((k) => reached.has(k)), `${tag} keyboard: sizes, finishes, photos and coverage are all reached (${[...reached].filter(Boolean).join(", ")})`);

  // in English
  await m.ev("document.cookie = 'adm-lang=en; path=/'");
  await m.go(`${base}/admin/produits/${lune.slug}`);
  await m.wait("!!document.querySelector('[data-row-table=sizes]')", 15000);
  const words = await m.ev("document.querySelector('[data-product-editor]').innerText");
  check(/Sizes and prices/.test(words) && /Add a size/.test(words) && /Add a rule/.test(words) && /Main photo/.test(words) && !/Tailles et prix|Ajouter une taille|Ajouter une règle|Photo principale/.test(words), `${tag} the page reads in English`);
  await screen("english");
  await m.shot(`${shots}/con-170-en-${w}.png`);
} finally {
  await m.ev("document.cookie = 'adm-lang=; path=/; max-age=0'").catch(() => {});
  ok(await svc.from("products").update({ data: lune.data }).eq("id", lune.id).select("id"));
  m.close();
}

process.exit(done() ? 1 : 0);
