// Tiny headless-Chrome driver for the browser tests in this folder.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Chrome on a Mac, or on a Linux CI runner; CHROME=/path overrides both */
const CHROME = process.env.CHROME ?? [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
].find((p) => existsSync(p));

export async function open(w, h, { reduce = false } = {}) {
  const port = 9300 + Math.floor(Math.random() * 400);
  if (!CHROME) throw new Error("Chrome not found; set CHROME=/path/to/chrome");
  const chrome = spawn(CHROME, ["--headless=new", ...(process.platform === "linux" ? ["--no-sandbox", "--disable-dev-shm-usage"] : []), `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "e2e-"))}`, `--window-size=${w},${h}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  chrome.stderr.on("data", (d) => { stderr = (stderr + d).slice(-2000); });
  // a cold start on a CI runner can take well over 10 s; wait for a page target, not just the port
  let page;
  for (let i = 0; i < 120 && !page; i++) {
    try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page"); } catch { /* not up yet */ }
    if (!page) await sleep(250);
  }
  if (!page) { chrome.kill(); throw new Error(`Chrome did not open a page within 30 s.\n${stderr}`); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); const errors = []; const listeners = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) pending.get(d.id)?.(d.result);
    if (d.method) for (const [method, cb] of listeners) if (method === d.method) cb(d.params);
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.text);
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(d.params.args.map((a) => a.value ?? a.description).join(" "));
  };
  const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
  if (reduce) await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result.value;
  return {
    send, ev, errors,
    /** call cb with the params of every DevTools event named method */
    on: (method, cb) => listeners.push([method, cb]),
    /** press one key the way a keyboard does (keyDown, then keyUp) */
    key: async (key, { shift = false } = {}) => {
      const codes = { Tab: 9, Enter: 13, Escape: 27, " ": 32, ArrowDown: 40, ArrowUp: 38 };
      const base = { key, code: key === " " ? "Space" : key, windowsVirtualKeyCode: codes[key], modifiers: shift ? 8 : 0 };
      await send("Input.dispatchKeyEvent", { type: "keyDown", ...base, ...(key === "Enter" ? { text: "\r" } : key === " " ? { text: " " } : {}) });
      await send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
      await sleep(60);
    },
    type: (text) => send("Input.insertText", { text }),
    go: async (url) => { await send("Page.navigate", { url: "about:blank" }); await sleep(200); await send("Page.navigate", { url }); await sleep(3000); },
    wheel: (dy, x = w / 2, y = h / 2) => send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: dy }),
    close: () => chrome.kill(),
  };
}

export function checker() {
  let fails = 0;
  const check = (ok, msg) => { console.log((ok ? "PASS " : "FAIL ") + msg); if (!ok) fails++; };
  return { check, done: () => { console.log(fails ? `${fails} FAILED` : "ALL PASSED"); return fails; } };
}
