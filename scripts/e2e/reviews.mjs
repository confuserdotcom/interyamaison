// Browser test for the reviews on the home page: the real Google score, the
// review in its own words (Arabic, right to left) with a translation, and the
// link to the Google listing. Needs a running build, then:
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
