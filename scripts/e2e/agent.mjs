// Read and drive the admin through UI SDK's agent bridge (ADR 0005) instead of screenshots
// or CSS selectors. `window.agent` exists in development and Vercel preview only.
//   import { ready, snapshot, find, act } from "./agent.mjs";
//   await ready(b); const theme = await find(b, "Thème"); await act(b, [{ ref: "Thème", action: "setValue", args: ["dark"] }]);

/** waits until the bridge is on the page (it loads after hydration) */
export async function ready(b, ms = 15000) {
  return b.wait(`typeof window.agent?.snapshot === 'function'`, ms);
}

/** every UI SDK control on the page: [{ ref, component, label, value, actions, … }] */
export async function snapshot(b) {
  return (await b.ev(`window.agent ? JSON.parse(JSON.stringify(window.agent.snapshot())) : []`)) ?? [];
}

/** the first control whose label is `label` (exact), or null */
export async function find(b, label) {
  return (await snapshot(b)).find((c) => c.label === label) ?? null;
}

/** runs steps through the bridge; returns { ok, error?, steps, values } */
export async function act(b, steps) {
  return b.ev(`window.agent.act(${JSON.stringify({ steps })}).then((r) => JSON.parse(JSON.stringify(r)), (e) => ({ ok: false, error: { message: String(e?.message ?? e) } }))`);
}
