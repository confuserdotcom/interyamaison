// node scripts/e2e/page-tools.mjs http://localhost:3137
import { checker, open, sleep } from "./browser.mjs";

const base = process.argv[2] ?? "http://localhost:3112";
const { check, done } = checker();
async function test(w, h, lang) {
  const b = await open(w,h,{reduce:w === 320});
  const tools = 'document.querySelector(".page-tools")';
  const shot = async name => { if (process.env.SHOTS_DIR) await b.shot(`${process.env.SHOTS_DIR}/${name}-${w}.png`); };
  const clear = `[...${tools}.querySelectorAll("button")].every(button=>{
    const r=button.getBoundingClientRect();
    return r.width >= 44 && r.height >= 44 && button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  })`;
  try {
    await b.go(`${base}/${lang}`);
    await b.wait('document.querySelector(".site-header .appearance")?.tapsLive === true', 15000);
    check(await b.ev(`${tools}.inert && getComputedStyle(${tools}).visibility === "hidden"`), w+" hidden at top");
    await b.ev('document.querySelector(".looks-walls").scrollIntoView({block:"center"}); true');
    await sleep(1200);
    check(await b.ev(`document.querySelector(".site-header").hasAttribute("data-hidden") && ${clear}`),w+" two reachable targets while the header is hidden");
    check(await b.ev(`${tools}.getBoundingClientRect().bottom <= document.querySelector("#teintes .looks-bar").getBoundingClientRect().top`),w+" wood swatches are clear");
    if (w >= 1920) {
      const size = await b.ev(`${tools}.querySelector(".back-top").offsetHeight`);
      check(size >= 60, w+" scales the top button ("+size+"px)");
    }
    await shot("wood");
    const y = await b.ev("scrollY");
    await b.click(".page-tools .appearance",{block:"nearest"});
    await sleep(600);
    check(await b.ev(`scrollY === ${y} && document.documentElement.dataset.appearance === "dark" && ${clear}`),w+" theme changes in place");
    await shot("dark");
    await b.ev("scrollBy(0,-80); true");
    await sleep(500);
    check(await b.ev(clear),w+" controls stay reachable when scrolling up");
    await b.click(".back-top",{block:"nearest"});
    check(await b.wait(`scrollY === 0 && ${tools}.inert && document.activeElement.matches(".site-wordmark")`),w+" top restores keyboard focus");
    if(w===390){
      await b.go(base+(await b.ev('document.querySelector(".shelf-link").pathname')));
      await b.wait('document.querySelector(".buybox")?.tapsLive', 15000);
      await b.ev('document.querySelector(".buy-now").scrollIntoView({block:"center"}); true');
      await sleep(500);
      await b.ev("scrollBy(0,700); true");
      await b.wait('!!document.querySelector(".sticky-buy[data-on]")',2000);
      await sleep(1100);
      await shot("product");
      check(await b.ev(`${clear} && (!!document.querySelector(".sticky-buy[data-on]") && ${tools}.getBoundingClientRect().bottom <= document.querySelector(".sticky-buy").getBoundingClientRect().top)`),w+" product controls clear");
    }
  } finally { b.close(); }
}
await Promise.all([test(1440,900,"en"),test(390,844,"fr"),test(320,740,"en")]);
await test(1920,1080,"fr");
await test(2560,1440,"en");
await test(3840,2160,"fr");
process.exit(done()?1:0);
