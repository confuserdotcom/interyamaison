// What a screen reader is given: Chrome's accessibility tree, the same one VoiceOver and NVDA read.
// usage: node scripts/e2e/screen-reader.mjs http://localhost:3112 [width] [height]
// Needs a running build.
//
// On every page checked:
// - every control (link, button, field, choice, slider, expandable title) has a name
// - an expandable title is read as its words only, not with its "+" icon
// - one level-1 heading, and heading levels never skip one going down
// - nothing hidden from screen readers can still take the keyboard focus
// On the configurator:
// - sizes are read with their unit ("80 cm"), once: the printed number is not read again
// - the summary is not a live region (it would be read out in full on every step)
// - the 3D view, when it draws, is an image named after the mirror; without WebGL its message is plain text
// - the note shown while the room's furniture loads is not read out
// - for a neon, art, wood or wallpaper piece, the 3D view names the piece and the room
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", W = "390", H = "844"] = process.argv.slice(2);
const root = base.replace(/\/$/, "");
const { check, done } = checker();
const b = await open(+W, +H);
await b.send("Accessibility.enable");

const CONTROLS = new Set(["link", "button", "textbox", "searchbox", "combobox", "radio", "checkbox", "slider", "spinbutton", "DisclosureTriangle", "menuitem", "tab", "switch"]);

async function tree() {
  const { nodes } = await b.send("Accessibility.getFullAXTree");
  return nodes.filter((n) => !n.ignored).map((n) => ({
    role: n.role?.value,
    name: (n.name?.value ?? "").replace(/\s+/g, " ").trim(),
    props: Object.fromEntries((n.properties ?? []).map((p) => [p.name, p.value?.value])),
  }));
}

const pages = ["/fr", "/en", "/fr/faq", "/fr/contact", "/fr/configurateur", "/en/configurateur", "/fr/pieces/salle-de-bain", "/fr/journal", "/fr/legal/mentions-legales"];
for (const p of pages) {
  await b.go(root + p);
  // on a busy runner the page can take longer than go() waits, and an empty page has no heading (#484);
  // a page that really has none still fails below
  await b.wait(`location.pathname === ${JSON.stringify(p)} && document.readyState === "complete" && !!document.querySelector("h1")`, 20000);
  // the sizes sit in their drop-down: opened, as a visitor would, before the tree is read
  if (p.endsWith("/configurateur")) { await b.wait(`!!document.querySelector("canvas")`, 20000); await b.still(); for (let i = 0; i < 5 && !(await b.ev(`!!document.querySelector("[data-fold=size]")?.open`)); i++) { await b.unfold(`document.querySelector("[data-fold=size] input[type=range]")`); await sleep(500); } }
  await sleep(800);
  const nodes = await tree();

  const unnamed = nodes.filter((n) => CONTROLS.has(n.role) && !n.name);
  check(unnamed.length === 0, `${p}: every control has a name${unnamed.length ? ` (${unnamed.map((n) => n.role).join(", ")})` : ""}`);

  const plus = nodes.filter((n) => n.role === "DisclosureTriangle" && /[+−]$/.test(n.name));
  check(plus.length === 0, `${p}: expandable titles are read without their icon${plus.length ? ` ("${plus[0].name}")` : ""}`);

  const levels = nodes.filter((n) => n.role === "heading").map((n) => n.props.level);
  const skip = levels.findIndex((l, i) => i > 0 && l > levels[i - 1] + 1);
  check(levels.filter((l) => l === 1).length === 1, `${p}: one level-1 heading (${levels.filter((l) => l === 1).length})`);
  check(skip === -1, `${p}: heading levels do not skip${skip > -1 ? ` (h${levels[skip - 1]} then h${levels[skip]})` : ""}`);

  const trapped = await b.ev(`[...document.querySelectorAll('[aria-hidden="true"]')].flatMap(h => [...h.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')].filter(e => e.tabIndex >= 0 && !e.disabled)).length`);
  check(trapped === 0, `${p}: nothing hidden from screen readers takes the focus (${trapped})`);

  if (p.endsWith("/configurateur")) {
    const sliders = nodes.filter((n) => n.role === "slider");
    const sized = sliders.filter((n) => /largeur|hauteur|width|height|diam/i.test(n.name));
    // Chrome reads the slider's name and value; it ignores aria-valuetext on a native slider, so the unit is in the name
    check(sized.length >= 2 && sized.every((n) => /\(cm\)$/.test(n.name)), `${p}: sizes are read with their unit (${sized.map((n) => `${n.name}=${n.props.valuetext}`).join(", ")})`);
    check(await b.ev(`[...document.querySelectorAll('.slider input')].filter(i => /cm/.test(i.closest('.slider').querySelector('output')?.textContent ?? '')).every(i => / cm$/.test(i.getAttribute('aria-valuetext')))`), `${p}: Safari is given the value with its unit too`);
    const statuses = nodes.filter((n) => n.role === "status");
    check(statuses.length === 0, `${p}: the printed slider values are not read a second time (${statuses.length} live outputs)`);
    check(!(await b.ev(`!!document.querySelector('.studio-sheet[aria-live], .studio-sheet [aria-live]')`)), `${p}: the summary is not read out on every change`);
    // give the 3D view time to start (it waits for an idle moment)
    await sleep(2500);
    const after = await tree();
    const pic = after.find((n) => n.role === "image" && /3D/.test(n.name));
    const webgl = await b.ev(`(() => { try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false } })()`);
    if (webgl) check(!!pic && /cm/.test(pic.name), `${p}: the 3D view is an image named after the mirror (${pic?.name ?? "none"})`);
    else check(await b.ev(`!!document.querySelector('.studio-fallback')`), `${p}: without WebGL the 3D view says so in text`);
    // the "refining the room" note is for the eyes: the furniture set changes nothing in the order
    check(!after.some((n) => /Affinage|Refining/.test(n.name)), `${p}: the furniture-loading note is not read out`);
  }
}

// a piece other than a mirror: its 3D view says what it is and in which room (CON-31)
{
  const p = "/en/configurateur?type=neon&text=salam&r=bedroom";
  await b.go(`${root}${p}`);
  await sleep(2500);
  const webgl = await b.ev(`(() => { try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false } })()`);
  const pic = (await tree()).find((n) => n.role === "image" && /3D/.test(n.name));
  if (webgl) check(!!pic && /neon/i.test(pic.name) && /bedroom/i.test(pic.name), `${p}: the 3D view names the piece and the room (${pic?.name ?? "none"})`);
}

const errs = b.errors.filter((e) => !/DevTools|_vercel|WebGL|THREE/.test(e));
check(errs.length === 0, `no script errors${errs.length ? ": " + errs.slice(0, 2).join(" | ") : ""}`);
b.close();
process.exit(done() ? 1 : 0);
