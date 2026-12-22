// "Voir sur mon mur" (CON-386) in a real browser, fr and en: a computer shows no button; an
// Android phone gets a 44 px button whose tap asks for Scene Viewer with the chosen mirror's GLB;
// an iPhone gets one that opens the USDZ in Quick Look; a phone Scene Viewer sent back is told
// AR could not open. Each file the button asks for is fetched and must be a real model file.
// Real AR cannot be checked here: that needs a Galaxy A and an iPhone in hand.
// The button ships off (NEXT_PUBLIC_AR_WALL, ADR 0036): pass "off" for a build without the flag,
// and the script checks no phone gets a button while the files still answer.
// Usage: node scripts/e2e/ar-button.mjs http://localhost:3112 390 844 [on|off]
import { open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", w = "390", h = "844", state = "on"] = process.argv.slice(2);
const SLUG = "miroir-organique-laiton";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-A256B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const LABEL = { fr: "Voir sur mon mur", en: "See it on my wall" };
const FAILED = { fr: "n’a pas pu s’ouvrir", en: "could not open" };
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${w}x${h} ${what}`); if (!ok) bad++; };

async function file(url, type) {
  const r = await fetch(new URL(url, base));
  const bytes = new Uint8Array(await r.arrayBuffer());
  const magic = type === "glb" ? bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46 : bytes[0] === 0x50 && bytes[1] === 0x4b;
  return r.ok && magic && r.headers.get("cache-control")?.includes("immutable") ? bytes.length : 0;
}

if (state === "off") {
  for (const lang of ["fr", "en"]) {
    for (const [name, ua] of [["Android", ANDROID], ["iPhone", IPHONE]]) {
      const b = await open(+w, +h);
      await b.send("Emulation.setUserAgentOverride", { userAgent: ua });
      if (name === "iPhone") await b.init("(()=>{const s=DOMTokenList.prototype.supports;DOMTokenList.prototype.supports=function(t){return t==='ar'||s.call(this,t)}})()");
      await b.go(`${base}/${lang}/produit/${SLUG}${name === "Android" ? "#ar-indisponible" : ""}`);
      check(await b.ev("document.querySelectorAll('.ar-open, .ar-failed').length === 0"), `${lang} ${name}, flag off: no AR button, no note`);
      check(b.errors.length === 0, `${lang} ${name}, flag off: no console error ${b.errors.join(" | ")}`);
      b.close();
    }
  }
  check((await file("/ar/mirror.glb?s=round&w=60&h=60&f=oak&v=1", "glb")) > 0 && (await file("/ar/mirror.usdz?s=round&w=60&h=60&f=oak&v=1", "usdz")) > 0, "flag off: the files still answer");
  process.exit(bad ? 1 : 0);
}

for (const lang of ["fr", "en"]) {
  const page = `${base}/${lang}/produit/${SLUG}`;
  const button = `[...document.querySelectorAll('.buy-links .ar-open')]`;

  // a computer: no button, nothing fetched
  let b = await open(+w, +h);
  await b.go(page);
  check(await b.ev(`${button}.length === 0 && !document.body.innerText.includes(${JSON.stringify(LABEL[lang])})`), `${lang} computer: no AR button`);
  check(b.errors.length === 0, `${lang} computer: no console error ${b.errors.join(" | ")}`);
  b.close();

  // an Android phone: the button, 44 px tall, and its tap asks for Scene Viewer
  b = await open(+w, +h);
  await b.send("Emulation.setUserAgentOverride", { userAgent: ANDROID, platform: "Linux armv8l" });
  const asked = [];
  await b.send("Page.enable");
  b.on("Page.frameRequestedNavigation", (p) => asked.push(p.url));
  await b.go(page);
  const box = await b.ev(`(()=>{const e=${button}[0];if(!e)return null;const r=e.getBoundingClientRect();return {h:r.height,text:e.innerText.trim(),desc:document.getElementById(e.getAttribute('aria-describedby'))?.textContent}})()`);
  check(box?.text === LABEL[lang] && box.h >= 44, `${lang} Android: "${box?.text}" button, ${box?.h} px tall`);
  check(!!box?.desc, `${lang} Android: the button says what it does to a screen reader ("${box?.desc}")`);
  await b.shot(`${process.env.TMPDIR ?? "/tmp"}/ar-${lang}-${w}.png`);
  await b.ev(`${button}[0].click()`);
  await sleep(800);
  const intent = asked.find((u) => u.startsWith("intent://")) ?? "";
  const glb = decodeURIComponent(intent.match(/[?&]file=([^&#]+)/)?.[1] ?? "");
  check(intent.includes("scene-viewer") && intent.includes("enable_vertical_placement=true") && intent.includes("resizable=false"), `${lang} Android: the tap asks for Scene Viewer on the wall at real size`);
  check(glb.startsWith(base) && (await file(glb, "glb")) > 0, `${lang} Android: the GLB it names is served (${glb.replace(base, "")})`);
  b.close();

  // Scene Viewer sent a phone without AR back: it is told so, and gets no button
  b = await open(+w, +h);
  await b.send("Emulation.setUserAgentOverride", { userAgent: ANDROID, platform: "Linux armv8l" });
  await b.go(`${page}#ar-indisponible`);
  check(await b.ev(`document.querySelector('.ar-failed')?.innerText.includes(${JSON.stringify(FAILED[lang])}) && ${button}.length === 0 && location.hash === ''`), `${lang} Android without AR: the page says AR could not open`);
  b.close();

  // an iPhone: Quick Look takes <a rel="ar">; the tap opens the USDZ, at real size
  b = await open(+w, +h);
  await b.send("Emulation.setUserAgentOverride", { userAgent: IPHONE, platform: "iPhone" });
  await b.init(`(()=>{const s=DOMTokenList.prototype.supports;DOMTokenList.prototype.supports=function(t){return t==='ar'||s.call(this,t)};const c=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.rel==='ar'){window.__ar={href:this.getAttribute('href'),img:this.firstElementChild?.tagName};return}return c.call(this)}})()`);
  await b.go(page);
  await b.ev(`${button}[0]?.click()`);
  const ql = await b.ev("window.__ar ?? null");
  check(ql?.img === "IMG" && ql.href.includes("/ar/mirror.usdz?") && ql.href.endsWith("#allowsContentScaling=0"), `${lang} iPhone: the tap opens Quick Look with the USDZ`);
  check(ql && (await file(ql.href.split("#")[0], "usdz")) > 0, `${lang} iPhone: the USDZ is served`);
  b.close();
}
process.exit(bad ? 1 : 0);
