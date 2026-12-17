import { open, sleep } from "./browser.mjs";
const [base, w, h, rate, rounds] = process.argv.slice(2);
const REC = `window.__ev=[];const d=(t)=>t&&t.closest?((t.closest('[data-add],[data-add-open],[data-remove],button,html')||t).outerHTML||'').slice(0,90):String(t);
for(const k of ['pointerdown','pointerup','click'])addEventListener(k,e=>__ev.push([Math.round(performance.now()),k,Math.round(performance.now()-e.timeStamp),d(e.target)]),true);
new PerformanceObserver(l=>l.getEntries().forEach(e=>__ev.push([Math.round(e.startTime),'LONG',Math.round(e.duration)]))).observe({type:'longtask',buffered:true});
addEventListener('DOMContentLoaded',()=>{const t=setInterval(()=>{const b=document.querySelector('[data-add-open]');if(b&&Object.keys(b).some(k=>k.startsWith('__reactProps'))){__ev.push([Math.round(performance.now()),'HYDRATED']);clearInterval(t)}},20)});`;
for (let n = 0; n < +rounds; n++) {
  const b = await open(+w, +h); await b.init(REC); await b.send("Emulation.setCPUThrottlingRate", { rate: +rate });
  const press = async (sel) => { const at = await b.ev(`(()=>{const e=document.querySelector('${sel}');if(!e)return null;e.scrollIntoView({block:'center'});return 1})()`); if (!at) return "missing"; await sleep(500);
    const p = await b.ev(`(()=>{const e=document.querySelector('${sel}');if(!e)return null;const r=e.getBoundingClientRect();const x=r.left+Math.min(r.width/2,60),y=r.top+r.height/2,t=document.elementFromPoint(x,y);return {x,y,ok:!!t&&e.contains(t)}})()`); if (!p) return "gone"; if (!p.ok) return "covered";
    for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 }); return "clicked"; };
  await b.go(`${base}/fr/configurateur?r=living&s=arch&w=80&h=160&f=brass&y=100&fresh=1`, { wait: 0 });
  for (let i = 0; i < 80 && !(await b.ev(`!!document.querySelector('.studio-view canvas')`)); i++) await sleep(250);
  await sleep(2500);
  const out = [];
  const opened = async () => { const r = await press('[data-add-open]'); const ok = await b.wait(`!!document.querySelector('[data-add]:not([data-add-open])')`, 5000); out.push(`open ${r} ${ok ? "ok" : "LOST"}`); return ok; };
  let pieces = 1;
  for (const k of ["neon", "art", "wallpaper"]) {
    if (!(await opened()) && !(await opened())) break;
    const r = await press(`[data-add="${k}"]`); pieces++;
    const ok = await b.wait(`+document.querySelector('[data-wall-pieces]')?.dataset.wallPieces === ${pieces}`, 6000); out.push(`${k} ${r} ${ok ? "ok" : "LOST"}`); if (!ok) { out.push("note: " + await b.ev(`document.querySelector('.onwall [role=status]')?.textContent`)); break; } await sleep(700);
  }
  console.log(`round ${n + 1}: ${out.join(" | ")}`);
  if (out.some((o) => /LOST|missing|gone|covered/.test(o))) console.log((await b.ev(`JSON.stringify(__ev.filter(e=>e[1]!=='LONG'||e[2]>400))`)).replace(/\],\[/g, "]\n  ["));
  b.close(); await sleep(500);
}
process.exit(0);
