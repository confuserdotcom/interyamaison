// CON-175: the Suppliers list as a view. What they supply, the last purchase, sections with their
// count, kept on reload, and old links. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/suppliers-view.mjs http://localhost:3112 1440 900 fr
//   (then 390 844 en). SHOTS=/some/dir keeps screenshots. Removes the rows it made.
import { checker } from "./browser.mjs";
import { cleaned, ok, session, setup } from "./list-view.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const w = Number(W), h = Number(H), tag = `${w}px ${lang}`, phone = w < 768;
const { check, done } = checker();
const { svc, team, run, word } = await setup();
const T = lang === "en" ? { glass: "Glass", last: "Last purchase", none: "No grouping" } : { glass: "Verre", last: "Dernier achat", none: "Aucun groupe" };

// ---- Atlas names glass and was bought from last month; Bahia sold LED this month; Casa only has a
// draft; Dar is inactive
const name = (n) => `${n} ${word}`;
const sups = ok(await svc.from("suppliers").insert([
  { name: name("Atlas"), phone: "0536 68 12 34", lead_days: 5, active: true }, { name: name("Bahia"), phone: null, lead_days: null, active: true }, { name: name("Casa"), phone: null, lead_days: 2, active: true }, { name: name("Dar"), phone: null, lead_days: null, active: false },
]).select("id, name"));
const id = Object.fromEntries(sups.map((s) => [s.name.split(" ")[0], s.id]));
const [glass, led] = ok(await svc.from("materials").insert([
  { name: name("Verre"), kind: "glass", variant: `e2e-${run}`, unit: "m2", on_hand: 4, supplier_id: id.Atlas },
  { name: name("Ruban"), kind: "led", variant: `e2e-${run}`, unit: "m", on_hand: 4, supplier_id: null },
]).select("id")).map((m) => m.id);
const ago = (d) => new Date(Date.now() - d * 86_400_000).toISOString();
const buy = async (n, supplier, status, sent_at, material) => {
  const po = ok(await svc.from("purchase_orders").insert({ number: `BC-2020-${run}${n}`, supplier_id: supplier, status, sent_at }).select("id").single()).id;
  ok(await svc.from("purchase_lines").insert({ purchase_id: po, material_id: material, qty: 2 }));
};
await buy(1, id.Atlas, "received", ago(30), glass);
await buy(2, id.Bahia, "sent", ago(3), led);
await buy(3, id.Casa, "draft", null, led);

const v = await session({ svc, who: team.manager, base, w, h, lang, path: "/admin/stock/suppliers" });
const { b } = v;
const order = () => b.ev("[...document.querySelectorAll('[data-supplier]')].map((e) => e.dataset.supplier.split(' ')[0]).join()");
try {
  await v.go(`q=${word}`);
  check(await v.sections() === "active:3,inactive:1", `${tag} default: active, then inactive, each with its count (${await v.sections()})`);
  check(await order() === "Atlas,Bahia,Casa,Dar", `${tag} default: by name (${await order()})`);
  const text = (n) => b.ev(`document.querySelector('tr:has([data-supplier="${name(n)}"])').innerText`);
  check((await text("Atlas")).includes(T.glass), `${tag} row: says what they supply`);
  check(await b.ev(`document.querySelector('[data-supplier="${name("Dar")}"]').closest('tr').querySelector('[data-supplier-order]') === null`), `${tag} row: an inactive supplier gets no purchase order`);
  check(await b.ev("!document.querySelector('[data-list] a.dt-main')"), `${tag} row: no link to a page that does not exist`);
  const bad = await v.roomy();
  check(bad.length === 0, `${tag} default: fits, controls 44px to tap (${bad.join(", ")})`);
  await v.shot("suppliers");

  // ---- filter by what they supply, kept on reload
  check(await v.pick("filter", T.glass) && await v.isParam("f", "supplies:glass"), `${tag} filter: "${T.glass}" from the menu, in the address`);
  check(await v.hasRows(1) && await order() === "Atlas", `${tag} filter: only the glass supplier`);
  await v.reload();
  check(await order() === "Atlas" && await v.sections() === "active:1", `${tag} filter: a reload gives the same list`);
  await v.go(`q=${word}&f=supplies:led`);
  check(await order() === "Bahia", `${tag} filter: what was bought counts, a draft does not (${await order()})`);

  // ---- last purchase first; never bought from comes last, whichever way
  await v.go(`q=${word}&group=`);
  check(await v.pick("sort", T.last) && await v.isParam("sort", "last"), `${tag} sort: by last purchase, from the menu`);
  check(await b.wait("[...document.querySelectorAll('[data-supplier]')].map((e) => e.dataset.supplier.split(' ')[0]).join() === 'Atlas,Bahia,Casa,Dar'", 8000), `${tag} sort: the oldest purchase first`);
  await v.go(`q=${word}&group=&sort=-last`);
  check(await order() === "Bahia,Atlas,Casa,Dar", `${tag} sort: the newest purchase first, the never-bought-from still last (${await order()})`);
  await v.reload();
  check(await order() === "Bahia,Atlas,Casa,Dar" && await v.sections() === "", `${tag} sort: a reload gives the same view, with no group`);

  // ---- to their materials, and old links
  const link = await b.ev(`[...document.querySelectorAll('tr:has([data-supplier="${name("Atlas")}"]) [data-supplier-materials]')].find((a) => a.checkVisibility())?.getAttribute('href')`);
  check(link === `/admin/stock?f=supplier:${id.Atlas}`, `${tag} row: "1 material" leads to it in Stock${phone ? ", on a phone too" : ""}`);
  await b.go(`${base}/admin/stock/suppliers?tab=inactive&q=${word}`);
  check(await v.isParam("f", "state:inactive") && await v.hasRows(1) && await order() === "Dar", `${tag} old link: ?tab=inactive shows the inactive ones`);
  check(b.errors.length === 0, `${tag} no console errors (${b.errors.slice(0, 2).join(" | ")})`);
} finally {
  await v.close();
  await cleaned([
    () => svc.from("purchase_orders").delete().like("number", `BC-2020-${run}%`),
    () => svc.from("materials").delete().like("name", `%${word}`),
    () => svc.from("suppliers").delete().like("name", `%${word}`),
  ]);
}
process.exit(done() ? 1 : 0);
