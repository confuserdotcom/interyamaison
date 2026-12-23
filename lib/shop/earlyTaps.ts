/**
 * What a client does in the buy box before React has made it work (CON-429).
 *
 * The server draws the box, so it looks ready, but until React has hydrated it a tap on "Ajouter à
 * ma commande" did nothing and the client found an empty cart. `recordEarlyTaps` runs as an inline
 * script in the head, before the page is parsed: it keeps each tap, choice and typed quantity made in
 * a `.buybox` that is not live yet. The box calls `replayEarlyTaps` once it is live, and they are
 * carried out in the order they were made.
 *
 * - A tap on a button is stopped, not only noted: React can hydrate the box in the middle of a click
 *   and then handle that click itself, and the piece would go in twice.
 * - Choices are replayed too: a size picked early looks chosen on the page while React still holds
 *   the default one, so replaying the button alone would order the wrong size.
 * - While it waits, a tapped button is dimmed with an animation, which changes no attribute and so
 *   cannot disagree with what React expects to find.
 */
type Early = { el: HTMLElement; value?: string; dim?: Animation };
type Box = Element & { earlyTaps?: Early[]; tapsLive?: boolean };

/** self-contained: its source is written into the page, so it can use nothing from this file */
export function recordEarlyTaps(w: Window) {
  const box = (t: Element) => {
    const b = t.closest?.(".buybox") as Box | null;
    return b && !b.tapsLive ? b : null;
  };
  w.addEventListener("click", (e) => {
    const t = e.target as Element, b = box(t);
    if (!b) return;
    const list = (b.earlyTaps ||= []), last = list[list.length - 1];
    if (t.matches("input[type=radio],input[type=checkbox]")) { list.push({ el: t as HTMLElement }); return; }
    const el = t.closest("button");
    if (!el) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    // tapped again because nothing seemed to happen: still one tap. On + and - each one counts
    if (last && last.el === el && !el.closest(".qty")) return;
    list.push({ el, dim: el.animate?.([{ opacity: 0.55 }], { duration: 150, fill: "forwards" }) });
  }, true);
  w.addEventListener("input", (e) => {
    const t = e.target as HTMLInputElement, b = box(t);
    if (!b || t.matches("input[type=radio],input[type=checkbox]")) return;
    const list = (b.earlyTaps ||= []), last = list[list.length - 1];
    if (last && last.el === t) last.value = t.value;
    else list.push({ el: t, value: t.value });
  }, true);
}

export const EARLY_TAPS = `(${recordEarlyTaps.toString()})(window)`;

/** React ignores an event that leaves a field as it last saw it: make it see another state first */
function redo({ el, value }: Early) {
  if (value !== undefined) {
    const input = el as HTMLInputElement;
    input.value = value === "" ? " " : "";
    // the browser's own setter, which React does not watch
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  if (el instanceof HTMLInputElement) el.checked = el.type === "checkbox" ? !el.checked : false;
  el.click();
}

/** the box works now: carry out what was done before, once, each step on the page the last one left */
export async function replayEarlyTaps(node: Element) {
  const box = node as Box;
  box.tapsLive = true;
  const list = box.earlyTaps ?? [];
  box.earlyTaps = undefined;
  for (const step of list) {
    // React renders the step before first: "add" reads the size picked just before it
    await new Promise((done) => setTimeout(done, 0));
    for (const s of list) if (s.el === step.el) s.dim?.cancel();
    if (!step.el.isConnected) continue;
    redo(step);
    // "order now" leaves for the checkout: nothing tapped after it belongs to this page
    if (step.el.matches(".buy-now")) break;
  }
  for (const s of list) s.dim?.cancel();
}
