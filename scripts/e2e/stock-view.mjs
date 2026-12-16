// CON-175: the Stock list as a view. Filter, group, sort, sections with their count over the whole
// stock (more rows than one database read), kept on reload, and old links. Against a local build
// with a local database:
//   npm run db:seed-users && node scripts/e2e/stock-view.mjs http://localhost:3112 1440 900 fr
//   (then 390 844 en). SHOTS=/some/dir keeps screenshots. Removes the rows it made.
import { checker } from "./browser.mjs";
import { cleaned, ok, session, setup } from "./list-view.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const w = Number(W), h = Number(H), tag = `${w}px ${lang}`;
const { check, done } = checker();
const { svc, team, run, word } = await setup();
const T = lang === "en"
  ? { low: "Below the minimum", glass: "Glass", kind: "Type", none: "No grouping", left: "Quantity left", only: "Only their materials", archived: "archived material" }
  : { low: "Sous le minimum", glass: "Verre", kind: "Type", none: "Aucun groupe", left: "Quantité restante", only: "Ses matériaux seulement", archived: "archivé" };

// ---- two suppliers; glass and frames, some under their minimum; more archived ones than one read returns
const [sup, other] = ok(await svc.from("suppliers").insert([{ name: `Miroiterie ${word}` }, { name: `Alu ${word}` }]).select("id")).map((s) => s.id);
const mat = (name, kind, on_hand, min_qty, supplier_id) => ({ name: `${name} ${word}`, kind, variant: `e2e-${run}-${name.toLowerCase()}`, unit: kind === "glass" ? "m2" : "m", on_hand, min_qty, supplier_id });
const made = ok(await svc.from("materials").insert([
  mat("Clair", "glass", 3, 5, sup), mat("Bronze", "glass", 12, 5, sup), mat("Fume", "glass", 7, 0, null),
  mat("Laiton", "frame", 2, 6, other), mat("Chene", "frame", 40, 6, sup),
]).select("id, name"));
const id = Object.fromEntries(made.map((m) => [m.name.split(" ")[0], m.id]));
const ARCHIVED = 1005;
for (let i = 0; i < ARCHIVED; i += 500)
  ok(await svc.from("materials").insert(Array.from({ length: Math.min(500, ARCHIVED - i) }, (_, k) => ({ name: `Ancien ${i + k} ${word}`, kind: "other", unit: "piece", active: false }))));
const row = (n) => `[data-material="${id[n]}"]`;

const v = await session({ svc, who: team.manager, base, w, h, lang, path: "/admin/stock" });
const { b } = v;
const order = () => b.ev("[...document.querySelectorAll('[data-view-table] [data-material]')].map((e) => e.dataset.material).join()");
try {
  // ---- what is to order comes first, the default
  await v.go(`q=${word}`);
  check(await v.sections() === "low:2,ok:3", `${tag} default: below the minimum first, each section with its count (${await v.sections()})`);
  check(await v.sectionOf(row("Clair")) === "low" && await v.sectionOf(row("Bronze")) === "ok", `${tag} default: each material in its section`);
  check(await b.ev(`!!document.querySelector('tr:has(${row("Clair")}) [data-order-low]') && !document.querySelector('tr:has(${row("Bronze")}) [data-order-low]')`), `${tag} default: only a low material offers to order it`);
  check((await b.ev("document.querySelector('[data-stock-archived]')?.textContent ?? ''")).includes(T.archived), `${tag} default: the page says some are archived, and leads to them`);
  let bad = await v.roomy();
  check(bad.length === 0, `${tag} default: fits, controls 44px to tap (${bad.join(", ")})`);
  await v.shot("stock-level");

  // ---- filter from the menu, kept on reload
  check(await v.pick("filter", T.low), `${tag} filter: "${T.low}" is in the menu`);
  check(await v.isParam("f", "level:low") && await v.hasRows(2), `${tag} filter: two materials are below the minimum, the address says so`);
  await v.reload();
  check(await v.rows() === 2 && await b.ev("!!document.querySelector('[data-view-tab=\"low\"][aria-current]')"), `${tag} filter: a reload gives the same list, with its chip`);

  // ---- group by kind, sorted by what is left
  await v.go(`q=${word}`);
  check(await v.pick("display", T.kind) && await v.isParam("group", "kind"), `${tag} group: by kind, from the menu`);
  await b.wait("!!document.querySelector('[data-view-section=\"glass\"]')", 8000);
  check(await v.sections() === "glass:3,frame:2", `${tag} group: a section per kind with its count (${await v.sections()})`);
  check(await v.pick("sort", T.left) && await v.isParam("sort", "left"), `${tag} sort: by quantity left, from the menu`);
  const want = ["Clair", "Fume", "Bronze", "Laiton", "Chene"].map((n) => id[n]).join();
  check(await b.wait(`[...document.querySelectorAll('[data-view-table] [data-material]')].map((e) => e.dataset.material).join() === ${JSON.stringify(want)}`, 8000), `${tag} sort: the least first, within each kind`);
  await v.reload();
  check(await order() === want && await v.sections() === "glass:3,frame:2", `${tag} group: a reload gives the same view`);
  await v.shot("stock-kind");
  check(await v.pick("display", T.none) && await v.isParam("group", ""), `${tag} group: none, and the address says so`);
  check(await b.wait("!document.querySelector('[data-view-section]')", 8000) && await v.rows() === 5, `${tag} group: one plain list`);

  // ---- by supplier: the heading leads to their materials only
  await v.go(`q=${word}&group=supplier`);
  check(await v.sections() === `${other}:1,${sup}:3,none:1`, `${tag} supplier: one section each, by name, "none" last (${await v.sections()})`);
  const only = `[data-only-supplier="${sup}"]`;
  check(await b.ev(`document.querySelector('${only}')?.textContent.trim()`) === T.only, `${tag} supplier: the heading offers their materials only`);
  bad = await v.roomy();
  check(bad.length === 0, `${tag} supplier: fits, controls 44px to tap (${bad.join(", ")})`);
  await b.click(only);
  check(await v.isParam("f", `supplier:${sup}`) && await v.hasRows(3), `${tag} supplier: their three materials, nothing else`);
  check((await b.ev("document.querySelector('[data-view-chip^=\"supplier:\"]')?.textContent ?? ''")).includes(`Miroiterie ${word}`), `${tag} supplier: the chip names them`);

  // ---- received from the low list: the material stays in view, in its new section
  await v.go(`q=${word}&f=level:low`);
  await b.click(`tr:has(${row("Clair")}) [data-move-open]`);
  await b.wait("!!document.querySelector('[data-move-qty]')", 5000);
  await b.fill("[data-move-qty]", "20");
  await b.click("[data-move-save]");
  check(await b.wait(`(document.querySelector('tr:has(${row("Clair")}) [data-available]')?.textContent ?? '').startsWith('23')`, 10000), `${tag} receive: the new quantity shows at once`);
  check(await v.sectionOf(row("Clair")) === "ok", `${tag} receive: it stays in view, now above its minimum`);

  // ---- counts over the whole stock, past one database read
  await v.go(`q=${word}&f=level:archived`);
  check(await v.sections() === `archived:${ARCHIVED}`, `${tag} archived: all ${ARCHIVED} are counted (${await v.sections()})`);
  check(await v.rows() === 50, `${tag} archived: a long section shows 50 rows, then "more"`);
  check(await b.ev("!document.querySelector('[data-view-table] [data-move-open]')"), `${tag} archived: no stock movement on an archived material`);

  // ---- keyboard, then old links
  await v.go(`q=${word}`);
  await b.key("j"); await b.key("j");
  check(await b.ev("document.activeElement === document.querySelectorAll('[data-list] a.dt-main')[1]"), `${tag} keys: j moves from row to row`);
  await b.go(`${base}/admin/stock?tab=low&type=glass&q=${word}`);
  check(await v.isParam("f", "kind:glass,level:low") && await v.param("q") === word, `${tag} old link: ?tab=low&type=glass becomes the filters`);
  await b.go(`${base}/admin/stock?archives=1`);
  check(await v.isParam("f", "level:archived"), `${tag} old link: ?archives=1 opens the archive`);
  check(b.errors.length === 0, `${tag} no console errors (${b.errors.slice(0, 2).join(" | ")})`);
} finally {
  await v.close();
  await cleaned([
    () => svc.from("stock_moves").delete().in("material_id", Object.values(id)),
    () => svc.from("materials").delete().like("name", `%${word}`),
    () => svc.from("suppliers").delete().like("name", `%${word}`),
  ]);
}
process.exit(done() ? 1 : 0);
