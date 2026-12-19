// CON-313: a request written down for a client who phones or walks in. From the Inbox's "Nouvelle
// demande": empty fields are refused and say why, a new client is made, the request opens like any
// other (with its channel, the sizes in its text, "Faire un devis"), and a second request on the same
// number lands on the same card. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/enter-request.mjs http://localhost:3112 1440 900 fr
//   (then 390 844 fr, and 390 844 en). SHOTS=/some/dir keeps screenshots. Nothing goes to the clients.
import { checker } from "./browser.mjs";
import { ok, session, setup } from "./list-view.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const w = Number(W), h = Number(H), tag = `${w}px ${lang}`, phone = w < 768;
const { check, done } = checker();
const { svc, team, run, word } = await setup();
const T = lang === "en"
  ? { add: "New request", save: "Save the request", showroom: "asked at the showroom", phone: "asked on the phone", quote: "Make a quote", name: "Enter the client's name." }
  : { add: "Nouvelle demande", save: "Enregistrer la demande", showroom: "a demandé au showroom", phone: "a demandé au téléphone", quote: "Faire un devis", name: "Indiquez le nom du client." };
const number = `06${run}13`, e164 = `+2126${run}13`;

const v = await session({ svc, who: team.staff, base, w, h, lang, path: "/admin/requests" });
const { b } = v;
const text = (sel) => b.ev(`document.querySelector(${JSON.stringify(sel)})?.textContent.trim() ?? ""`);
const tall = (sel) => b.ev(`[...document.querySelectorAll(${JSON.stringify(sel)})].every((e) => e.getBoundingClientRect().height >= 44)`);
const save = async () => { await b.click("[data-enter-save]"); };
const fill = async (vals) => { for (const [k, x] of Object.entries(vals)) await b.fill(`[data-enter-form] [name=${k}]`, x); };
try {
  // ---- from the Inbox
  await v.go();
  check((await text("[data-enter-new]")) === T.add, `${tag}: the Inbox offers "${T.add}" (${await text("[data-enter-new]")})`);
  if (phone) check(await tall("[data-enter-new]"), `${tag}: the button is 44 px or more`);
  await b.click("[data-enter-new]");
  check(await b.wait("location.pathname === '/admin/requests/nouvelle' && !!document.querySelector('[data-enter-form]')", 15000), `${tag}: it opens the form`);
  check(await b.ev("document.querySelector('[data-enter-channel] input[value=phone]').checked"), `${tag}: the phone is the channel to start with`);
  check(await b.ev("document.activeElement?.name === 'name'"), `${tag}: the name field has the focus`);
  if (phone) check(await tall("[data-enter-form] input:not([type=radio]), [data-enter-form] button, [data-enter-channel] label"), `${tag}: every field, choice and button is 44 px or more`);
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag}: no sideways scroll`);
  await v.shot("enter-request-empty");

  // ---- refused, and says why, keeping what was typed
  await fill({ city: "Oujda", width: "80,5" });
  await save();
  check(await b.wait("document.querySelectorAll('[data-enter-form] [aria-invalid=true]').length === 4", 10000), `${tag}: name, phone, what they want and the bad width are marked`);
  check((await text("#e-name-err")) === T.name, `${tag}: the name says why (${await text("#e-name-err")})`);
  check(await b.ev("document.querySelector('[data-enter-form] [name=city]').value === 'Oujda'"), `${tag}: what was typed is kept`);

  // ---- a new client, at the showroom, with sizes
  await b.click("[data-enter-channel] input[value=showroom]");
  await fill({ name: `Salma ${word}`, phone: number, message: "Un miroir arche pour l'entrée", width: "80", height: "120" });
  await save();
  check(await b.wait("/^\\/admin\\/requests\\/D-\\d{4}-\\d{4}$/.test(location.pathname)", 15000), `${tag}: saved, the request opens (${await b.url()})`);
  const first = (await b.url()).split("/").pop();
  check(await b.wait(`document.body.innerText.includes(${JSON.stringify(T.showroom)})`, 10000), `${tag}: it says the client asked at the showroom`);
  check(await b.ev("document.body.innerText.includes('Dimensions : 80 × 120 cm')"), `${tag}: the sizes are in the request`);
  check(await b.ev(`[...document.querySelectorAll('button, a')].some((e) => e.textContent.trim().endsWith(${JSON.stringify(T.quote)}))`), `${tag}: "${T.quote}" is offered`);
  await v.shot("enter-request-saved");
  const c1 = ok(await svc.from("requests").select("source, client_id, clients(name, phone, city)").eq("number", first).single());
  check(c1.source === "showroom" && c1.clients.phone === e164 && c1.clients.city === "Oujda", `${tag}: stored as a showroom request, a new card with the phone in full (${JSON.stringify(c1.clients)})`);

  // ---- the same number again: the same card, the name it already has
  await b.go(`${base}/admin/requests/nouvelle`);
  await fill({ name: "Autre nom", phone: `+212 6 ${run.slice(0, 2)} ${run.slice(2)} 13`, message: "Et une étagère en bois" });
  await save();
  check(await b.wait(`/^\\/admin\\/requests\\/D-/.test(location.pathname) && location.pathname !== '/admin/requests/${first}'`, 15000), `${tag}: a second request opens`);
  check(await b.wait(`document.body.innerText.includes(${JSON.stringify(T.phone)})`, 10000), `${tag}: it says the client asked on the phone`);
  const second = (await b.url()).split("/").pop();
  const c2 = ok(await svc.from("requests").select("client_id, clients(name)").eq("number", second).single());
  check(c2.client_id === c1.client_id && c2.clients.name === `Salma ${word}`, `${tag}: on the same card, which keeps its name (${c2.clients.name})`);

  // ---- in the Inbox, on its channel
  await v.go(`q=${word}`);
  check(await b.wait(`!!document.querySelector('[data-request="${first}"]') && !!document.querySelector('[data-request="${second}"]')`, 10000), `${tag}: both are in the Inbox`);
  check(b.errors.length === 0, `${tag}: no console errors (${b.errors.slice(0, 2).join(" | ")})`);
} finally {
  // requests keep their number and history, as everywhere in these tests
  await v.close();
}
process.exit(done() ? 1 : 0);
