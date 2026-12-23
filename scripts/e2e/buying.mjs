// The small steps of buying, as a client does them: type a quantity, take a line out and undo it,
// give one's own dimensions and go on in 3D, pay at the showroom only from Oujda, and the two
// sides of the contact page (CON-290, CON-291, CON-294, CON-295). Nothing is ordered or sent.
// usage: node scripts/e2e/buying.mjs http://localhost:3112 1440 900 [folder for the pictures]
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", w = "1440", h = "900", shots] = process.argv.slice(2);
const b = await open(+w, +h);
const { check, done } = checker();
const phone = +w < 768;
const cart = () => b.ev("JSON.parse(localStorage.getItem('interya-cart-v1') ?? '[]').map((l) => [l.slug, l.qty])");
const num = (sel) => b.ev(`Number((document.querySelector(${JSON.stringify(sel)})?.textContent ?? "").replace(/[^\\d]/g, ""))`);
const shot = (n) => shots && b.shot(`${shots}/${n}-${w}.png`);
/** selects what is in the field and types over it, as a person does */
const type = async (sel, text) => { await b.click(sel); await b.ev(`document.querySelector(${JSON.stringify(sel)}).select()`); await b.type(text); };

try {
  await b.go(`${base}/fr`);
  await b.ev("localStorage.clear(), true");

  // ---- the product page
  await b.go(`${base}/fr/produit/miroir-rond-led`);
  await sleep(800);
  const q = ".buybox .qty input";
  await type(q, "12");
  check((await b.ev(`document.querySelector('${q}').value`)) === "12" && (await b.ev("document.querySelector('.buy-price-wrap small')?.textContent ?? ''")).includes("× 12"), `${w}: a typed quantity of 12 counts in the price`);
  await type(q, "99");
  check((await b.ev(`document.querySelector('${q}').value`)) === "20" && /20/.test(await b.ev("document.querySelector('.buybox .qty-note').textContent")), `${w}: more than 20 stops at 20 and says so`);
  await type(q, "0");
  await b.key("Tab");
  check((await b.ev(`document.querySelector('${q}').value`)) === "20", `${w}: 0 goes back to the last quantity`);
  await type(q, "2");
  await b.key("Tab");
  if (phone) check(await b.ev("[...document.querySelectorAll('.buybox .qty button, .buybox .qty input')].every((e)=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44})"), `${w}: the quantity's parts are at least 44 px`);

  // ---- one's own dimensions
  await b.click(".own-size summary");
  check((await b.ev("document.querySelectorAll('.own-size input').length")) === 1, `${w}: a round mirror asks for one measure`);
  await type(".own-size input", "500");
  check(await b.wait("!!document.querySelector('.own-size .form-error')") && !(await b.ev("!!document.querySelector('.own-size .btn')")), `${w}: 500 cm is refused, with the limits`);
  await type(".own-size input", "95");
  check(await b.wait("!!document.querySelector('.own-size .btn')"), `${w}: 95 cm is offered in 3D`);
  const said = await b.ev("document.querySelector('.own-size [role=status]').textContent");
  await shot("own-size");
  await b.click(".own-size .btn");
  check(await b.wait("location.pathname.endsWith('/configurateur')", 10000), `${w}: it opens the studio`);
  await b.wait("!!document.querySelector('[data-unit], .studio-price, .studio-bar')", 10000);
  await sleep(1500);
  const there = await b.ev("new URLSearchParams(location.search).get('w') + '|' + document.querySelector('.studio-panel').innerText.replace(/[\\s\\u00a0\\u202f]/g,'')");
  const unit = said.match(/([\d\s  ]+)DH/)[1].replace(/\D/g, "");
  check(there.startsWith("95|") && there.includes(`${Number(unit) * 2}DH`), `${w}: at 95 cm and the same price, for the 2 asked (${said.trim()})`);

  // ---- the cart
  await b.go(`${base}/fr/produit/miroir-organique-laiton`);
  // a press before the page is live adds nothing (a busy runner, CON-281): press until the line is in
  for (let i = 0; i < 10 && !(await cart()).length; i++) { await b.click(".buy-add"); await b.wait("JSON.parse(localStorage.getItem('interya-cart-v1') ?? '[]').length > 0", 2000); }
  await b.go(`${base}/fr/panier`);
  await b.wait("!!document.querySelector('.line .qty input')", 15000);
  check(/Oujda.*\d+\s?DH/.test(await b.ev("document.querySelector('.cart-sum dl').textContent.replace(/\\s/g,' ')")), `${w}: the cart says what delivery costs`);
  await type(".line .qty input", "3");
  check(JSON.stringify(await cart()) === '[["miroir-organique-laiton",3]]', `${w}: a quantity typed in the cart is kept`);
  await type(".line .qty input", "1");
  await b.click(".line .qty button");
  check((await cart()).length === 0 && await b.wait("!!document.querySelector('.cart-undo button')"), `${w}: minus at 1 takes the line out and offers to undo`);
  check(await b.wait("document.activeElement?.closest('.cart-undo') !== null"), `${w}: the focus is on "Undo"`);
  await shot("cart-undo");
  await b.click(".cart-undo button");
  check(JSON.stringify(await cart()) === '[["miroir-organique-laiton",1]]', `${w}: undo puts it back`);

  // ---- paying at the showroom
  await b.go(`${base}/fr/commande`);
  await b.wait("!!document.querySelector('[data-pay=showroom]')");
  const off = () => b.ev("document.querySelector('[data-pay=showroom] input').disabled");
  check(!(await off()), `${w}: in Oujda, the showroom can be picked`);
  await b.ev("document.querySelector('[data-pay=showroom] input').click()");
  const total = await num(".checkout-sum [data-total]");
  await b.ev("document.querySelector('input[name=zone][value=maroc]').click()");
  await sleep(300);
  check(await off(), `${w}: elsewhere it is greyed out`);
  check(/Oujda/.test(await b.ev("document.querySelector('[data-pay=showroom]').textContent")) && (await b.ev("document.querySelector('[data-pay-moved]')?.textContent ?? ''")).length > 20, `${w}: it says why, and that another way was picked`);
  check((await num(".checkout-sum [data-total]")) > total, `${w}: the delivery is added to the total`);
  await shot("showroom-off");

  // ---- an empty order
  await b.ev("localStorage.clear(), true");
  await b.go(`${base}/fr/commande`);
  check(await b.wait("document.querySelectorAll('.cart-empty-ways a').length === 3"), `${w}: an empty order offers three ways to start`);
  await shot("empty");

  // ---- the contact page
  await b.go(`${base}/fr/contact`);
  check(await b.wait("!!document.querySelector('[data-contact-way=pro] [data-pro-form]')"), `${w}: contact opens on the business form`);
  await shot("contact");
  await b.ev("document.querySelector('input[name=contact-way][value=commande]').click()");
  check(await b.wait("!!document.querySelector('[data-contact-way=commande] input[name=order]') && !!document.querySelector('[data-contact-way=commande] input[type=file]')"), `${w}: a problem with an order asks its number and takes photos`);
  await b.go(`${base}/en/contact?pour=commande`);
  check(await b.wait("!!document.querySelector('[data-contact-way=commande] input[name=order]')"), `${w}: a link can open that side directly`);
  check((await b.ev("[...document.querySelectorAll('a')].some((a) => a.href === 'https://maps.app.goo.gl/GvjZSDx8rQYPTu9d6')")), `${w}: the address opens the atelier's Google Maps page`);
  for (const p of ["/fr/contact", "/en/contact", "/fr", "/fr/produit/miroir-rond-led", "/fr/panier", "/fr/faq"]) {
    await b.go(base + p);
    await sleep(400);
    check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${w}: ${p} does not scroll sideways`);
  }
  check(b.errors.length === 0, `${w}: no console errors (${b.errors.slice(0, 2).join(" | ")})`);
} finally {
  await b.close();
}
process.exit(done() ? 1 : 0);
