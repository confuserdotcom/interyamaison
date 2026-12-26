// Tiny headless-Chrome driver for the browser tests in this folder.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Chrome on a Mac, a Windows machine or a Linux CI runner; CHROME=/path overrides them */
export const CHROME = process.env.CHROME ?? [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
].find((p) => existsSync(p));

// noWebgl: a browser with WebGL turned off, as on some old phones and locked-down machines
// keep: a profile folder that outlives this browser, so a later run comes back as the same visitor
// (the service worker's off switch, CON-381); the caller removes it
export async function open(w, h, { reduce = false, noWebgl = false, keep } = {}) {
  if (!CHROME) throw new Error("Chrome not found; set CHROME=/path/to/chrome");
  // a throwaway profile per browser, removed again when Chrome exits (they are ~100 MB each)
  const profile = keep ?? mkdtempSync(join(tmpdir(), "e2e-"));
  // a kept profile still names the port of the browser that used it last
  if (keep) rmSync(join(profile, "DevToolsActivePort"), { force: true });
  // Linux (CI) has no GPU. Recent Chrome no longer falls back to software WebGL by itself, so the
  // 3D view sometimes failed to start ("GL_VENDOR = Disabled") and studio checks failed at random
  // (CON-244). SwiftShader, Chrome's own software renderer, gives WebGL on every run.
  const linux = process.platform === "linux" ? ["--no-sandbox", "--disable-dev-shm-usage", ...(noWebgl ? [] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])] : [];
  const chrome = spawn(CHROME, ["--headless=new", ...linux, "--remote-debugging-port=0", `--user-data-dir=${profile}`, `--window-size=${w},${h}`, ...(noWebgl ? ["--disable-webgl", "--disable-3d-apis"] : []), "about:blank"], { stdio: ["ignore", "ignore", "pipe"], detached: true });
  // cleanup must never fail a test: Chrome may still be writing for a moment after the kill
  const clean = () => { if (keep) return; try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); } catch { /* left for the OS */ } };
  // Chrome runs in its own process group: killing the group also stops its helper processes.
  // Windows has no process groups (a negative pid throws), so there taskkill stops the tree;
  // without it every browser a test opened stayed running, about 100 MB each.
  let killed = false;
  const kill = () => {
    if (killed) return;
    killed = true;
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(chrome.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    else try { process.kill(-chrome.pid, "SIGKILL"); } catch { /* already gone */ }
  };
  chrome.on("exit", () => { kill(); clean(); });
  process.on("exit", () => { kill(); clean(); });
  let stderr = "";
  chrome.stderr.on("data", (d) => { stderr = (stderr + d).slice(-2000); });
  // Chrome picks a free port itself and writes it in the profile. A port picked at random here could be
  // one a browser of the same test already held: the new browser then reached the first one's page and
  // took it to another address, and the test failed on a button that "was not there" (CON-360).
  const devtoolsPort = () => { try { return Number(readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]) || 0; } catch { return 0; } };
  // a cold start on a CI runner can take well over 10 s; wait for a page target, not just the port
  let page, port = 0;
  for (let i = 0; i < 120 && !page; i++) {
    port ||= devtoolsPort();
    if (port) try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page"); } catch { /* not up yet */ }
    if (!page) await sleep(250);
  }
  if (!page) { kill(); throw new Error(`Chrome did not open a page within 30 s.\n${stderr}`); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); const errors = []; const listeners = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) pending.get(d.id)?.(d.result);
    if (d.method) for (const [method, cb] of listeners) if (method === d.method) cb(d.params);
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description?.split("\n")[0] ?? d.params.exceptionDetails.text);
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(d.params.args.map((a) => a.value ?? a.description).join(" "));
  };
  // every call gets an answer or a clear error: a Chrome that stops answering (it happened under
  // load, CON-108) used to leave a test waiting for hours with nothing in its log
  const send = (method, params = {}) => new Promise((r, reject) => {
    const n = ++id;
    const timer = setTimeout(() => { pending.delete(n); reject(new Error(`Chrome did not answer ${method} within 60 s`)); }, 60000);
    pending.set(n, (v) => { clearTimeout(timer); pending.delete(n); r(v); });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
  if (reduce) await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  // E2E_SLOW=/admin/dashboard E2E_LATENCY=4000 holds every request whose address contains that
  // path (the page and its React data) for that many ms: a slow page on a slow server or CI runner,
  // on a fast machine. A test that reads a page before it has drawn fails here first (CON-256).
  const slow = process.env.E2E_SLOW, latency = Number(process.env.E2E_LATENCY) || 3000;
  if (slow) {
    listeners.push(["Fetch.requestPaused", (p) => setTimeout(() => send("Fetch.continueRequest", { requestId: p.requestId }).catch(() => {}), latency)]);
    await send("Fetch.enable", { patterns: [{ urlPattern: `*${slow}*`, requestStage: "Request" }] });
  }
  // a DOM node can't be returned by value: ask for !!el, never el (it would come back undefined)
  const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true }))?.result?.value;
  // where the page is, for a "not found" error: "no field input[name=email]" alone hid for days that the
  // page was /admin, a signed-in page another browser had reached on a shared port (CON-360, CON-399)
  const at = async () => ` (the page is at ${(await ev("location.pathname + location.search").catch(() => null)) ?? "an unknown address"})`;
  /**
   * waits until what `expr` finds has stopped moving: no drop-down opening or closing, and in the same place on
   * six drawn frames in a row. Frames, not milliseconds: a runner without a graphics card can draw none for a
   * second, and a place read twice in between looks still while the scroll has not begun (CON-457)
   */
  const rest = (expr) => ev(`new Promise((done)=>{const t0=performance.now();let was='',same=0;const look=()=>{const r=(${expr})?.getBoundingClientRect(),now=r?Math.round(r.x)+','+Math.round(r.y)+','+Math.round(r.height):'';const moving=document.getAnimations().some((a)=>a.effect?.pseudoElement==='::details-content');same=now===was&&!moving?same+1:0;was=now;const t=performance.now()-t0;if((same>=6&&t>500)||t>15000)done(t<=15000);else requestAnimationFrame(look)};requestAnimationFrame(look)})`);
  /** opens the studio's drop-down that holds what `expr` finds, as a visitor must before reaching it (CON-457) */
  const unfold = async (expr) => {
    const shut = await ev(`(()=>{const e=${expr};const d=e?.closest('details.fold:not([open])');if(!d||e.closest('summary'))return false;d.querySelector('summary').click();return true})()`);
    if (shut) await rest(expr);
  };
  return {
    send, ev, errors,
    /** call cb with the params of every DevTools event named method */
    on: (method, cb) => listeners.push([method, cb]),
    /** press one key the way a keyboard does (keyDown, then keyUp) */
    key: async (key, { shift = false, meta = false } = {}) => {
      const codes = { Tab: 9, Enter: 13, Escape: 27, " ": 32, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, "[": 219 };
      const letter = /^[a-z]$/i.test(key);
      const code = key === " " ? "Space" : key === "[" ? "BracketLeft" : letter ? `Key${key.toUpperCase()}` : key;
      const vk = letter ? key.toUpperCase().charCodeAt(0) : codes[key];
      const base = { key, code, windowsVirtualKeyCode: vk, modifiers: (shift ? 8 : 0) | (meta ? 4 : 0) };
      await send("Input.dispatchKeyEvent", { type: "keyDown", ...base, ...(key === "Enter" ? { text: "\r" } : key === " " ? { text: " " } : {}) });
      await send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
      await sleep(60);
    },
    type: (text) => send("Input.insertText", { text }),
    /** open a page; `wait` ms are left for it to load (0 when the test waits for something itself, e.g. `still`) */
    go: async (url, { wait = 3000 } = {}) => { await send("Page.navigate", { url: "about:blank" }); await sleep(200); await send("Page.navigate", { url }); await sleep(wait); },
    /**
     * wait until the studio's 3D view is still: it has drawn, and drawn nothing for `quiet` ms
     * (it only draws when something changes: a camera flying, a fade, a new finish arriving).
     * `set`: also wait until the room's furniture set has faded in. `min` ms first, so a change
     * just asked for has begun. Gives up after `max` ms and says so in the log; returns the ms
     * waited. Replaces fixed sleeps: fast on a quick machine, patient on a loaded one (CON-108).
     */
    still: async ({ set = false, quiet = 500, min = 200, max = 15000 } = {}) => {
      const t0 = Date.now();
      await sleep(min);
      const js = `(()=>{const d=window.__studioDrawn;return !!d&&d.last>0&&performance.now()-d.last>${quiet}&&(${!set}||d.set)})()`;
      while (Date.now() - t0 < max) { if (await ev(js)) return Date.now() - t0; await sleep(100); }
      const at = new Error().stack.split("\n")[2]?.trim().replace(/^at .*\//, "") ?? "";
      console.log(`(the 3D view was not still after ${max} ms${set ? ", or its set did not show" : ""}, at ${at}: going on)`);
      return Date.now() - t0;
    },
    wheel: (dy, x = w / 2, y = h / 2) => send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: dy }),
    /** path and query of the page now open */
    url: () => ev("location.pathname + location.search"),
    /** run `source` in every page before its own scripts (e.g. a fake clock); returns an id for `uninit` */
    init: async (source) => (await send("Page.addScriptToEvaluateOnNewDocument", { source }))?.identifier,
    uninit: (identifier) => send("Page.removeScriptToEvaluateOnNewDocument", { identifier }),
    unfold,
    rest,
    /** a real mouse click in the middle of the element (scrolled into view first; block "end" under a sticky header) */
    click: async (selector, { block = "center" } = {}) => {
      await unfold(`document.querySelector(${JSON.stringify(selector)})`);
      const find = () => ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;e.scrollIntoView({block:'${block}',behavior:'instant'});const r=e.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,fading:document.elementFromPoint(x,y)===document.documentElement}})()`);
      // a page that is still loading gets 5 s to show the element
      let box = await find();
      for (let t = 0; !box && t < 5000; t += 250) { await sleep(250); box = await find(); }
      if (!box) throw new Error(`no element ${selector}${await at()}`);
      // while a new page fades in (300 ms, longer on a slow runner) the transition lies over it and a click
      // lands on <html>: wait for the fade, as a person does, and only for that. Anything else that covers
      // the element is clicked as before, so a test still fails on it.
      for (let t = 0; box?.fading && t < 5000; t += 50) { await sleep(50); box = (await find()) ?? box; }
      // the page may still be in a scroll of its own (the studio's quote form scrolls itself into view when it
      // opens): the element moves between measuring and clicking, and the click lands beside it. So it must be
      // in the same place twice, 50 ms apart. One that never stops (a moving strip) is clicked after 3 s.
      for (let t = 0; t < 3000; t += 50) {
        await sleep(50);
        const now = (await find()) ?? box, still = Math.abs(now.x - box.x) < 1 && Math.abs(now.y - box.y) < 1;
        box = now;
        if (still) break;
      }
      for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
      await sleep(600);
    },
    /**
     * tick a checkbox with a real click, and make sure it is ticked: on a phone the studio's quote form
     * can still shift under the click (the 3D view finishing its load), and a missed tick made the form
     * refuse the request, so "the request is sent" failed now and then (CON-286). Up to 3 clicks; a retry
     * is logged, and a box that never ticks throws.
     */
    async tick(selector, opts) {
      const ticked = () => ev(`!!document.querySelector(${JSON.stringify(selector)})?.checked`);
      for (let n = 1; n <= 3; n++) {
        await this.click(selector, opts);
        if (await ticked()) return;
        console.log(`(${selector} was not ticked after click ${n}: clicking again)`);
      }
      throw new Error(`${selector} is still not ticked after 3 clicks`);
    },
    /** focus a field, clear it the way a person would, and type text into it */
    fill: async (selector, text, { clear = true } = {}) => {
      const focus = () => ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return false;e.scrollIntoView({block:'center',behavior:'instant'});e.focus();${clear ? "e.select&&e.select();" : ""}return true})()`);
      let found = await focus();
      // 15 s: the sign-in page took more than 5 on a busy runner
      for (let t = 0; !found && t < 15000; t += 250) { await sleep(250); found = await focus(); }
      if (!found) throw new Error(`no field ${selector}${await at()}`);
      if (clear) for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 });
      await send("Input.insertText", { text });
    },
    /** wait until a page expression is truthy */
    /**
     * waits until React has taken over what `selector` finds. The page is drawn before that: on a slow runner a tap
     * or a touch sent after a fixed wait then reached a page that could not answer yet (CON-460)
     */
    ready: async (selector, ms = 20000) => {
      const js = `Object.keys(document.querySelector(${JSON.stringify(selector)}) ?? {}).some((k) => k.startsWith("__reactProps"))`;
      for (let t = 0; t < ms; t += 200) { if (await ev(js)) { await sleep(300); return true; } await sleep(200); }
      console.log(`(the page's scripts had not reached ${selector} after ${ms} ms: going on)`);
      return false;
    },
    wait: async (js, ms = 8000) => { for (let t = 0; t < ms; t += 200) { if (await ev(js)) return true; await sleep(200); } return false; },
    /** PNG screenshot of the viewport, or the whole page */
    shot: async (file, { full = false } = {}) => {
      const { writeFileSync } = await import("node:fs");
      const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full });
      writeFileSync(file, Buffer.from(r.data, "base64"));
    },
    /** open one of the order page's tabs (CON-42) and wait for its panel */
    async tab(name) {
      const tab = `[data-order-tabs] a[href="?tab=${name}"]`;
      // on a phone the bar scrolls sideways, and its arrow covers a tab until the scroll has settled:
      // a click at once lands on the arrow (CON-237). Bring the tab into sight, then wait until nothing covers it.
      await this.wait(`(()=>{const e=document.querySelector(${JSON.stringify(tab)});if(!e)return false;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})()`, 5000);
      await this.click(tab);
      return this.wait(`!!document.querySelector('[data-tab-panel="${name}"]')`, 10000);
    },
    close: () => {
      // CON-51: closing the CDP socket is what lets the Node process exit. Without it the
      // WebSocket keeps the event loop alive and every e2e run hangs after printing its results.
      try { ws.close(); } catch { /* Chrome already gone */ }
      kill(); clean();
    },
  };
}

export function checker() {
  let fails = 0;
  const check = (ok, msg) => { console.log((ok ? "PASS " : "FAIL ") + msg); if (!ok) fails++; };
  return { check, done: () => { console.log(fails ? `${fails} FAILED` : "ALL PASSED"); return fails; } };
}

/** the fields under `scope` whose text starts under their icon, or runs under their chevron: none, on a right page (CON-324) */
export const underIcons = (b, scope) => b.ev(`(() => {
  const boxes = [...document.querySelectorAll(${JSON.stringify(scope)} + " .field-box--icon, " + ${JSON.stringify(scope)} + " .field-box--select")];
  if (!boxes.length) return ["no field with an icon found"];
  return boxes.flatMap((f) => {
    const i = f.querySelector("input, select"), c = getComputedStyle(i), r = i.getBoundingClientRect();
    const icon = f.querySelector(".field-icon")?.getBoundingClientRect(), chevron = f.querySelector(".field-chevron")?.getBoundingClientRect();
    const from = r.left + parseFloat(c.paddingInlineStart), to = r.right - parseFloat(c.paddingInlineEnd);
    return (icon && from < icon.right) || (chevron && to > chevron.left) ? [i.name] : [];
  });
})()`);
