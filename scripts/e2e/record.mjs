// The record page's moving parts (RecordLayout, CON-183), as a person uses them: "Envoyer ▾", "…" and an order's Étape.
const item = (text) => `[...document.querySelectorAll('[role=menuitem]')].find((e) => e.checkVisibility() && e.textContent.includes(${JSON.stringify(text)}))`;
const SEND = "[data-record-send]";
const MORE = "[data-record-actions] button[aria-haspopup]:not([data-record-send])";

const openMenu = async (b, trigger) => {
  await b.click(trigger);
  await b.wait("[...document.querySelectorAll('[role=menuitem]')].some((e) => e.checkVisibility())", 4000);
};
const closeMenu = async (b, trigger) => {
  await b.key("Escape");
  await b.wait(`document.querySelector(${JSON.stringify(trigger)})?.getAttribute('aria-expanded') !== 'true'`, 3000);
};

/** the link behind an entry of "Envoyer ▾", or null when it is not offered */
export async function sendLink(b, text) {
  if (!(await b.ev(`!!document.querySelector('${SEND}')`))) return null;
  await openMenu(b, SEND);
  const href = await b.ev(`(() => { const e = ${item(text)}; return e ? (e.closest('a') ?? e.querySelector('a'))?.href ?? null : null; })()`);
  await closeMenu(b, SEND);
  return href;
}

/** taps an entry of "Envoyer ▾"; a wa.me link opens its own tab, as it does for a person */
export async function pickSend(b, text) {
  await openMenu(b, SEND);
  await b.ev(`(() => { const e = ${item(text)}; (e.closest('a') ?? e.querySelector('a') ?? e).click(); })()`);
}

/** is this entry in "…"? */
export async function inMore(b, text) {
  await openMenu(b, MORE);
  const there = await b.ev(`!!${item(text)}`);
  await closeMenu(b, MORE);
  return there;
}

export async function pickMore(b, text) {
  await openMenu(b, MORE);
  await b.ev(`${item(text)}.click()`);
}

/** picks a step in the order's facts; the question it asks is left open for `confirmStep` */
export async function pickStep(b, label) {
  const option = `[...document.querySelectorAll('[role=option]')].find((e) => e.checkVisibility() && e.textContent.trim() === ${JSON.stringify(label)})`;
  await b.click("[data-step-control]");
  await b.wait(`!!${option}`, 4000);
  await b.ev(`${option}.click()`);
  return b.wait("!!document.querySelector('[data-step-confirm]')?.checkVisibility()", 4000);
}
export const confirmStep = (b) => b.click("[data-step-confirm]");
