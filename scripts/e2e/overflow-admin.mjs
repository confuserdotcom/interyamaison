// Overflow check (CON-136): signs in as the seeded owner, loads demo data on the LOCAL database,
// visits every admin page and fails when any text or box spills out of the box that holds it.
// On a phone it also fails when something to tap is smaller than 44 px (CON-186).
// Browser zoom shrinks the CSS viewport, so zoom is tested by width: a 1440×900 window at
// 125% is 1152×720, at 150% is 960×600, at 200% is 720×450.
//   npm run db:seed-users && node scripts/e2e/overflow-admin.mjs http://localhost:3112 1152 720 [fr|en]
// SHOTS=<dir> saves a screenshot of each page that overflows.
import { readFileSync, mkdirSync } from "node:fs";
import { open, sleep, checker } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
if (!/^http:\/\/localhost:\d+$/.test(base)) throw new Error("the overflow check runs against a local server only");
const w = Number(W), h = Number(H);
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const b = await open(w, h);
await b.go(`${base}/admin/login`);
await b.fill('input[name="email"]', team.owner.email);
await b.fill('input[name="password"]', team.owner.password);
await b.click("[data-login]");
await b.wait("location.pathname === '/admin/mfa'");
await b.fill('input[name="code"]', await freshCode(team.owner.totpSecret));
await b.click("[data-verify]");
check(await b.wait("location.pathname === '/admin'"), "signed in");

// English labels are often longer or shorter: the language is this device's cookie (lib/admin/lang.ts)
await b.ev(`document.cookie = "adm-lang=${lang}; Path=/admin; SameSite=Lax"`);

// demo data so lists and cards hold real, long text (local DB only, guarded above)
await b.go(`${base}/admin/settings/demo`);
if (await b.ev("document.querySelector('[data-demo]')?.dataset.demo === 'empty'")) {
  await b.click("[data-demo-load]");
  await b.wait("document.querySelector('[data-demo]')?.dataset.demo === 'loaded'", 60000);
}

// the same pages as the UX audit (audit-admin.mjs), plus one detail page of each kind
const lists = ["", "/requests", "/demandes", "/quotes", "/orders", "/orders?f=source:site", "/production", "/deliveries", "/calendar",
  "/invoices", "/sav", "/reviews", "/clients", "/stock", "/stock/commandes", "/stock/suppliers", "/stock/inventaire",
  "/produits", "/produits/studio", "/boutique", "/journal", "/dashboard", "/menu", "/search", "/notifications", "/settings", "/settings/users",
  "/settings/services", "/settings/automations", "/settings/billing", "/settings/ai", "/settings/assistant", "/settings/history",
  // the kit's record page (CON-182): only there when the server runs with ADMIN_PREVIEW=1
  ...(process.env.ADMIN_PREVIEW === "1" ? ["/preview/record"] : [])];
const details = { "/requests": "/admin/requests/", "/quotes": "/admin/quotes/", "/orders": "/admin/orders/", "/orders?f=source:site": "/admin/commandes/",
  "/sav": "/admin/sav/", "/clients": "/admin/clients/", "/stock": "/admin/stock/", "/stock/commandes": "/admin/stock/commandes/", "/produits": "/admin/produits/" };

// What the eye sees as "spilling out": a line of text, or a drawn box (a pill, a button, a
// card), that reaches past the nearest box drawn around it (one with a border, a background
// or a shadow). The walk up stops at a box that scrolls or clips on purpose (a table in a
// scroller, a truncated line with an ellipsis, screen-reader-only text). Plain wrappers are
// not boxes, so a button that widens its tap area with a negative margin is not flagged.
const FIND = `(()=>{
  const drawn=(s)=>s.display!=='inline'&&(parseFloat(s.borderLeftWidth)>0||parseFloat(s.borderRightWidth)>0||
    (s.backgroundColor!=='rgba(0, 0, 0, 0)'&&s.backgroundColor!=='transparent')||s.backgroundImage!=='none'||s.boxShadow!=='none');
  const clips=(s)=>s.overflowX!=='visible';
  const name=(e)=>{const cls=(typeof e.className==='string'?e.className:'').split(' ').filter((c)=>c&&!/^x[a-z0-9]{5,}$/.test(c)).slice(0,3).join('.');
    return e.tagName.toLowerCase()+(cls?'.'+cls:'');};
  // the nearest drawn box around e, or null when a clipping or scrolling box comes first
  const holder=(e)=>{for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p);
    if(s.display==='contents')continue; if(drawn(s))return clips(s)?null:p; if(clips(s))return null;} return null;};
  const hits=new Map();
  const note=(box,what,r)=>{const b=box.getBoundingClientRect();const over=Math.round(Math.max(r.right-b.right,b.left-r.left));
    if(over>1&&!hits.has(box))hits.set(box,name(box)+' +'+over+'px: '+what);};
  const shown=(e)=>{const s=getComputedStyle(e);return s.visibility!=='hidden'&&s.opacity!=='0';};
  const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  for(let t=walk.nextNode();t;t=walk.nextNode()){
    const text=t.textContent.trim(); const e=t.parentElement;
    if(!text||!e||e.closest('svg,canvas,script,style,template,[data-overflow-ok]')||!shown(e))continue;
    const box=holder(t.parentElement===e?{parentElement:e}:e); if(!box)continue;
    const range=document.createRange(); range.selectNodeContents(t);
    for(const r of range.getClientRects()){ if(r.width>0) note(box,'"'+text.replace(/\\s+/g,' ').slice(0,50)+'"',r); }
  }
  for(const e of document.body.querySelectorAll('*')){
    if(e.closest('svg,canvas,[data-overflow-ok]'))continue;
    const s=getComputedStyle(e); if(!drawn(s)||s.position==='fixed'||s.position==='absolute'||!shown(e))continue;
    const r=e.getBoundingClientRect(); if(r.width===0||r.height===0)continue;
    const box=holder(e); if(box) note(box,name(e)+' "'+(e.innerText||'').trim().replace(/\\s+/g,' ').slice(0,40)+'"',r);
    // the page canvas clips (it has a background and a rounded corner), so the walk above stops
    // there and a card cut off at the screen's edge went unseen: a drawn box with no scroller
    // between it and the canvas must fit inside the canvas
    else { const canvas=e.closest('.astryx-layout-content');
      if(canvas&&canvas!==e){let scroller=false;for(let p=e.parentElement;p&&p!==canvas;p=p.parentElement){const ps=getComputedStyle(p);if(ps.display!=='contents'&&clips(ps)){scroller=true;break;}}
        if(!scroller)note(canvas,'cut off at the edge: '+name(e)+' "'+(e.innerText||'').trim().replace(/\\s+/g,' ').slice(0,40)+'"',r);} }
  }
  const out=[...hits.values()];
  const page=document.documentElement.scrollWidth-innerWidth;
  if(page>1)out.unshift('page scrolls sideways +'+page+'px');
  return out.slice(0,10);
})()`;

// CON-186: on a phone every control is a 44 px target, both ways. What counts is what the finger
// can hit: the words of a tick box, the box drawn around a text field, the row a link is stretched
// over (its ::after). A link inside a sentence is as tall as its line (WCAG 2.5.8 says the same).
const SMALL = `(()=>{
  const out=new Map();
  for(const e of document.querySelectorAll('a[href],button,[role=button],[role=tab],[role=switch],[role=checkbox],[role=combobox],input:not([type=hidden]),select,textarea,summary')){
    if(e.closest('[inert],[aria-hidden=true]')||!e.checkVisibility({opacityProperty:true,visibilityProperty:true})||e.disabled&&e.tabIndex<0)continue;
    let r=e.getBoundingClientRect(); if(!r.width||!r.height)continue;
    const s=getComputedStyle(e), tick=e.matches('[type=checkbox],[type=radio],[role=checkbox],[role=switch]');
    if(r.width<=1||r.height<=1){ if(!tick)continue; }
    if(e.tagName==='A'&&s.display==='inline'&&[...e.parentElement.childNodes].some(n=>n.nodeType===3&&/[\\p{L}\\d]/u.test(n.nodeValue)))continue;
    const after=getComputedStyle(e,'::after'); if(after.content!=='none'&&after.position==='absolute'&&after.inset==='0px'&&s.position==='static')continue;
    let w=r.width,h=r.height;
    const around=tick?e.closest('label')??(e.labels?.[0]):e.matches('input,textarea')?e.closest('.astryx-text-input,label:has(> input[type=file])'):null;
    if(around){const a=around.getBoundingClientRect();w=Math.max(w,a.width);h=Math.max(h,a.height);}
    if(w<43.5||h<43.5){const k=e.tagName.toLowerCase()+' "'+((e.innerText||e.getAttribute('aria-label')||e.name||'').trim().replace(/\\s+/g,' ').slice(0,30))+'" '+Math.round(w)+'×'+Math.round(h);out.set(k,1);}
  }
  return [...out.keys()].slice(0,15);
})()`;

let langOk = true;
// records whose buttons take the tab bar's place on a phone (spec D13)
const ONE_BAR = /^\/(requests|quotes|orders|clients|commandes|sav|produits|stock|stock\/commandes)\/(?!studio$|suppliers$|inventaire$|commandes$)[^/?]+$/;
const visit = async (path) => {
  // pages are rendered on the server; half the usual wait keeps the whole sweep near a minute
  await b.go(`${base}/admin${path}`, { wait: 1500 });
  if (langOk && (await b.ev("document.documentElement.lang")) !== lang) { langOk = false; check(false, `pages are in ${lang}`); }
  // fonts change text width: measure after they are in
  await b.ev("document.fonts.ready.then(()=>true)");
  const hits = await b.ev(FIND);
  const name = (path || "/today").replace(/[/?=]/g, "_").replace(/^_/, "");
  if (hits.length && shots) await b.shot(`${shots}/${name}-${lang}-${w}.png`, { full: true });
  check(hits.length === 0, `${path || "/"} at ${w}×${h} (${lang}): nothing spills out${hits.length ? "\n      " + hits.join("\n      ") : ""}`);
  if (w < 640) {
    const bar = await b.ev(`(()=>{const seen=(s)=>!!document.querySelector(s)?.checkVisibility();const a=document.querySelector('[data-record-actions],[data-sticky-action],.savebar');const r=a?.getBoundingClientRect();
      return {tabs:seen('[data-nav="bar"]'),low:!!r&&r.left===0&&Math.round(r.width)===innerWidth&&Math.round(r.bottom)===innerHeight}})()`);
    // the product editor shows its bar only when there is something to save, to fix, or a new product:
    // a clean product rightly has none, so which product comes first must not decide the check (CON-349)
    const quiet = ONE_BAR.test(path) && path.startsWith("/produits/") && !(await b.ev("!!document.querySelector('[data-product-save]')"));
    if (quiet) check(!bar.low, `${path} (${lang}): nothing to save, so no bar at the bottom`);
    else if (ONE_BAR.test(path)) check(!bar.tabs && bar.low, `${path} (${lang}): one bar at the bottom, the record's`);
    else if (path === "") check(bar.tabs && !bar.low, `/ (${lang}): one bar at the bottom, the tabs`);
    const small = await b.ev(SMALL);
    check(small.length === 0, `${path || "/"} at ${w}×${h} (${lang}): every target is 44 px or more${small.length ? "\n      " + small.join("\n      ") : ""}`);
  }
};
for (const p of lists) {
  await visit(p);
  if (details[p]) {
    const href = await b.ev(`[...document.querySelectorAll(':is(main, [role=main]) a')].map(a=>a.getAttribute('href')).find(x=>x&&x.startsWith(${JSON.stringify(details[p])})&&!/\\/(new|nouveau|nouvelle)$/.test(x)&&!${JSON.stringify(lists)}.includes(x.replace('/admin','')))`);
    if (href) await visit(href.replace("/admin", ""));
  }
}
b.close(); await sleep(100); process.exit(done());
