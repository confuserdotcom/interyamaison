// Browser test for the client's facts on the live pages: logo, favicon, contact,
// showroom, WhatsApp, structured data. Needs a running build, then:
//   node scripts/e2e/site-facts.mjs http://localhost:3112
import { checker, open } from "./browser.mjs";

const [base] = process.argv.slice(2);
const { check, done } = checker();
const MAPS = "https://maps.app.goo.gl/GvjZSDx8rQYPTu9d6"; // the atelier's own page, given by the owner (CON-292)

for (const [w, h] of [[1440, 900], [390, 844]]) {
  for (const lang of ["fr", "en"]) {
    const b = await open(w, h);
    const tag = `${lang} ${w}px`;
    for (const path of ["", "/contact", "/showroom", "/pieces/salon"]) {
      await b.go(`${base}/${lang}${path}`);
      const r = await b.ev(`(async()=>{
        const logo=document.querySelector('.site-wordmark [role=img]'), foot=document.querySelector('.site-footer');
        const nav=document.querySelector('.site-header-row').getBoundingClientRect();
        const ld=[...document.querySelectorAll('script[type="application/ld+json"]')].map(s=>{try{return JSON.parse(s.textContent)}catch{return 'BAD'}});
        const icon=document.querySelector('link[rel~="icon"]');
        return {title:document.title,logoOk:!!logo&&logo.getAttribute('aria-label')==='Interya'&&logo.getBoundingClientRect().width>0,logoH:logo?.getBoundingClientRect().height,
          footOk:!!foot&&foot.getBoundingClientRect().height>0,navH:nav.height,overflow:document.documentElement.scrollWidth>innerWidth,
          maison:document.body.innerText.includes('Maison'),ld,icon:icon?.getAttribute('href'),
          wa:[...document.querySelectorAll('a[href*="wa.me"]')].map(a=>a.href),
          text:document.querySelector('main')?.innerText||document.body.innerText}})()`);
      const at = `${tag} ${path || "/"}`;
      check(r.logoOk && r.logoH >= 20 && r.logoH <= 42, `${at}: header wordmark shows (${r.logoH}px tall)`);
      check(r.footOk, `${at}: footer shows`);
      const extra = await b.ev(`[...document.querySelectorAll('.site-footer a')].map(a=>a.href).filter(h=>/^tel:|instagram|facebook|tiktok/.test(h))`);
      check(extra.length === 0, `${at}: no phone number or social link in the footer (${extra})`);
      check(r.navH < 90, `${at}: header stays on one line (${Math.round(r.navH)}px)`);
      check(!r.overflow, `${at}: no sideways scroll`);
      check(/Interya/.test(r.title) && !/Maison/.test(r.title) && !r.maison, `${at}: says Interya, never Interya Maison`);
      const shop = r.ld.find((x) => x && x["@type"] === "HomeGoodsStore");
      check(!r.ld.includes("BAD") && shop && shop.telephone === "+212713520615" && shop.address.streetAddress === "Bd Mbarek Bekkay", `${at}: valid shop structured data`);
      check(!!r.icon, `${at}: favicon declared (${r.icon})`);
      if (path === "/contact") {
        const own = await b.ev(`[...document.querySelectorAll('main a')].map(a=>a.href)`);
        check(own.some((h) => h.startsWith("tel:")) && ["instagram", "facebook", "tiktok"].every((s) => own.some((h) => h.includes(s))), `${at}: phone numbers and social pages are here`);
        check(r.wa.length > 0 && r.wa.every((x) => x.startsWith("https://wa.me/212713520615")), `${at}: WhatsApp link to 212713520615`);
        check(r.text.includes("Bd Mbarek Bekkay, Oujda"), `${at}: shows the address`);
        check(lang === "fr" ? r.text.includes("Vendredi : fermé") : r.text.includes("Friday: closed"), `${at}: shows the hours with Friday closed`);
        const maps = await b.ev(`[...document.querySelectorAll('a')].find(a=>a.textContent.includes('Bd Mbarek Bekkay'))?.href`);
        check(maps === MAPS, `${at}: address opens the atelier's Google Maps page`);
      }
      if (path === "/showroom") {
        check(r.text.includes("Bd Mbarek Bekkay, Oujda") && (lang === "fr" ? r.text.includes("10h30") : r.text.includes("10:30")), `${at}: showroom shows address and hours`);
        const dir = await b.ev(`[...document.querySelectorAll('a.btn')].find(a=>a.href==='${MAPS}')?.href`);
        check(!!dir, `${at}: directions button opens the same page`);
      }
    }
    // favicon file is served
    const st = await b.ev(`fetch('/icon.svg').then(r=>r.status+' '+r.headers.get('content-type'))`);
    check(st.startsWith("200") && st.includes("svg"), `${tag}: /icon.svg served (${st})`);
    const ap = await b.ev(`fetch('/apple-icon.png').then(r=>r.status)`);
    check(ap === 200, `${tag}: /apple-icon.png served`);
    check(b.errors.length === 0, `${tag}: no console errors${b.errors.length ? ": " + b.errors.join(" | ") : ""}`);
    b.close();
  }
}
process.exit(done() ? 1 : 0);
