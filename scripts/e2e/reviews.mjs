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
      const s=document.querySelector('.home-reviews');
      const own=s.querySelector('.review-own'), tr=s.querySelector('.review-tr'), link=s.querySelector('a.link-more');
      const box=(e)=>{const r=e.getBoundingClientRect();return {l:r.left,r:r.right,w:r.width,h:r.height}};
      const st=getComputedStyle(own);
      return {h:s.querySelector('h2')?.textContent, score:s.querySelector('.home-reviews-score')?.textContent,
        items:s.querySelectorAll('.home-reviews-list li').length,
        own:own?.textContent, ownLang:own?.lang, ownDir:own?.dir, ownAlign:st.textAlign, ownDirection:st.direction,
        ownBox:box(own), sec:box(s), tr:tr?.textContent, href:link?.href, target:link?.target, rel:link?.rel,
        overflow:document.documentElement.scrollWidth>innerWidth,
        by:s.querySelector('.review-by')?.textContent, ownStart:Math.abs(box(own).l-box(s.querySelector('.home-reviews-list')).l),
        opacity:getComputedStyle(s.querySelector('.home-reviews-list li')).opacity}})()`);
    check(r.h === (lang === "fr" ? "Ce qu’en disent nos clients" : "What our clients say"), `${at}: section has a heading (${r.h})`);
    check(r.score.includes(lang === "fr" ? "5,0" : "5.0") && r.score.includes("2"), `${at}: shows the real Google score and count (${r.score.trim()})`);
    check(r.items === 1, `${at}: only the one review that has words`);
    check(r.own === "صراحة مرايات زوينين وتعاملهم زوين", `${at}: the review is quoted in its own words`);
    check(r.ownLang === "ar" && r.ownDir === "rtl" && r.ownDirection === "rtl", `${at}: the Arabic reads right to left`);
    check(r.ownBox.r <= r.sec.r + 1 && r.ownBox.l >= r.sec.l - 1 && r.ownBox.h > 0, `${at}: the quote stays inside the section`);
    check(lang === "fr" ? r.tr.includes("« Franchement, de beaux miroirs") : r.tr.includes("“Honestly, lovely mirrors"), `${at}: translated in the page's language with its own quote marks`);
    check(r.href === "https://www.google.com/maps?cid=14109861533453234380" && r.target === "_blank" && r.rel.includes("noopener"), `${at}: links to the Google listing in a new tab`);
    check(r.by.endsWith(lang === "fr" ? "إيمان, sur Google" : "إيمان, on Google"), `${at}: the author line reads cleanly (${r.by})`);
    check(r.ownStart < 2, `${at}: the quote lines up with the column, not floating mid-way (${r.ownStart.toFixed(0)}px off)`);
    check(!r.overflow, `${at}: no sideways scroll`);
    check(+r.opacity > 0.9, `${at}: the review is visible (opacity ${r.opacity})`);

    // the clients' messages shared on Instagram, under the Google review
    await b.ev(`document.querySelector('.home-messages').scrollIntoView({block:'center',behavior:'instant'})`);
    await sleep(600);
    if (shots) await b.shot(`${shots}/messages-${lang}-${w}.png`);
    const m = await b.ev(`(()=>{
      const s=document.querySelector('.home-reviews'), list=s.querySelector('.home-messages');
      const lis=[...list.querySelectorAll('li')], sec=s.getBoundingClientRect();
      const tops=new Set(lis.map(li=>Math.round(li.getBoundingClientRect().top)));
      const frMsg=lis.find(li=>li.querySelector('.message-own').lang==='fr');
      const ig=[...s.querySelectorAll('a.link-more')].find(a=>a.href.includes('instagram.com'));
      return {h:s.querySelector('.home-messages-h')?.textContent, n:lis.length,
        first:lis[0].querySelector('.message-own').textContent, firstLang:lis[0].querySelector('.message-own').lang,
        firstTr:lis[0].querySelector('.review-tr')?.textContent, by:lis[0].querySelector('.review-by').textContent,
        frTr:frMsg?.querySelector('.review-tr')?.textContent ?? null,
        inside:lis.every(li=>{const r=li.getBoundingClientRect();return r.left>=sec.left-1&&r.right<=sec.right+1}),
        rows:tops.size, cols:lis.length/tops.size,
        lines:getComputedStyle(lis[3].querySelector('.message-own')).whiteSpace,
        ig:ig?.href, igTarget:ig?.target, igRel:ig?.rel,
        overflow:document.documentElement.scrollWidth>innerWidth}})()`);
    check(m.h === (lang === "fr" ? "Et dans nos messages" : "And in our messages"), `${at}: messages have their own heading (${m.h})`);
    check(m.n === 5, `${at}: five client messages (${m.n})`);
    check(m.first === "Oui bien recu tbarkallah 3likom waslat okifma kant matwa93aha" && m.firstLang === "ary-Latn", `${at}: the first message is quoted as written, marked as Darija`);
    check(lang === "fr" ? m.firstTr.includes("« Oui, bien reçu") && m.firstTr.includes("Traduit de la darija") : m.firstTr.includes("“Yes, received") && m.firstTr.includes("Translated from Darija"), `${at}: Darija is translated and says so`);
    check(lang === "fr" ? m.frTr === null : m.frTr.includes("Translated from French"), `${at}: the French message is translated only on the English page`);
    check(m.by === (lang === "fr" ? "Une cliente, message partagé sur Instagram" : "A client, message shared on Instagram"), `${at}: no name, says where it was shared`);
    check(m.lines === "pre-line", `${at}: two messages sent one after the other stay on two lines`);
    check(m.inside && !m.overflow, `${at}: cards stay inside the section, no sideways scroll`);
    check(w < 600 ? m.cols === 1 : m.cols >= 2, `${at}: ${m.cols.toFixed(1)} cards per row`);
    check(m.ig === "https://www.instagram.com/stories/highlights/18486345814057826/" && m.igTarget === "_blank" && m.igRel.includes("noopener"), `${at}: links to the Instagram highlight in a new tab`);

    // the link is reachable with the keyboard alone
    await b.ev(`document.querySelector('.home-reviews h2').setAttribute('tabindex','-1'),document.querySelector('.home-reviews h2').focus()`);
    let reached = false;
    for (let i = 0; i < 6 && !reached; i++) {
      await b.key("Tab");
      reached = await b.ev(`document.activeElement?.classList.contains('link-more') && document.activeElement.closest('.home-reviews') !== null`);
    }
    check(reached, `${at}: Tab reaches the Google link`);
    const ring = await b.ev(`(()=>{const s=getComputedStyle(document.activeElement);return s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0||s.boxShadow!=='none'})()`);
    check(ring, `${at}: the focused link shows a focus ring`);
    check(b.errors.length === 0, `${at}: no errors in the console${b.errors.length ? ` (${b.errors[0]})` : ""}`);
    b.close();
  }
}
done();
