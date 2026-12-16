// CON-175: the Inbox as a view. Its sources in one list by state, filter by channel, group, sort,
// the quick actions and keys on rows, kept on reload, and old links. Against a local build with a
// local database:
//   npm run db:seed-users && node scripts/e2e/inbox-view.mjs http://localhost:3112 1440 900 fr
//   (then 390 844 en). SHOTS=/some/dir keeps screenshots. Nothing goes to the clients.
import { checker } from "./browser.mjs";
import { cleaned, ok, session, setup } from "./list-view.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const w = Number(W), h = Number(H), tag = `${w}px ${lang}`, phone = w < 768;
const { check, done } = checker();
const { svc, team, run, word } = await setup();
const T = lang === "en"
  ? { pro: "Pro", shop: "Web orders", channel: "Channel", none: "No grouping", wait: "Waiting time", late: "2 late" }
  : { pro: "Pro", shop: "Commandes web", channel: "Canal", none: "Aucun groupe", wait: "Attente", late: "2 en retard" };

// ---- four requests (new, two days old, quoted, spam), a shop message and a web order to confirm
const hours = (n) => new Date(Date.now() - n * 3_600_000).toISOString();
async function request(n, source, set) {
  const r = ok(await svc.rpc("submit_request", { p: { source, name: `${n} ${word}`, phone: `+2127${run}${n.length}${source.length % 10}`, lang: "fr" } }))[0];
  ok(await svc.from("requests").update(set).eq("id", r.id));
  return r.number;
}
const fresh = await request("Hiba", "contact", { created_at: hours(1) });
const old = await request("Karima", "pro", { created_at: hours(50) });
const quoted = await request("Lina", "contact", { created_at: hours(3), status: "quoted" });
const spam = await request("Spammeur", "contact", { created_at: hours(2), status: "spam" });
const lead = ok(await svc.from("leads").insert({ kind: "contact", name: `Salma ${word}`, phone: `06${run}12`, message: "Un miroir rond pour l'entrée, " + "très long ".repeat(40), created_at: hours(30) }).select("id").single()).id;
const ref = `INT-E${run}`;
ok(await svc.from("shop_orders").insert({
  ref, payment_method: "cod", customer_name: `Omar ${word}`, phone: `06${run}34`, city: "Oujda", zone: "oujda", created_at: hours(5),
  lines: [{ id: "l1", kind: "product", slug: "miroir-arche", variant: "60x90", title: "Miroir Arche", detail: "60 × 90 cm", qty: 1, unit: 1200, estimate: false, madeToOrder: false, fragile: true }],
  subtotal_c: 120000, delivery_c: 0, total_c: 120000,
}).select("id"));

const v = await session({ svc, who: team.staff, base, w, h, lang, path: "/admin/requests" });
const { b } = v;
const req = (n) => `[data-request="${n}"]`, item = (k) => `[data-inbox-item="${k}"]`;
const L = item(`lead:${lead}`), S = item(`shop:${ref}`);
const order = () => b.ev("[...document.querySelectorAll('[data-inbox-row]')].map((e) => e.dataset.request ?? e.dataset.inboxItem).join()");
try {
  // ---- by state, the default, newest first
  await v.go(`q=${word}`);
  check(await v.sections() === "todo:4,doing:1", `${tag} default: by state, each section with its count (${await v.sections()})`);
  check(await order() === [fresh, `shop:${ref}`, `lead:${lead}`, old, quoted].join(), `${tag} default: newest first, every source together (${await order()})`);
  check((await b.ev("document.querySelector('[data-view-section=\"todo\"] th').textContent")).includes(T.late), `${tag} default: the heading says two wait since more than a day`);
  check(await b.ev(`document.querySelector('${req(old)}').dataset.late === 'true' && !document.querySelector('${req(fresh)}').dataset.late`), `${tag} default: a late one is marked`);
  check(await b.ev(`!document.querySelector('${req(spam)}')`), `${tag} default: spam stays out`);
  check(await b.ev("Number(document.querySelector('[data-todo-count]').dataset.todoCount) >= 4"), `${tag} default: the title counts what waits`);
  let bad = await v.roomy();
  check(bad.length === 0, `${tag} default: fits, controls 44px to tap (${bad.join(", ")})`);
  await v.shot("inbox-state");

  // ---- filter by channel and state, kept on reload
  check(await v.pick("filter", T.shop) && await v.isParam("f", "channel:shop"), `${tag} filter: "${T.shop}" from the menu, in the address`);
  check(await v.hasRows(1) && await order() === `shop:${ref}`, `${tag} filter: only the web order`);
  await v.reload();
  check(await order() === `shop:${ref}` && await b.ev("!!document.querySelector('[data-view-chip=\"channel:shop\"]')"), `${tag} filter: a reload gives the same list, with its chip`);
  await v.go(`q=${word}&f=channel:contact,state:doing`);
  check(await order() === quoted, `${tag} filter: state and channel together`);

  // ---- group by channel, then none; sort by wait
  await v.go(`q=${word}`);
  check(await v.pick("display", T.channel) && await v.isParam("group", "channel"), `${tag} group: by channel, from the menu`);
  await b.wait("!!document.querySelector('[data-view-section=\"lead\"]')", 8000);
  check(await v.sections() === "contact:2,pro:1,lead:1,shop:1", `${tag} group: a section per channel with its count (${await v.sections()})`);
  await v.reload();
  check(await v.sections() === "contact:2,pro:1,lead:1,shop:1", `${tag} group: a reload gives the same view`);
  await v.shot("inbox-channel");
  await v.go(`q=${word}&group=`);
  check(await v.pick("sort", T.wait) && await v.isParam("sort", "-wait"), `${tag} sort: by waiting time, from the menu`);
  const want = [old, `lead:${lead}`, fresh, quoted, `shop:${ref}`].join();
  check(await b.wait(`[...document.querySelectorAll('[data-inbox-row]')].map((e) => e.dataset.request ?? e.dataset.inboxItem).join() === ${JSON.stringify(want)}`, 8000), `${tag} sort: late first, the longest-waiting on top (${await order()})`);

  // ---- rows: the quick actions, the keys, a shop message marked done
  await v.go(`q=${word}`);
  check(await b.ev(`[...document.querySelectorAll('tr:has(${req(fresh)}) [data-quick]')].filter((e) => e.checkVisibility()).map((e) => e.dataset.quick).join()`) === (phone ? "wa" : "call,wa"), `${tag} row: ${phone ? "WhatsApp" : "call and WhatsApp"} in one press`);
  // what a press lands on: the button, not the row's own link, which covers the whole row
  check(await b.ev(`(() => { const a = document.querySelector('tr:has(${req(fresh)}) [data-quick="wa"]'); a.scrollIntoView({ block: 'center' }); const r = a.getBoundingClientRect(); return a.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })()`), `${tag} row: the button is above the row's link`);
  check(await b.ev(`!document.querySelector('tr:has(${L}) a.dt-main') && !!document.querySelector('tr:has(${S}) a.dt-main')`), `${tag} row: a web order opens, a shop message has no page`);
  await b.key("j"); await b.key("j"); await b.key("j");
  check(await b.ev(`document.activeElement?.matches('a.dt-main') && document.activeElement.contains(document.querySelector('${req(old)}'))`), `${tag} keys: j goes from row to row, past the message with no page`);
  await b.click(`tr:has(${L}) [data-lead-done]`);
  check(await b.wait(`document.querySelector('${L}')?.closest('[data-view-section]')?.dataset.viewSection === 'done'`, 10000), `${tag} row: a message marked done moves to its section`);
  check(await v.sections() === "todo:3,doing:1,done:1", `${tag} row: and the counts follow (${await v.sections()})`);

  // ---- old links
  const old1 = async (qs, f) => { await b.go(`${base}/admin/${qs}`); check(await v.isParam("f", f), `${tag} old link: ${qs} becomes ${f}`); };
  await old1("requests?kind=lead", "channel:lead,state:todo");
  await old1("requests?tab=doing", "state:doing");
  await old1("requests?tab=new", "status:new");
  await old1("demandes", "channel:lead,state:todo");
  await old1("requests?tab=spam", "state:spam");
  check(await b.wait(`!!document.querySelector('${req(spam)}')`, 8000), `${tag} old link: and the spam is there`);
  check(b.errors.length === 0, `${tag} no console errors (${b.errors.slice(0, 2).join(" | ")})`);
} finally {
  await v.close();
  // requests keep their number and history, as everywhere in these tests; the others can go
  await cleaned([() => svc.from("leads").delete().eq("id", lead), () => svc.from("shop_orders").delete().eq("ref", ref)]);
}
process.exit(done() ? 1 : 0);
