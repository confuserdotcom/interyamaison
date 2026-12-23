/**
 * What a visitor does on a server-drawn page before React has made it work (CON-429, CON-431).
 *
 * The server draws the buttons, so they look ready, but React only starts once the page's last script
 * has arrived: under a second on a good line, about two on a slow phone. A tap before that did nothing.
 * `recordEarlyTaps` runs as an inline script in the head, before the page is parsed: it keeps each tap,
 * choice and typed text made inside a `data-early` element that is not live yet. The component that
 * draws it calls `useEarlyTaps` (components/useEarlyTaps.ts), and they are carried out in order.
 *
 * - A tap on a button is stopped, not only noted: React can hydrate in the middle of a click and then
 *   handle that click itself, and the piece would go in the cart twice. A form's button is stopped the
 *   same way: the browser would send the form itself, with what was typed in the page's address.
 * - Choices are replayed too: a size picked early looks chosen on the page while React still holds
 *   the default one, so replaying the button alone would order the wrong size.
 * - `data-early="name"` is for a single button React draws anew instead of taking over (the catalogue's
 *   filters and hearts, behind a Suspense fallback): the tap is kept under the name and given to the new button.
 * - While it waits, a tapped button is dimmed with an animation, which changes no attribute and so
 *   cannot disagree with what React expects to find.
 */
type Early = { el: HTMLElement; value?: string; dim?: Animation };
type Box = Element & { earlyTaps?: Early[]; tapsLive?: boolean };
type Win = Window & { earlyTaps?: Record<string, Early[]> };

/** self-contained: its source is written into the page, so it can use nothing from this file */
export function recordEarlyTaps(w: Win) {
  const listFor = (t: Element) => {
    const b = t.closest?.("[data-early]") as Box | null;
    if (!b || b.tapsLive) return null;
    const name = b.getAttribute("data-early");
    return name ? ((w.earlyTaps ||= {})[name] ||= []) : (b.earlyTaps ||= []);
  };
  w.addEventListener("click", (e) => {
    const t = e.target as Element, list = listFor(t);
    if (!list) return;
    if (t.matches("input[type=radio],input[type=checkbox]")) { list.push({ el: t as HTMLElement }); return; }
    const el = t.closest("button"), last = list[list.length - 1];
    if (!el) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    // tapped again because nothing seemed to happen: still one tap. On + and - each one counts
    if (last && last.el === el && !el.closest(".qty")) return;
    list.push({ el, dim: el.animate?.([{ opacity: 0.55 }], { duration: 150, fill: "forwards" }) });
  }, true);
  w.addEventListener("input", (e) => {
    const t = e.target as HTMLInputElement;
    // other fields (files, lists, long texts) belong to forms that read them when sent: nothing to replay
    if (!t.matches?.("input[type=text]")) return;
    const list = listFor(t);
    if (!list) return;
    const last = list[list.length - 1];
    if (last && last.el === t) last.value = t.value;
    else list.push({ el: t, value: t.value });
  }, true);
}

export const EARLY_TAPS = `(${recordEarlyTaps.toString()})(window)`;

const nameOf = (box: Element) => box.getAttribute("data-early");
const kept = (box: Box) => {
  const name = nameOf(box);
  return (name ? (window as Win).earlyTaps?.[name] : box.earlyTaps) ?? [];
};

/** something was tapped, picked or typed here before React was ready, and is still to be carried out */
export const tappedEarly = (box: Element) => kept(box as Box).length > 0;

/** React ignores an event that leaves a field as it last saw it: make it see another state first */
function redo(el: HTMLElement, value?: string) {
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

/**
 * The element works now: carry out what was done before, once, each step on the page the last one left.
 * `skip` is asked just before a button's step, for one whose tap has nothing left to do.
 */
export async function replayEarlyTaps(node: Element, skip?: () => boolean) {
  const box = node as Box, name = nameOf(box), list = kept(box);
  box.tapsLive = true;
  box.earlyTaps = undefined;
  if (name) delete (window as Win).earlyTaps?.[name];
  for (const { el: tapped, value } of list) {
    // React renders the step before first: "add" reads the size picked just before it
    await new Promise((done) => setTimeout(done, 0));
    for (const s of list) if (s.el === tapped) s.dim?.cancel();
    const el = tapped.isConnected ? tapped : name ? (box as unknown as HTMLElement) : null;
    if (!el?.isConnected || skip?.()) continue;
    redo(el, value);
    // "order now" leaves for the checkout: nothing tapped after it belongs to this page
    if (el.matches(".buy-now")) break;
  }
  for (const s of list) s.dim?.cancel();
}
