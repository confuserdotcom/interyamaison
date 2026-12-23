// Browser test for the reviews on the home page: the real Google score, the
// review in its own words (Arabic, right to left) with a translation, and the
// link to the Google listing, then the clients' messages shared on Instagram, in a row of their own
// whose cards, like the reviews', are as tall as each other (CON-404). Needs a running build, then:
//   node scripts/e2e/reviews.mjs http://localhost:3112 [shots-dir]
import { mkdirSync } from "node:fs";
import { checker, open, sleep } from "./browser.mjs";

const [base, shots] = process.argv.slice(2);
const { check, done } = checker();
if (shots) mkdirSync(shots, { recursive: true });

for (const [w, h] of [[1440, 900], [390, 844]]) {
  for (const lang of ["fr", "en"]) {
    const b = await open(w, h);
    const at = `${lang} ${w}px`;
    await b.go(`${base}/${lang}`);

    // a visitor scrolls down with the wheel until the reviews come into view
    let seen = false;
    for (let i = 0; i < 80 && !seen; i++) {
      await b.wheel(400);
      await sleep(120);
      seen = await b.ev(`(()=>{const s=document.querySelector('.home-reviews');if(!s)return false;const r=s.getBoundingClientRect();return r.top<innerHeight*0.6&&r.bottom>0})()`);
    }
    check(seen, `${at}: scrolling down reaches the reviews`);
    await sleep(800);
    if (shots) await b.shot(`${shots}/reviews-${lang}-${w}.png`);

    const r = await b.ev(`(()=>{
      const s=document.querySelector('.home-reviews'), sec=s.getBoundingClientRect();
      const own=(q)=>[...s.querySelectorAll(q)].filter(e=>!e.closest('.card-row-copy'));
      const g=own('[data-quote="google"]'), f=g[0], bq=f?.querySelector('blockquote');
      const link=[...s.querySelectorAll('.home-reviews-links a')].find(a=>a.href.includes('google.com'));
      const all=own('[data-quote]');
      const count=all.length;
      return {count, h:s.querySelector('h2')?.textContent, score:s.querySelector('.home-reviews-score')?.textContent,
        n:g.length, own:bq?.textContent, ownLang:bq?.lang, ownDir:bq?.dir, ownDirection:bq&&getComputedStyle(bq).direction,
        tr:f?.querySelector('.home-quote-tr')?.textContent, by:[...f.querySelectorAll('figcaption > span')].map(e=>e.textContent),
        href:link?.href, target:link?.target, rel:link?.rel,
        inside:(()=>{const rows=[...s.querySelectorAll('.card-row')];return rows.every(row=>{const r=row.getBoundingClientRect();return r.left>=sec.left-1&&r.right<=sec.right+1})&&rows.at(-1).scrollWidth>rows.at(-1).clientWidth&&all.every(e=>rows.includes(e.parentElement)&&e.offsetHeight>0)})(),
        // CON-404: two rows (reviews, then messages), and in each the cards are as tall as each other, so no empty band under short ones
        rows:[...s.querySelectorAll('.card-row')].map(row=>{const hs=[...row.children].filter(e=>!e.matches('.card-row-copy')).map(e=>e.offsetHeight);return {kinds:[...new Set([...row.querySelectorAll(':scope > [data-quote]')].map(e=>e.dataset.quote))], spread:Math.max(...hs)-Math.min(...hs), row:row.offsetHeight, tallest:Math.max(...hs)}}),
        sub:s.querySelector('#messages-h')?.textContent,
        cols:new Set(all.map(e=>Math.round(e.getBoundingClientRect().left))).size,
        hidden:all.filter(e=>+getComputedStyle(e).opacity<0.9).length,
        overflow:document.documentElement.scrollWidth>innerWidth}})()`);
    check(r.h === (lang === "fr" ? "Ce qu’en disent nos clients" : "What our clients say"), `${at}: section has a heading (${r.h})`);
    check(r.score.includes(lang === "fr" ? "5,0" : "5.0") && r.score.includes(lang === "fr" ? "2 avis" : "2 reviews"), `${at}: shows the real Google score and count (${r.score.trim()})`);
    check(r.n === 1, `${at}: only the one Google review that has words (${r.n})`);
    check(r.rows.length === 2 && !r.rows[0].kinds.includes("message") && r.rows[1].kinds.join() === "message" && r.sub === (lang === "fr" ? "Et dans nos messages" : "And in our messages"),
      `${at}: reviews in one row, the clients' messages in their own row under their heading (${JSON.stringify(r.rows.map((x) => x.kinds))})`);
    check(r.rows.every((x) => x.spread <= 2 && x.row - x.tallest <= 24), `${at}: in each row the cards are as tall as each other, no empty band under them (${JSON.stringify(r.rows.map((x) => [x.spread, x.row, x.tallest]))})`);
    check(r.own === "صراحة مرايات زوينين وتعاملهم زوين", `${at}: the review is quoted in its own words`);
    check(r.ownLang === "ar" && r.ownDir === "rtl" && r.ownDirection === "rtl", `${at}: the original reads right to left`);
    check(lang === "fr" ? r.tr.includes("« Franchement, de beaux miroirs") : r.tr.includes("“Honestly, lovely mirrors"), `${at}: translated in the page's language with its own quote marks`);
    check(r.href === "https://www.google.com/maps?cid=14109861533453234380" && r.target === "_blank" && r.rel.includes("noopener"), `${at}: links to the Google listing in a new tab`);
    check(r.by[0] === "إيمان" && r.by[1] === (lang === "fr" ? "sur Google" : "on Google") && r.by[2] === "5 / 5", `${at}: the author line reads cleanly (${r.by.join(" | ")})`);
    check(r.inside && !r.overflow, `${at}: the cards are one row that scrolls sideways, the page itself does not`);
    // an endless row (CON-296): it glides on its own, loops, and stops when asked
    // only a row of more than two cards does (Reviews.tsx): a new database has one written review, which
    // stands still, so the row watched here is the clients' messages, always five
    const loops = await b.ev(`[...document.querySelectorAll('.home-reviews .card-row')].map(e=>[[...e.children].filter(c=>!c.matches('.card-row-copy')).length,e.hasAttribute('data-loop')])`);
    check(loops.every(([n, loop]) => loop === n > 2), `${at}: a row glides only with more than two cards (${JSON.stringify(loops)})`);
    await b.ev(`(()=>{const w=[...document.querySelectorAll('.home-reviews .card-row-wrap')].at(-1);w.setAttribute('data-e2e-row','')})()`);
    const left = () => b.ev("document.querySelector('[data-e2e-row] .card-row').scrollLeft");
    const copy = await b.ev(`(()=>{const c=[...document.querySelectorAll('[data-e2e-row] .card-row-copy')];return {n:c.length,hidden:c.every(e=>e.getAttribute('aria-hidden')==='true'&&e.inert),loop:document.querySelector('[data-e2e-row] .card-row').hasAttribute('data-loop')}})()`);
    check(copy.loop && copy.n === loops.at(-1)[0] && copy.hidden, `${at}: a second copy of the cards closes the loop, hidden from screen readers and the keyboard (${copy.n})`);
    // the wheel above leaves the page gliding and counts as a visitor's hand: move the mouse away and let it rest
    await b.ev(`new Promise((ok)=>{let y=scrollY,n=0;const t=setInterval(()=>{n=scrollY===y?n+1:0;y=scrollY;if(n>=10){clearInterval(t);ok(true)}},50)})`);
    // only once the wheel's glide is over: the smooth scroll would take the page back
    await b.ev("document.querySelector('[data-e2e-row]').scrollIntoView({block:'center',behavior:'instant'})");
    await b.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2 });
    await sleep(4600);
    const g0 = await left();
    await sleep(1500);
    const g1 = await left();
    check(g1 - g0 > 20, `${at}: the row glides on its own (${Math.round(g1 - g0)} px in 1.5 s)`);
    await b.click("[data-e2e-row] [data-row-pause]");
    await sleep(200);
    const p0 = await left();
    await sleep(1500);
    check(Math.abs((await left()) - p0) < 1 && (await b.ev("document.querySelector('[data-e2e-row] [data-row-pause]').getAttribute('aria-pressed')")) === "true", `${at}: pause stops it, and says so`);
    await b.click("[data-e2e-row] .card-row-nav button:last-child");
    await sleep(900);
    const one = await left();
    check(one - p0 > 100, `${at}: "next" moves the row (${Math.round(one - p0)} px)`);
    await b.ev("document.querySelector('[data-e2e-row] .card-row').focus()");
    await b.key("ArrowRight");
    await sleep(600);
    check((await left()) > one, `${at}: the arrow key moves it too`);
    // far past the first copy, it is back at the start: the loop never ends
    const back = await b.ev(`(async()=>{const el=document.querySelector('[data-e2e-row] .card-row'),c=el.querySelector('[data-loop-copy]'),h=c.offsetLeft-el.firstElementChild.offsetLeft;el.scrollLeft=h+30;await new Promise(r=>setTimeout(r,300));return el.scrollLeft<h})()`);
    check(back, `${at}: past the last card, the first one comes round again`);
    await b.click("[data-e2e-row] [data-row-pause]");
    await b.ev("document.querySelector('[data-e2e-row] .card-row').scrollTo({left:0,behavior:'instant'})");
    await sleep(400);
    check(r.hidden === 0, `${at}: every review is visible once scrolled to (${r.hidden} faded)`);

    // the clients' messages shared on Instagram, after the Google review
    await b.ev(`document.querySelector('[data-quote="message"]').scrollIntoView({block:'center',behavior:'instant'})`);
    await sleep(600);
    if (shots) await b.shot(`${shots}/messages-${lang}-${w}.png`);
    const m = await b.ev(`(()=>{
      const s=document.querySelector('.home-reviews');
      const lis=[...s.querySelectorAll('[data-quote="message"]')].filter(e=>!e.closest('.card-row-copy')), bq=(f)=>f.querySelector('blockquote');
      const frMsg=lis.find(f=>bq(f).lang==='fr');
      const ig=[...s.querySelectorAll('.home-reviews-links a')].find(a=>a.href.includes('instagram.com'));
      const g=s.querySelector('[data-quote="google"]');
      return {n:lis.length, after:!!g && lis.every(f=>g.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING),
        first:bq(lis[0]).textContent, firstLang:bq(lis[0]).lang,
        firstTr:lis[0].querySelector('.home-quote-tr')?.textContent, by:lis[0].querySelector('figcaption').textContent,
        frTr:frMsg?.querySelector('.home-quote-tr')?.textContent ?? null,
        lines:getComputedStyle(bq(lis[3])).whiteSpace,
        ig:ig?.href, igTarget:ig?.target, igRel:ig?.rel}})()`);
    check(m.n === 5 && m.after, `${at}: five client messages, after the Google review (${m.n})`);
    check(m.first === "Oui bien recu tbarkallah 3likom waslat okifma kant matwa93aha\n🙏🏻" && m.firstLang === "ary-Latn", `${at}: the first message is quoted as written, marked as Darija`);
    check(lang === "fr" ? m.firstTr.includes("« Oui, bien reçu") && m.firstTr.includes("Traduit de la darija") : m.firstTr.includes("“Yes, received") && m.firstTr.includes("Translated from Darija"), `${at}: Darija is translated and says so`);
    check(lang === "fr" ? m.frTr === null : m.frTr.includes("Translated from French"), `${at}: the French message is translated only on the English page`);
    check(m.by === (lang === "fr" ? "Une cliente, message partagé sur Instagram" : "A client, message shared on Instagram"), `${at}: no name, says where it was shared (${m.by})`);
    const chat = await b.ev(`(()=>{const s=document.querySelector('.home-reviews'),i=s.querySelector('.chat-photo img');return {ours:[...s.querySelectorAll('.chat-ours')].filter(e=>!e.closest('.card-row-copy')).length,alt:i?.alt,text:[...s.querySelectorAll('[data-quote="message"]')].map(e=>e.innerText).join(' ')}})()`);
    check(chat.ours === 6 && !!chat.alt, `${at}: Interya's own words and the client's picture are in the conversations (${chat.ours})`);
    check(!/\+?212|\d{3}[ -]?\d{3}/.test(chat.text), `${at}: no phone number from the captures`);
    check(m.lines === "pre-line", `${at}: two messages sent one after the other stay on two lines`);
    check(m.ig === "https://www.instagram.com/stories/highlights/18486345814057826/" && m.igTarget === "_blank" && m.igRel.includes("noopener"), `${at}: links to the Instagram highlight in a new tab`);

    // the link is reachable with the keyboard alone
    await b.ev(`document.querySelector('.home-reviews h2').setAttribute('tabindex','-1'),document.querySelector('.home-reviews h2').focus()`);
    let reached = false;
    for (let i = 0; i < 80 && !reached; i++) {
      await b.key("Tab");
      reached = await b.ev(`document.activeElement?.href?.includes('google.com/maps') && document.activeElement.closest('.home-reviews') !== null`);
    }
    check(reached, `${at}: Tab reaches the Google link`);
    const ring = await b.ev(`(()=>{const s=getComputedStyle(document.activeElement);return s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0||s.boxShadow!=='none'})()`);
    check(ring, `${at}: the focused link shows a focus ring`);
    check(b.errors.length === 0, `${at}: no errors in the console${b.errors.length ? ` (${b.errors[0]})` : ""}`);
    b.close();
  }
}
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const b = await open(w, h);
  await b.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await b.go(`${base}/fr`);
  await b.ev("document.querySelector('.home-reviews').scrollIntoView()");
  await sleep(2500);
  const r = await b.ev(`(()=>{const row=document.querySelector('.home-reviews .card-row');return {loop:row.hasAttribute('data-loop'),copies:document.querySelectorAll('.card-row-copy').length,pause:!!document.querySelector('[data-row-pause]'),left:row.scrollLeft}})()`);
  check(!r.loop && r.copies === 0 && !r.pause && r.left === 0, `reduced motion ${w}px: the row stays still, one copy, no pause button`);
  b.close();
}
process.exit(done() ? 1 : 0);
