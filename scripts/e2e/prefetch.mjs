// Prefetch that fits the connection (CON-378): on mobile, Save-Data or a weak connection no link prefetches
// its page just for being on screen; a touch, a hover or keyboard focus on a link still prefetches it,
// and the tap then opens the page. On desktop with a good connection, and in a browser that says nothing about its
// connection (iPhone Safari), visible links prefetch as before.
// Needs a production build (Next prefetches only there).
// usage: node scripts/e2e/prefetch.mjs http://localhost:3112 390 844
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", w = "390", h = "844"] = process.argv.slice(2);
const phone = +w < 600;
const { check, done } = checker();

// navigator.connection as each kind of phone reports it; "none" is a browser without the API
const CONN = {
  "save-data": { saveData: true, effectiveType: "4g", downlink: 10 },
  "weak 4G": { saveData: false, effectiveType: "4g", downlink: 0.8 },
  // what Chrome reports before it has measured the network (and on CI): must keep viewport prefetch
  unmeasured: { saveData: false, effectiveType: "4g", downlink: 1.5 },
  "3g": { saveData: false, effectiveType: "3g", downlink: 0.7 },
  good: { saveData: false, effectiveType: "4g", downlink: 10 },
  none: null,
};
const pin = (c) => `(() => {
  const c = ${JSON.stringify(c)};
  const v = c && { ...c, addEventListener() {}, removeEventListener() {} };
  Object.defineProperty(Navigator.prototype, "connection", { configurable: true, get: () => v ?? undefined });
})()`;

async function page(conn, path) {
  const b = await open(+w, +h);
  const prefetched = [];
  b.on("Network.requestWillBeSent", (p) => {
    const hdr = Object.fromEntries(Object.entries(p.request.headers).map(([k, v]) => [k.toLowerCase(), v]));
    if (hdr["next-router-prefetch"] === "1") prefetched.push(new URL(p.request.url).pathname);
  });
  await b.send("Network.enable");
  // a headless page never has the window's focus, so focus() would not fire a focus event without this
  await b.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  if (phone) await b.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await b.init(pin(CONN[conn]));
  await b.go(base + path, { wait: 0 });
  await b.wait("document.readyState === 'complete'", 15000);
  // Next starts viewport prefetches right after hydration; 3 s is far more than it needs on a fast machine
  await sleep(3000);
  return { b, prefetched };
}

/** the first visible product card link that has not been prefetched; scrolled into the middle */
async function card(b, prefetched, skip = []) {
  return b.ev(`(()=>{
    const done=${JSON.stringify([...prefetched, ...skip])};
    const a=[...document.querySelectorAll('a.pcard')].find((x)=>!done.some((p)=>p.startsWith(x.getAttribute('href'))));
    if(!a)return null;
    a.scrollIntoView({block:'center',behavior:'instant'});
    const r=a.getBoundingClientRect();
    return {href:a.getAttribute('href'),x:r.left+r.width/2,y:r.top+Math.min(r.height/2,80)};
  })()`);
}
const wasPrefetched = async (prefetched, href, ms = 4000) => {
  for (let t = 0; t < ms; t += 100) { if (prefetched.some((p) => p.startsWith(href))) return true; await sleep(100); }
  return false;
};

// 1. weak connections: nothing prefetches for being visible; intent still prefetches; the tap opens the page
for (const conn of ["save-data", "weak 4G", "3g"]) {
  const { b, prefetched } = await page(conn, "/fr/catalogue");
  check(prefetched.length === 0, `${conn}, ${w}px: no viewport prefetch on the catalogue (${prefetched.length} requests)`);
  // scrolling brings new cards into view: still nothing
  await b.wheel(1200); await sleep(1500);
  check(prefetched.length === 0, `${conn}, ${w}px: still none after scrolling (${prefetched.length})`);
  if (conn === "save-data") {
    // intent: a touch on a phone, a resting mouse on a desktop
    const a = await card(b, prefetched);
    await sleep(300);
    if (phone) await b.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: a.x, y: a.y }] });
    else await b.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: a.x, y: a.y });
    check(await wasPrefetched(prefetched, a.href), `${conn}, ${w}px: ${phone ? "a touch" : "a hover"} prefetches ${a.href}`);
    const others = prefetched.filter((p) => !p.startsWith(a.href)).length;
    check(others === 0, `${conn}, ${w}px: and only that page (${others} others)`);
    if (phone) await b.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    else for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x: a.x, y: a.y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
    // on the phone the tap is the touch: Chrome turns touchStart+touchEnd into a click
    const opened = await b.wait(`location.pathname === ${JSON.stringify(a.href)}`, 8000);
    check(opened, `${conn}, ${w}px: the ${phone ? "tap" : "click"} opens ${a.href} (at ${await b.url()})`);
    check(await b.wait("!!document.querySelector('h1')?.textContent.trim()", 8000), `${conn}, ${w}px: the product page shows its title`);
    // keyboard: focus alone prefetches (Tab to a link, then Enter)
    await b.go(base + "/fr/catalogue", { wait: 0 });
    await b.wait("document.readyState === 'complete'", 15000); await sleep(2500);
    prefetched.length = 0;
    const k = await card(b, prefetched, [a.href]);
    await b.ev(`document.querySelector('a.pcard[href=${JSON.stringify(k.href)}]').focus()`);
    check(await wasPrefetched(prefetched, k.href), `${conn}, ${w}px: keyboard focus prefetches ${k.href}`);
  }
  b.close();
}

// 2. Good and unknown connections still wait for intent on phones.
for (const conn of ["good", "unmeasured", "none"]) {
  for (const path of ["/fr", "/fr/catalogue"]) {
    const { b, prefetched } = await page(conn, path);
    if (phone) {
      check(prefetched.length === 0, `${conn}, ${w}px: no speculative page downloads on ${path}`);
      b.close();
      continue;
    }
    // a busy runner can take longer than page()'s 3 s to start them
    for (let t = 0; t < 15000 && !prefetched.length; t += 200) await sleep(200);
    check(prefetched.length > 0, `${conn}, ${w}px: visible links on ${path} prefetch as before (${prefetched.length} requests)`);
    b.close();
  }
}

process.exit(done() ? 1 : 0);
