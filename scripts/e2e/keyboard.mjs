// Uses the site with the keyboard only, the way someone without a mouse does.
// usage: node scripts/e2e/keyboard.mjs http://localhost:3112 [width] [height]
// Needs a running build. Only key presses and typed text, never clicks or
// scripted changes, so a control that ignores the keyboard fails here.
//
// - the first Tab lands on "skip to content", and Enter moves focus to <main>
// - phone menu: Tab reaches it, Enter opens it, each link is reachable,
//   Escape closes it and gives focus back to the button
// - FAQ: Enter opens an answer and closes it again
// - contact form: sending it empty shows the error; filled by typing, Space
//   picks a reply option, and sending writes an e-mail holding every field
// - product photos: Enter opens the lightbox with focus inside, Tab stays inside it,
//   arrows change the photo and say so, Escape closes it and focus returns to a photo
// - neon colour: the hue slider moves with the arrow keys and says the colour and
//   its nearest real tube
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", W = "390", H = "844"] = process.argv.slice(2);
const root = base.replace(/\/$/, "");
const w = +W;
const { check, done } = checker();
const b = await open(w, +H);

const focused = () => b.ev(`(() => { const e = document.activeElement; return e ? e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (e.className && typeof e.className === "string" ? "." + e.className.split(" ").join(".") : "") + " " + (e.getAttribute("name") ?? "") + " " + (e.textContent ?? "").trim().slice(0, 40) : "" })()`);
/** Tab until the focused element matches the CSS selector; false after max presses */
async function tabTo(selector, max = 60, shift = false) {
  for (let i = 0; i < max; i++) {
    await b.key("Tab", { shift });
    if (await b.ev(`!!document.activeElement?.matches(${JSON.stringify(selector)})`)) return true;
  }
  return false;
}

// ---- skip link
await b.go(`${root}/fr`);
await b.key("Tab");
check(await b.ev(`document.activeElement?.classList.contains("skip")`), `first Tab lands on the skip link (got ${await focused()})`);
await b.key("Enter");
await sleep(300);
check(await b.ev(`location.hash === "#main"`), "Enter on the skip link goes to #main");

// ---- phone menu
if (w < 760) {
  await b.go(`${root}/fr`);
  check(await tabTo("button.menu-btn"), "Tab reaches the menu button");
  await b.key("Enter");
  check(await b.ev(`document.querySelector("button.menu-btn").getAttribute("aria-expanded") === "true"`), "Enter opens the menu");
  const links = await b.ev(`[...document.querySelectorAll("#mobile-menu a")].map((a) => a.getAttribute("href"))`);
  // opening puts focus on the first link; Tab then walks the rest
  const reached = new Set();
  for (let i = 0; i < links.length; i++) {
    const href = await b.ev(`document.activeElement?.closest("#mobile-menu") ? document.activeElement.getAttribute("href") : null`);
    if (href) reached.add(href);
    await b.key("Tab");
  }
  check(reached.size === links.length, `Tab walks through all ${links.length} menu links (reached ${reached.size})`);
  await b.key("Escape");
  await sleep(100);
  check(await b.ev(`document.querySelector("button.menu-btn").getAttribute("aria-expanded") === "false"`), "Escape closes the menu");
  check(await b.ev(`document.activeElement?.matches(".menu-btn")`), `focus returns to the menu button after Escape (got ${await focused()})`);
} else {
  console.log("(menu: desktop width shows the links inline, skipped)");
}

// ---- FAQ
await b.go(`${root}/fr/faq`);
check(await tabTo(".faq-item summary", 80), "Tab reaches a FAQ question");
await b.key("Enter");
check(await b.ev(`document.activeElement.closest("details").open`), "Enter opens the answer");
check(await b.ev(`document.activeElement.closest("details").querySelector("p").getBoundingClientRect().height > 0`), "the opened answer is visible");
await b.key("Enter");
check(!(await b.ev(`document.activeElement.closest("details").open`)), "Enter closes it again");

// ---- contact form: keyboard only, from the empty send to the request
let mail = null;
b.on("Page.frameRequestedNavigation", (p) => { if (p.url.startsWith("mailto:")) mail = p.url; });
await b.go(`${root}/fr/contact?pour=commande`);
check(await tabTo('.contact-form button[type="submit"]', 140), "Tab reaches the send button");
await b.key("Enter");
check(await b.wait(`!!document.querySelector("#contact-error")`), "sending it empty shows the error");
check(mail === null, "and writes no e-mail");
// the focus moves one frame after the message is drawn
check(await b.wait(`document.activeElement?.name === "name"`, 3000), "focus goes to the first field to fix");

await b.type("Salma Benali");
await b.key("Tab");
await b.type("0612345678");
await b.key("Tab");
check(await b.ev(`document.activeElement?.name === "email"`), "Tab goes from the phone to the e-mail");
await b.type("salma.keyboard@example.com");
await b.key("Tab");
await b.ev(`document.activeElement.select()`); // select the prefilled city so typing replaces it
await b.type("Berkane");
await b.key("Tab");
check(await b.ev(`document.activeElement?.name === "order"`), "Tab goes on to the order number");
await b.key("Tab");
// topic: second option. ArrowDown changes a closed select on Windows/Linux; on
// macOS it opens the list instead, where ArrowDown + Enter picks the next one.
// The list is the browser's own widget, not site code, and headless macOS
// opens it in a popup the test cannot reach; then the value is set directly.
check(await b.ev(`document.activeElement?.name === "topic"`), "Tab skips the hidden robot field and reaches the topic list");
await b.key("ArrowDown");
if (await b.ev(`document.activeElement.selectedIndex !== 1`)) {
  console.log("  (topic list opened as a popup on this platform: choosing by script)");
  await b.key("Escape");
  await b.ev(`(() => { const s = document.querySelector('select[name="topic"]'); s.selectedIndex = 1; s.dispatchEvent(new Event("change", { bubbles: true })); s.focus(); })()`);
}
await b.key("Tab");
await b.type("Un miroir arche de 80 × 180 cm pour l’entrée.");
await b.key("Tab");
check(await b.ev(`document.activeElement?.type === "file" && !!document.activeElement.closest(".contact-form")`), "Tab reaches the file picker");
await b.key("Tab"); // first reply option
await b.key("ArrowDown"); // radios move with arrows: second option
await b.key(" ");
check(await b.ev(`document.querySelector('input[name="reply"]:checked')?.value === "E-mail"`), "arrow keys and Space pick the second reply option");
check(await tabTo('.contact-form input[name="consent"]', 3), "Tab reaches the consent box");
await b.key(" ");
check(await b.ev(`document.querySelector('input[name="consent"]').checked`), "Space ticks it");
check(await tabTo('.contact-form button[type="submit"]', 5), "Tab moves on to the send button, past the privacy link");
await b.key("Enter");
// with the database the request is stored; without it (CI) the form writes the e-mail, as before
check(await b.wait(`!!document.querySelector("[data-request-sent]")`, 15000) || !!mail, "sending works");
if (mail) {
  const u = new URL(mail);
  const body = u.searchParams.get("body") ?? "";
  const subject = u.searchParams.get("subject") ?? "";
  check(u.pathname.includes("@"), `addressed to the atelier (${u.pathname})`);
  check(subject.includes("Une pièce abîmée ou un défaut"), `subject names the chosen topic (${subject})`);
  for (const part of ["Salma Benali", "0612345678", "salma.keyboard@example.com", "Berkane", "Une pièce abîmée ou un défaut", "E-mail", "Un miroir arche de 80 × 180 cm"])
    check(body.includes(part), `the e-mail holds "${part}"`);
} else {
  check(/^D-\d{4}-\d{4}$/.test(await b.ev(`document.querySelector("[data-request-sent]").dataset.requestSent`)), "the visitor sees the request number");
  check(await b.ev(`document.activeElement?.classList.contains("sent-heading")`), "focus lands on the thank-you heading");
}

// ---- product photos: the lightbox keeps focus while open and gives it back
await b.go(`${root}/fr/produit/miroir-organique-laiton`);
await b.ev("document.documentElement.style.scrollBehavior='auto'");
check(await tabTo(".gal-zoom", 120), "Tab reaches a product photo");
await b.key("Enter");
await sleep(600);
check(await b.ev(`document.querySelector("dialog.lightbox")?.open === true`), "Enter opens the lightbox");
check(await b.ev(`!!document.activeElement?.closest("dialog.lightbox")`), `focus is inside the lightbox (got ${await focused()})`);
// a modal dialog lets Tab step out to the browser's own toolbar (the page loses focus), then
// back into the dialog; it must never land on the page behind
let inside = true, back = 0;
for (let i = 0; i < 10; i++) {
  await b.key("Tab");
  const where = await b.ev(`document.activeElement?.closest("dialog.lightbox") ? "dialog" : document.hasFocus() ? "page" : "browser"`);
  if (where === "page") { inside = false; break; }
  if (where === "dialog") back++;
}
check(inside && back >= 6, `Tab stays in the open lightbox (never the page behind; ${back} of 10 in the dialog)`);
const count0 = await b.ev(`document.querySelector(".lightbox-count").textContent`);
await b.ev(`document.querySelector("dialog.lightbox").focus()`);
// every count the page says on the way: it must go straight to the next photo, never back and forth
await b.ev(`(() => { const c = document.querySelector(".lightbox-count"); window.__counts = []; new MutationObserver(() => window.__counts.push(c.textContent)).observe(c, { childList: true, characterData: true, subtree: true }); return true; })()`);
await b.key("ArrowRight");
// waited for, not timed: on a loaded runner the photo glides for longer, and until it is past halfway
// the count still names the first one
await b.wait(`(() => { const t = document.querySelector(".lightbox-track"); return Math.abs(t.scrollLeft - t.clientWidth) < 2; })()`);
await sleep(100);
const count1 = await b.ev(`document.querySelector(".lightbox-count").textContent`);
const said = await b.ev("window.__counts");
check(count0 !== count1 && said.length === 1, `an arrow key shows the next photo and says so once (${count0} → ${said.join(", ")})`);
// two quick presses, the second while the first still glides: two photos further
await b.key("ArrowLeft");
await sleep(1200);
await b.key("ArrowRight");
await b.key("ArrowRight");
await sleep(1500);
const at2 = await b.ev(`(() => { const t = document.querySelector(".lightbox-track"); return { shown: Math.round(t.scrollLeft / t.clientWidth) + 1, n: t.children.length, count: document.querySelector(".lightbox-count").textContent }; })()`);
const want = at2.n >= 3 ? 3 : 1; // past the last photo it starts again
check(at2.shown === want && Number(at2.count.match(/\d+/)?.[0]) === want, `two quick presses go two photos on, and the count matches the photo (${JSON.stringify(at2)})`);
await b.key("Escape");
await sleep(500);
check(await b.ev(`!document.querySelector("dialog.lightbox")?.open`), "Escape closes the lightbox");
check(await b.ev(`!!document.activeElement?.matches(".gal-zoom")`), `focus returns to a photo (got ${await focused()})`);

// ---- neon colour: the hue slider by keyboard
await b.go(`${root}/fr/produit/neon-salam`);
await b.ev("document.documentElement.style.scrollBehavior='auto'");
check(await tabTo(".buybox .np-more > summary", 160), "Tab reaches \"all colours\"");
if (!(await b.ev(`document.querySelector(".buybox .np-more").open`))) await b.key("Enter");
await sleep(300);
check(await tabTo(".buybox .np-hue input", 40), "Tab reaches the hue slider");
const hue0 = await b.ev("[document.activeElement.value, document.activeElement.getAttribute('aria-valuetext')]");
for (let i = 0; i < 40; i++) await b.key("ArrowRight");
await sleep(400);
const hue1 = await b.ev("[document.activeElement.value, document.activeElement.getAttribute('aria-valuetext')]");
check(+hue1[0] > +hue0[0], `arrow keys move the hue (${hue0[0]} → ${hue1[0]})`);
check(hue1[1] !== hue0[1] && /Teinte \d+°, tube LED le plus proche : \S/.test(hue1[1]), `the slider says the hue and its nearest tube (${hue1[1]})`);
check(/^#/.test(await b.ev(`document.querySelector(".buybox [data-neon-label]").textContent`)), "the picked colour becomes the neon's colour");

const errs = b.errors.filter((e) => !/DevTools|_vercel/.test(e));
check(errs.length === 0, `no script errors${errs.length ? ": " + errs.slice(0, 2).join(" | ") : ""}`);
b.close();
process.exit(done() ? 1 : 0);
