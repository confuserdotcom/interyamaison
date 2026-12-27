// The checkout (CON-225): field errors that wait for the client, the card step that says only
// what is true, the help next to the send button, the phone's bottom bar, a returning client
// who finds their details on this device and can clear them with "Not you?", and an order whose
// answer is lost on the way, sent again, stored once (CON-393).
// usage: node scripts/e2e/checkout.mjs http://localhost:3112 1440 900 [fr|en]
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { open, sleep, checker } from "./browser.mjs";

const [base = "http://localhost:3112", w = "1440", h = "900", lang = "fr"] = process.argv.slice(2);
const phone = +w <= 900;
const tag = `${w} ${lang}`;
// any way to pay but card, so no order here ever leaves for CMI
const other = "input[name=payment]:not([value=card]):not(:disabled)";
const b = await open(+w, +h);
const { check, done } = checker();
// each run places two orders and the shop takes five an hour from one address: a run of its own
// address keeps three runs in a row (and a re-run) under the limit, as three clients would be
const ip = `10.${(Math.random() * 255) | 0}.${(Math.random() * 255) | 0}.${(Math.random() * 255) | 0}`;
await b.send("Network.enable");
await b.send("Network.setExtraHTTPHeaders", { headers: { "x-forwarded-for": ip } });
const visible = (s) => b.ev(`(() => { const e = document.querySelector(${JSON.stringify(s)}); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; })()`);
const text = (s) => b.ev(`document.querySelector(${JSON.stringify(s)})?.textContent?.trim() ?? ""`);

const toCheckout = async () => {
  await b.go(`${base}/${lang}/produit/miroir-organique-laiton`);
  await b.ev("document.documentElement.style.scrollBehavior='auto'; true");
  await b.click(".buy-now");
  return b.wait("!!document.querySelector('.checkout input[name=name]')", 10000);
};

// a first visit: nothing kept on this device
await b.go(`${base}/${lang}`);
await b.ev("localStorage.clear(); sessionStorage.clear(); true");
check(await toCheckout(), `${tag}: buy now opens the checkout`);
check(!(await b.ev("document.documentElement.scrollWidth > window.innerWidth + 1")), `${tag}: no sideways scroll`);
check(!(await visible(".co-known")), `${tag}: a first visit is not welcomed back`);
check((await b.ev("document.querySelectorAll('.checkout [aria-invalid=true], .checkout [id^=co-err-]').length")) === 0, `${tag}: no error before the client does anything`);

// typing a short phone shows nothing until the client leaves the field
await b.fill("input[name=phone]", "0612");
check(!(await b.ev("document.querySelector('input[name=phone]').getAttribute('aria-invalid') === 'true'")), `${tag}: no phone error while typing`);
await b.ev("document.querySelector('input[name=city]').focus(); true");
await sleep(200);
check(await b.ev("document.querySelector('input[name=phone]').getAttribute('aria-invalid') === 'true'"), `${tag}: the phone error shows once the client leaves the field`);
await b.fill("input[name=phone]", "0612345678");
await sleep(200);
check(!(await b.ev("document.querySelector('input[name=phone]').getAttribute('aria-invalid') === 'true'")), `${tag}: the phone error clears as soon as the number is right`);

// sending with fields missing: errors on each, focus on the first, no order
await b.fill("input[name=phone]", "");
const before = await b.url();
await b.ev(`document.querySelector(${JSON.stringify(phone ? ".co-bar .btn" : ".co-send")}).click(); true`);
await sleep(600);
const invalid = await b.ev("[...document.querySelectorAll('.checkout [aria-invalid=true]')].map((e) => e.name)");
check(["name", "phone"].every((n) => invalid.includes(n)), `${tag}: a send with empty fields marks name and phone (${invalid.join(", ")})`);
check(await b.ev("document.activeElement?.name === 'name'"), `${tag}: the first missing field gets the focus`);
check((await b.url()) === before, `${tag}: nothing is sent`);
check(await b.ev("[...document.querySelectorAll('.checkout [aria-invalid=true]')].every((e) => { const id = e.getAttribute('aria-describedby'); return !!id && !!document.getElementById(id.split(' ')[0])?.textContent.trim(); })"), `${tag}: each error is tied to its field for screen readers`);

// Voice commands should keep working when errors and payment notes change.
await b.send("Accessibility.enable");
const { nodes } = await b.send("Accessibility.getFullAXTree");
const choices = await b.ev(`[...document.querySelectorAll(".pay-card")].map(el => [el.querySelector("b").textContent, el.querySelector("i").textContent])`);
const clean = (text) => text?.replace(/\s+/g, " ").trim();
check(choices.length > 0 && choices.every(([title, note]) => nodes.some(n =>
  n.role?.value === "radio" && clean(n.name?.value) === clean(title) && clean(n.description?.value) === clean(note)
)), `${tag}: delivery and payment names match visible titles and notes are descriptions`);
const [label, errorText] = await b.ev('[document.querySelector("#co-label-name").textContent, document.querySelector("#co-err-name").textContent]');
check(nodes.some(n => n.role?.value === "textbox" && clean(n.name?.value) === clean(label) && clean(n.description?.value) === clean(errorText)), `${tag}: the error is separate from the field name`);

// a real person next to the send button
const wa = await b.ev("document.querySelector('.co-help a[href*=\"wa.me\"], .co-help a[href*=\"whatsapp\"]')?.href ?? ''");
const tel = await b.ev("document.querySelector('.co-help a[href^=\"tel:\"]')?.getAttribute('href') ?? ''");
check(!!wa && /^tel:\+?\d{9,}$/.test(tel), `${tag}: help offers WhatsApp and a phone number (${tel})`);

// the card step: only when card is offered, and it names the amount charged now
const cardOn = await b.ev("!!document.querySelector('input[name=payment][value=card]:not(:disabled)')");
check(cardOn, `${tag}: card is offered locally (the CI CMI test settings)`);
if (cardOn) {
  // a made-to-measure piece cannot be paid on delivery, so the page may open on card: start elsewhere
  await b.click(other);
  await sleep(300);
  check(!(await visible("[data-card-step]")), `${tag}: the card step stays shut while another way is chosen`);
  check((await b.ev("document.querySelectorAll('.co-steps li').length")) === 2, `${tag}: without card there is no payment page among the steps`);
  await b.click("input[name=payment][value=card]");
  await sleep(300);
  check(await visible("[data-card-step]"), `${tag}: choosing card opens the card step`);
  check((await b.ev("document.querySelectorAll('.co-steps li').length")) === 3, `${tag}: with card, the steps show the CMI's card page between this page and the confirmation`);
  check((await b.ev("document.querySelectorAll('.co-card-list li').length")) === 4, `${tag}: the card step says what the client will type on the CMI's page`);
  const now = await b.ev("document.querySelector('.co-card-now')?.textContent ?? ''");
  const deposit = await b.ev("document.querySelector('.sum-dep dd')?.textContent?.trim() ?? ''");
  check(!!deposit && now.includes(deposit), `${tag}: the card step says the deposit is what is charged now (${deposit})`);
  check(/CMI/.test(await text("[data-card-step]")), `${tag}: the card step says the payment happens at CMI`);
  const send = await text(".co-send");
  check(send.includes(deposit), `${tag}: the send button names the amount (${send})`);
  if (phone) {
    const bar = await text(".co-bar-total");
    check(bar.includes(deposit) && /maintenant|now/i.test(bar), `${tag}: the phone bar shows what is charged now (${bar})`);
  }
  await b.click(other);
  await sleep(300);
  check(!(await visible("[data-card-step]")), `${tag}: another way to pay shuts the card step`);
}

// the phone keeps the total and the send button in reach; the desktop has them in the summary
check((await visible(".co-bar")) === phone, `${tag}: the bottom bar shows ${phone ? "on a phone" : "only on a phone"}`);
if (phone) {
  check(await b.ev("document.querySelector('.co-bar').getBoundingClientRect().height <= 120"), `${tag}: the bottom bar stays small`);
  check(await b.ev("document.querySelector('.co-bar .btn').getBoundingClientRect().height >= 44"), `${tag}: the bar's button is a 44 px touch target`);
}

// a piece no longer sold (CON-106): marked in the cart and here, left out of the total, and in the
// way of the order until it is removed
const dead = { id: "dead", kind: "product", slug: "no-longer-sold", title: "Ancien miroir", detail: "80 cm", qty: 2, unit: 99999, estimate: false, madeToOrder: false, fragile: false };
const put = (keep) => b.ev(`(() => { const k = 'interya-cart-v1'; const l = JSON.parse(localStorage.getItem(k) ?? '[]'); localStorage.setItem(k, JSON.stringify([...(${keep} ? l : []), ${JSON.stringify(dead)}])); return true; })()`);
const gone = () => b.ev("document.querySelectorAll('.line[data-gone]').length");
const total = await b.ev("document.querySelector('[data-total]').dataset.total");
const sendBtn = phone ? ".co-bar .btn" : ".co-send";
const basket = await b.ev("localStorage.getItem('interya-cart-v1')");
await put(true);
for (const [page, button] of [["panier", ".cart-sum .btn"], ["commande", sendBtn]]) {
  await b.go(`${base}/${lang}/${page}`);
  check((await gone()) === 1 && (await b.ev("document.querySelectorAll('.line').length")) === 2, `${tag} ${page}: the piece no longer sold is marked, the other is not`);
  check(/Plus disponible|No longer available/.test(await text(".line-gone")), `${tag} ${page}: in words`);
  check(!(await b.ev("/99.?999|199.?998/.test(document.querySelector('main, body').textContent)")), `${tag} ${page}: its old price is nowhere`);
  check((await b.ev("(() => { const r = document.querySelector('.line-drop').getBoundingClientRect(); return Math.min(r.width, r.height); })()")) >= 44, `${tag} ${page}: its remove button is a 44 px touch target`);
  check(!!(await text(".cart-sum .form-error, .checkout-sum .form-error")), `${tag} ${page}: the page says why the order waits`);
  check(!(await b.ev("document.documentElement.scrollWidth > window.innerWidth + 1")), `${tag} ${page}: no sideways scroll`);
  if (process.env.SHOTS) await b.shot(`${process.env.SHOTS}/${page}-${w}-${lang}.png`, { full: true });
  const here = await b.url();
  await b.click(button);
  await sleep(400);
  check((await b.url()) === here && (await b.ev("document.activeElement?.className.includes('line-drop')")), `${tag} ${page}: the order button takes the client to it (${await text(button)})`);
}
check((await b.ev("document.querySelector('[data-total]').dataset.total")) === total, `${tag}: the total is the other piece's alone`);
await b.click(".line-drop");
await sleep(400);
check((await gone()) === 0 && !(await visible(".checkout-sum .form-error")) && (await b.ev(`document.querySelector(${JSON.stringify(sendBtn)}).type === 'submit'`)), `${tag}: once removed, the order can be sent`);
// nothing else in the basket: the cart to clear, not a checkout for the delivery alone
await put(false);
await b.go(`${base}/${lang}/commande`);
check((await gone()) === 1 && !(await visible(".checkout")), `${tag}: with only that piece, there is no form to fill`);
await b.click(".line-drop");
await sleep(400);
check(await visible(".cart-empty"), `${tag}: and removing it leaves an empty order`);
await b.ev(`localStorage.setItem('interya-cart-v1', ${JSON.stringify(basket)}); true`);
await b.go(`${base}/${lang}/commande`);

// an order paid another way than card (nothing leaves for CMI), with "remember" left on
const name = lang === "fr" ? "Nadia Bennani" : "Sam Carter";
await b.fill("input[name=name]", name);
await b.fill("input[name=phone]", "0612345678");
await b.fill("input[name=address]", "12 rue de l'atelier");
await b.fill("input[name=email]", "client@example.test");
await b.click(other);
check(await b.ev("document.querySelector('input[name=remember]').checked"), `${tag}: remember is on by default`);
await b.ev(`document.querySelector(${JSON.stringify(phone ? ".co-bar .btn" : ".co-send")}).click(); true`);
check(await b.wait("/\\/commande\\/[A-Z0-9-]+/.test(location.pathname)", 15000), `${tag}: the order is sent and its page opens`);
const kept = await b.ev("JSON.parse(localStorage.getItem('interya-client') ?? 'null')");
check(kept?.name === name && kept?.phone && !("email" in kept), `${tag}: name, phone and address are kept on this device, the e-mail is not`);

// coming back: welcomed by first name, fields filled, "Not you?" clears it all
check(await toCheckout(), `${tag}: back to the checkout`);
check(await b.wait("!!document.querySelector('.co-known')"), `${tag}: a returning client is welcomed back`);
check((await text(".co-known")).includes(name.split(" ")[0]), `${tag}: by first name`);
check((await b.ev("document.querySelector('input[name=name]').value")) === name, `${tag}: the name is filled in`);
check((await b.ev("document.querySelector('input[name=email]').value")) === "", `${tag}: the e-mail is not`);
await b.click(".co-notyou");
await sleep(300);
check(!(await visible(".co-known")) && (await b.ev("document.querySelector('input[name=name]').value")) === "", `${tag}: "Not you?" empties the form`);
check((await b.ev("localStorage.getItem('interya-client')")) === null, `${tag}: and forgets this device's details`);

// "remember" off: nothing is kept
await b.fill("input[name=name]", name);
await b.fill("input[name=phone]", "0612345678");
await b.fill("input[name=address]", "12 rue de l'atelier");
await b.click("input[name=remember]");
await b.click(other);
await b.ev(`document.querySelector(${JSON.stringify(phone ? ".co-bar .btn" : ".co-send")}).click(); true`);
check(await b.wait("/\\/commande\\/[A-Z0-9-]+/.test(location.pathname)", 15000), `${tag}: a second order is sent`);
check((await b.ev("localStorage.getItem('interya-client')")) === null, `${tag}: with remember off, nothing is kept`);

// the answer to the first send is lost (a weak phone network): the order reached the database, the
// client sees "try again" and taps again; the same attempt is stored once, under one ref (CON-393)
const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const twicePhone = `06${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
check(await toCheckout(), `${tag}: back to the checkout for a send that is lost`);
await b.fill("input[name=name]", name);
await b.fill("input[name=phone]", twicePhone);
await b.fill("input[name=address]", "12 rue de l'atelier");
await b.click(other);
let dropped = 0;
b.on("Fetch.requestPaused", (p) => {
  // the server action is a POST to this page: let it run on the server, then lose its answer once
  const lose = p.request.method === "POST" && dropped === 0;
  if (lose) dropped++;
  b.send(lose ? "Fetch.failRequest" : "Fetch.continueRequest", lose ? { requestId: p.requestId, errorReason: "ConnectionReset" } : { requestId: p.requestId }).catch(() => {});
});
await b.send("Fetch.enable", { patterns: [{ urlPattern: `*/${lang}/commande*`, requestStage: "Response" }] });
const sendNow = () => b.ev(`document.querySelector(${JSON.stringify(phone ? ".co-bar .btn" : ".co-send")}).click(); true`);
await sendNow();
check(await b.wait("!!document.querySelector('.checkout .form-error[role=alert]')", 15000) && dropped === 1, `${tag}: a lost answer leaves the client on the checkout with a message`);
check(/\/commande$/.test(await b.url()), `${tag}: and no order page opens`);
await b.wait(`!document.querySelector(${JSON.stringify(phone ? ".co-bar .btn" : ".co-send")}).disabled`, 5000);
await sendNow();
check(await b.wait("/\\/commande\\/[A-Z0-9-]+/.test(location.pathname)", 15000), `${tag}: the second tap opens the order's page`);
await b.send("Fetch.disable");
const shownRef = (await b.url()).split("/").pop();
const { data: rows, error: rowsErr } = await svc.from("shop_orders").select("ref, idempotency_key").eq("phone", twicePhone);
if (rowsErr) throw rowsErr;
check(rows.length === 1, `${tag}: the order sent twice is stored once (${rows.length} rows)`);
check(rows[0]?.ref === shownRef && !!rows[0]?.idempotency_key, `${tag}: under the ref the client sees (${shownRef}), with its key`);

check(b.errors.length === 0, `${tag}: no script errors${b.errors.length ? ` (${b.errors[0]})` : ""}`);
b.close();
process.exit(done() ? 1 : 0);
