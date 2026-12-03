// Browser test for the reviews on the home page: the real Google score, the
// review in its own words (Arabic, right to left) with a translation, and the
// link to the Google listing, then the clients' messages shared on Instagram. Needs a running build, then:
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
      const g=[...s.querySelectorAll('[data-quote="google"]')], f=g[0], bq=f?.querySelector('blockquote');
      const link=[...s.querySelectorAll('.home-reviews-links a')].find(a=>a.href.includes('google.com'));
      const all=[...s.querySelectorAll('[data-quote]')];
      return {h:s.querySelector('h2')?.textContent, score:s.querySelector('.home-reviews-score')?.textContent,
        n:g.length, own:bq?.textContent, ownLang:bq?.lang, ownDir:bq?.dir, ownDirection:bq&&getComputedStyle(bq).direction,
        tr:f?.querySelector('.home-quote-tr')?.textContent, by:[...f.querySelectorAll('figcaption > span')].map(e=>e.textContent),
        href:link?.href, target:link?.target, rel:link?.rel,
        inside:all.every(e=>{const r=e.getBoundingClientRect();return r.left>=sec.left-1&&r.right<=sec.right+1&&r.height>0}),
        cols:new Set(all.map(e=>Math.round(e.getBoundingClientRect().left))).size,
        hidden:all.filter(e=>+getComputedStyle(e).opacity<0.9).length,
        overflow:document.documentElement.scrollWidth>innerWidth}})()`);
    check(r.h === (lang === "fr" ? "Ce qu’en disent nos clients" : "What our clients say"), `${at}: section has a heading (${r.h})`);
    check(r.score.includes(lang === "fr" ? "5,0" : "5.0") && r.score.includes(lang === "fr" ? "2 avis" : "2 reviews"), `${at}: shows the real Google score and count (${r.score.trim()})`);
    check(r.n === 1, `${at}: only the one Google review that has words (${r.n})`);
    check(r.own === "صراحة مرايات زوينين وتعاملهم زوين", `${at}: the review is quoted in its own words`);
    check(r.ownLang === "ar" && r.ownDir === "rtl" && r.ownDirection === "rtl", `${at}: the original reads right to left`);
    check(lang === "fr" ? r.tr.includes("« Franchement, de beaux miroirs") : r.tr.includes("“Honestly, lovely mirrors"), `${at}: translated in the page's language with its own quote marks`);
    check(r.href === "https://www.google.com/maps?cid=14109861533453234380" && r.target === "_blank" && r.rel.includes("noopener"), `${at}: links to the Google listing in a new tab`);
    check(r.by[0] === "إيمان" && r.by[1] === (lang === "fr" ? "sur Google" : "on Google") && r.by[2] === "5 / 5", `${at}: the author line reads cleanly (${r.by.join(" | ")})`);
    check(r.inside && !r.overflow, `${at}: every card stays inside the section, no sideways scroll`);
    check(w < 600 ? r.cols === 1 : r.cols >= 2, `${at}: ${r.cols} column(s)`);
    check(r.hidden === 0, `${at}: every review is visible once scrolled to (${r.hidden} faded)`);

    // the clients' messages shared on Instagram, after the Google review
    await b.ev(`document.querySelector('[data-quote="message"]').scrollIntoView({block:'center',behavior:'instant'})`);
    await sleep(600);
    if (shots) await b.shot(`${shots}/messages-${lang}-${w}.png`);
    const m = await b.ev(`(()=>{
      const s=document.querySelector('.home-reviews');
      const lis=[...s.querySelectorAll('[data-quote="message"]')], bq=(f)=>f.querySelector('blockquote');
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
    check(m.first === "Oui bien recu tbarkallah 3likom waslat okifma kant matwa93aha" && m.firstLang === "ary-Latn", `${at}: the first message is quoted as written, marked as Darija`);
    check(lang === "fr" ? m.firstTr.includes("« Oui, bien reçu") && m.firstTr.includes("Traduit de la darija") : m.firstTr.includes("“Yes, received") && m.firstTr.includes("Translated from Darija"), `${at}: Darija is translated and says so`);
    check(lang === "fr" ? m.frTr === null : m.frTr.includes("Translated from French"), `${at}: the French message is translated only on the English page`);
    check(m.by === (lang === "fr" ? "Une cliente, message partagé sur Instagram" : "A client, message shared on Instagram"), `${at}: no name, says where it was shared (${m.by})`);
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
process.exit(done() ? 1 : 0);
