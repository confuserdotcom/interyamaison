// The admin assistant's panel (CON-335) with a stand-in for Claude: no call leaves the machine.
//   node scripts/e2e/claude-fake.mjs 3197 &   and the app started with
//   ANTHROPIC_BASE_URL=http://127.0.0.1:3197 ANTHROPIC_API_KEY=sk-e2e ASSISTANT_OPEN_TO=team
//   npm run db:seed-users && node scripts/db/dev-root.mjs && node scripts/e2e/assistant-panel.mjs http://localhost:3113 1440 900 fr
// Opens with the button and the keyboard; a chip shows rows with no call to a model; a question shows the
// words and the rows as cards; a change is refused with the page to go to; stop, retry, a slow answer, no
// network, a reached budget; photos made small before they leave; past conversations. SHOTS=<folder> keeps a picture of each state.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open } from "./browser.mjs";
import { devRoot, loginAs, signedIn } from "./login.mjs";

const [base, W = "1440", H = "900", lang = "fr", fake = "http://127.0.0.1:3197"] = process.argv.slice(2);
const w = Number(W), h = Number(H), phone = w < 640, en = lang === "en";
const tag = `${w}px ${lang}`;
const { check, done } = checker();
const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const calls = async () => (await fetch(`${fake}/calls`)).json();
const none = async () => { await fetch(`${fake}/calls`, { method: "DELETE" }); };

const tmp = mkdtempSync(join(tmpdir(), "assistant-"));
const big = join(tmp, "big.jpg"), broken = join(tmp, "broken.jpg");
await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#c9a26b" } }).jpeg().toFile(big);
writeFileSync(broken, "not a picture");

const b = await open(w, h);
const shot = async (name) => { if (process.env.SHOTS) await b.shot(`${process.env.SHOTS}/assistant-${name}-${w}-${lang}.png`); };
const has = (sel) => `!!document.querySelector(${JSON.stringify(sel)})`;
const seen = (sel) => `!!document.querySelector(${JSON.stringify(sel)})?.checkVisibility()`;
const words = () => b.ev("document.querySelector('[data-assistant-panel]').innerText");
/** open and at rest: on a phone the kit ignores a tap that lands while the sheet still slides in */
const ready = () => b.wait(`(() => { const p = document.querySelector("[data-assistant-panel]"); return !!p?.checkVisibility() && p.closest("dialog").getAnimations({ subtree: true }).every((a) => a.playState !== "running" || a.effect.getTiming().iterations === Infinity); })()`, 8000);
/** the last turn's own state */
const turn = (sel = "") => `[...document.querySelectorAll('[data-assistant-turn]')].at(-1)${sel ? `?.querySelector(${JSON.stringify(sel)})` : ""}`;
const settled = (state = "done", ms = 20000) => b.wait(`${turn()}?.dataset.assistantTurn === ${JSON.stringify(state)}`, ms);
const ask = async (q) => { await b.fill("[data-assistant-field]", q); await b.key("Enter"); };
const files = async (sel, paths) => {
  const { root } = await b.send("DOM.getDocument", { depth: 0 });
  const { nodeId } = await b.send("DOM.querySelector", { nodeId: root.nodeId, selector: sel });
  await b.send("DOM.setFileInputFiles", { nodeId, files: paths });
};
/** nothing wider than the screen, every control big enough for a thumb, nothing outside the panel */
const fits = async (name) => {
  const bad = await b.ev(`(() => {
    const panel = document.querySelector('[data-assistant-panel]'), box = panel.getBoundingClientRect(), out = [];
    if (document.documentElement.scrollWidth > innerWidth) out.push("page scrolls sideways");
    if (box.left < 0 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1) out.push("panel outside the screen " + JSON.stringify(box));
    // "hidden" counts too: a finger cannot scroll it, but the browser does, to bring a focused field into sight
    for (let e = panel.parentElement; e && e !== document.body; e = e.parentElement)
      if (getComputedStyle(e).overflowY !== "visible" && e.scrollHeight > e.clientHeight + 1) { out.push("the panel itself can be scrolled away, by " + (e.scrollHeight - e.clientHeight) + " px"); break; }
    const log = document.querySelector('[data-assistant-log]');
    if (log && log.scrollWidth > log.clientWidth + 1) out.push("the conversation scrolls sideways");
    for (const e of panel.querySelectorAll("button, a, textarea")) {
      if (!e.checkVisibility() || e.closest("[data-assistant-words]")) continue;
      const r = e.getBoundingClientRect(), min = innerWidth < 768 ? 44 : 32;
      if (r.height < min - 0.5 || (innerWidth < 768 && r.width < 43.5)) out.push((e.getAttribute("aria-label") || e.textContent).trim().slice(0, 30) + " " + Math.round(r.width) + "x" + Math.round(r.height));
    }
    return out;
  })()`);
  check(bad?.length === 0, `${tag} ${name}: fits the screen, every control is big enough (${bad?.join("; ")})`);
};

// Still needed after CON-432: the budget check below holds the whole day's budget, and "fake:slow" is stopped before
// `message_start`, so its usage is unknown and its full hold stays. Without this the next run finds the budget empty.
const { data: list, error: le } = await svc.auth.admin.listUsers({ perPage: 1000 });
if (le) throw le;
const person = list.users.find((u) => u.email === devRoot().email)?.id;
const giveBack = async () => {
  const { data } = await svc.from("assistant_usage").select("id").eq("person_id", person).eq("state", "open");
  for (const { id } of data ?? []) await svc.rpc("assistant_settle", { p_id: id, p_cost: 0, p_input: 0, p_cache_read: 0, p_cache_write: 0, p_output: 0, p_tools: [], p_latency_ms: 0, p_stop_reason: "e2e" });
};

try {
  await giveBack();
  check(signedIn(await loginAs(b, base)), `${tag} the owner is signed in`);
  await b.ev(`document.cookie = 'adm-lang=${lang}; path=/admin'`);
  await b.go(`${base}/admin/orders`);
  await b.wait(has("[data-assistant-button]"), 15000);
  await none();

  // opening
  await b.click("[data-assistant-button]");
  check(await b.wait(seen("[data-assistant-panel]")), `${tag} the button opens the panel`);
  check(await b.wait("document.activeElement?.matches('[data-assistant-field]')", 4000), `${tag} with the cursor in the question`);
  check((await words()).includes(en ? "What would you like to know?" : "Que voulez-vous savoir ?"), `${tag} an empty panel says what it is for, in ${lang}`);
  await ready();
  await fits("empty"); await shot("empty");
  if (phone) check(await b.ev("!!document.querySelector('[data-assistant-panel]').closest('dialog')?.matches(':modal')"), `${tag} on a phone it is a sheet over the page`);
  else check(!(await b.ev("!!document.querySelector('[data-assistant-panel]').closest(':modal')")), `${tag} on a desk the page beside it stays usable`);
  await b.key("j", { meta: true });
  check(await b.wait(`!(${seen("[data-assistant-panel]")})`, 4000), `${tag} Cmd J closes it, also from the field`);
  await b.key("j", { meta: true });
  check(await b.wait(seen("[data-assistant-panel]"), 4000), `${tag} and opens it`);
  await b.key("Escape");
  check(await b.wait(`!(${seen("[data-assistant-panel]")})`, 4000), `${tag} Escape closes it`);
  await b.key("j", { meta: true });
  await ready();

  // its guide (CON-343): one keyboard stop in the header; a desk keeps the panel beside it, a phone shows the page
  await b.ev("document.querySelector('[data-assistant-help]').focus()");
  check(await b.ev("document.activeElement?.matches('a[data-assistant-help][aria-label]')"), `${tag} the help link takes the keyboard and has a name`);
  await b.key("Enter");
  check(await b.wait("location.pathname === '/admin/aide/assistant' && !!document.querySelector('[data-page] [data-help-article=assistant] [data-help-section=never]')", 15000), `${tag} it opens the assistant's guide`);
  check(await b.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag} the guide fits the screen`);
  await shot("guide");
  if (phone) {
    check(await b.wait(`!(${seen("[data-assistant-panel]")})`, 4000), `${tag} and the sheet steps aside`);
    await b.key("j", { meta: true });
  }
  await ready();

  // chips: rows, and no model
  for (const [chip, kind] of [["today", "today"], ["requests", "request"], ["late", "order"]]) {
    await b.click(`[data-assistant-chip=${chip}]`);
    check(await settled() && await b.ev(`${turn("[data-assistant-card=list]")}?.dataset.kind === '${kind}'`), `${tag} the chip "${chip}" shows its list`);
  }
  check((await b.ev(`${turn("[data-assistant-mine]")}?.textContent`)) === (en ? "Late orders" : "Commandes en retard"), `${tag} each list says which one it is`);
  await shot("chips");
  check((await calls()).length === 0, `${tag} without one call to the model`);

  // a question
  await ask("fake:list combien de commandes ?");
  check(await settled(), `${tag} a question is answered`);
  check(await b.ev(`${turn()}.innerText.includes("Voilà la réponse.")`), `${tag} in words`);
  const rows = await b.ev(`(() => { const c = ${turn("[data-assistant-card=list]")}; return c && { total: Number(c.querySelector("[data-assistant-total]").dataset.assistantTotal), rows: c.querySelectorAll("[data-assistant-row]").length, text: c.innerText }; })()`);
  const { count } = await svc.from("orders").select("id", { count: "exact", head: true });
  check(rows?.total === count, `${tag} and the rows as a card with the real total (${rows?.total} of ${count})`);
  check(rows?.rows === Math.min(5, count), `${tag} five rows at first (${rows?.rows})`);
  check((en ? /Orders/ : /Commandes/).test(rows?.text ?? "") && !/left to pay|promised for\b(?!:)/.test(en ? "" : rows?.text ?? ""), `${tag} the card is in ${lang}`);
  await fits("answer"); await shot("answer");
  const before = (await calls()).length;
  if (count > 5) {
    await b.click("[data-assistant-turn]:last-of-type [data-assistant-all]");
    check(await b.ev(`${turn()}.querySelectorAll("[data-assistant-row]").length`) === Math.min(20, count), `${tag} the others on a tap`);
  }
  if (count > 20) {
    await b.click("[data-assistant-turn]:last-of-type [data-assistant-more]");
    check(await b.wait(`${turn()}.querySelectorAll("[data-assistant-row]").length === ${Math.min(40, count)}`), `${tag} then the next ones`);
  }
  check((await calls()).length === before, `${tag} still without a call to the model`);

  // one record
  const { data: one } = await svc.from("orders").select("number").order("created_at", { ascending: false }).limit(1).single();
  await ask(`fake:get ${one.number}`);
  check(await settled() && await b.ev(`${turn("[data-assistant-card=record]")}?.innerText.includes(${JSON.stringify(one.number)})`), `${tag} one record is a card of its own`);
  await fits("record"); await shot("record");

  // a change is refused, with the page to do it on
  await ask("fake:write mets ce produit hors ligne");
  check(await settled() && await b.ev(`${turn("[data-assistant-card=refused]")}?.dataset.why === 'reads_only'`), `${tag} a change is not done, and a card says so`);
  check(await b.ev(`${turn("[data-assistant-place]")}?.getAttribute("href") === '/admin/produits'`), `${tag} with the page to do it on`);
  await fits("refusal"); await shot("refusal");

  // an answer that fails says why; retry only where it can help
  await ask("fake:refuse");
  check(await settled("failed") && await b.ev(`${turn("[data-assistant-card=stop]")}?.dataset.reason === 'refused' && !${turn("[data-assistant-retry]")}`), `${tag} a refused question says so, with no useless button`);
  check(!(await b.ev(`${turn()}.innerText.includes("Je ne")`)), `${tag} and its half answer is taken back`);
  // the button comes once the stream has closed, just after the words
  await ask("fake:busy");
  check(await settled("failed") && await b.wait(`!!${turn("[data-assistant-retry]")}`, 3000), `${tag} a busy provider offers to try again`);
  await shot("busy");
  const turns = await b.ev("document.querySelectorAll('[data-assistant-turn]').length");
  await b.click("[data-assistant-retry]");
  await b.wait(`${turn()}?.dataset.assistantTurn === "waiting"`, 500);
  check(await settled("failed") && await b.ev("document.querySelectorAll('[data-assistant-turn]').length") === turns, `${tag} trying again stays in the same place`);

  // slow, then stopped
  await ask("fake:slow");
  check(await b.wait(has("[data-assistant-thinking]"), 4000) && await b.ev(has("[data-assistant-stop]")), `${tag} while it thinks there is a stop button`);
  await shot("thinking");
  check(await b.wait(has("[data-assistant-slow]"), 12000), `${tag} a slow answer says that it is slow`);
  await b.ev("new Promise((r) => setTimeout(r, 300))");
  check(await b.ev(`(() => { const l = document.querySelector("[data-assistant-slow]").getBoundingClientRect(), g = document.querySelector("[data-assistant-log]").getBoundingClientRect(); return l.bottom <= g.bottom + 1; })()`), `${tag} where it can be seen`);
  await shot("slow");
  await b.click("[data-assistant-stop]");
  check(await settled("stopped", 3000) && await b.ev(`${has("[data-assistant-send]")} && ${has("[data-assistant-retry]")}`), `${tag} stop stops at once`);
  await shot("stopped");

  // the connection drops in the middle of an answer
  await ask("fake:cut");
  check(await settled("failed") && await b.wait(`!!${turn("[data-assistant-retry]")}`, 3000), `${tag} an answer cut halfway says so and can be asked again`);

  // no network
  await b.send("Network.enable");
  await b.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  check(await b.wait(seen("[data-assistant-offline]"), 4000), `${tag} offline, the panel says so`);
  await b.fill("[data-assistant-field]", "bonjour");
  check(await b.ev("document.querySelector('[data-assistant-send]').disabled"), `${tag} and does not send`);
  await shot("offline");
  await b.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await b.wait(`!${has("[data-assistant-offline]")}`, 4000);
  check(await b.ev("document.querySelector('[data-assistant-field]').value") === "bonjour", `${tag} back online, the words are still there`);

  // photos
  await b.click("[data-assistant-new]");
  check(await b.wait(has("[data-assistant-empty]"), 3000), `${tag} a new conversation starts empty`);
  check(await b.ev(has("[data-assistant-file=camera][capture]")) === phone, `${tag} ${phone ? "the camera is one tap away" : "no camera button on a desk"}`);
  await files("[data-assistant-file=library]", [broken]);
  check(await b.wait(has("[data-assistant-note]"), 5000), `${tag} a file that is no picture is refused in words`);
  await files("[data-assistant-file=library]", [big, big]);
  check(await b.wait(has("[data-assistant-photos='2']"), 8000), `${tag} two photos wait beside the question`);
  await fits("photos"); await shot("photos");
  await b.click("[data-assistant-photo-remove]");
  check(await b.wait(has("[data-assistant-photos='1']"), 3000), `${tag} one can be taken off`);
  await none();
  const title = `photo ${tag} ${Date.now()}`;
  await ask(title);
  check(await settled() && await b.ev(`!!${turn("[data-assistant-sent-photo]")}`), `${tag} the photo goes with the question`);
  const { data: conv } = await svc.from("assistant_conversations").select("id, assistant_attachments(path, width, height)").eq("title", title);
  const kept = conv?.[0]?.assistant_attachments ?? [];
  check(conv?.length === 1 && kept.length === 1 && kept[0].width === 1280 && kept[0].height === 853, `${tag} one conversation, one photo, 1280 px on its long side (${JSON.stringify(kept.map((k) => [k.width, k.height]))})`);
  check(JSON.stringify((await calls()).at(-1)?.messages ?? "").includes("cannot see photos yet"), `${tag} the model is told it cannot see it`);

  // past conversations
  await b.click("[data-assistant-new]");
  await b.click("[data-assistant-past]");
  check(await b.wait(has(`[data-assistant-conversation="${conv?.[0]?.id}"]`), 8000), `${tag} the conversation is in the list of past ones`);
  await fits("past"); await shot("past");
  await b.click(`[data-assistant-conversation="${conv?.[0]?.id}"]`);
  check(await b.wait(`${has("[data-assistant-log]")} && ${turn()}?.innerText.includes(${JSON.stringify(title)})`, 8000), `${tag} and opens again`);
  check(await b.wait(`${turn("[data-assistant-sent-photo]")}?.naturalWidth === 1280`, 8000), `${tag} with its photo`);
  await ask("fake:list encore");
  check(await settled(), `${tag} and goes on`);
  await b.click("[data-assistant-past]");
  await b.wait(has(`[data-assistant-conversation="${conv?.[0]?.id}"]`), 8000);
  await b.click(`[data-assistant-conversation="${conv?.[0]?.id}"]`);
  await b.wait(has("[data-assistant-again]"), 8000);
  const n = (await calls()).length;
  await b.click("[data-assistant-again]");
  check(await b.wait(`!!${turn("[data-assistant-card=list]")}`, 8000) && (await calls()).length === n, `${tag} an old list is read again on a tap, with no call to the model`);

  // the budget of the day: held for this person, given back at the end
  const { data: caps, error: ce } = await svc.from("assistant_settings").select("person_day_cents").eq("id", 1).single();
  if (ce) throw ce;
  const { error } = await svc.rpc("assistant_hold", { p_person: person, p_conversation: conv[0].id, p_model: "e2e", p_max_cost: caps.person_day_cents * 10_000, p_person_cap: 9e9, p_company_cap: 9e9 });
  if (error) throw error;
  await ask("encore une question");
  check(await settled("failed") && /^cap_/.test(await b.ev(`${turn("[data-assistant-card=stop]")}?.dataset.reason`) ?? ""), `${tag} a reached budget says so`);
  check(await b.ev(`!${turn("[data-assistant-retry]")}`), `${tag} and does not offer to try again`);
  await fits("budget"); await shot("budget");

  // following a row
  await b.click("[data-assistant-new]");
  await b.click("[data-assistant-chip=today]");
  await settled();
  if (await b.ev(has("[data-assistant-row]"))) {
    const to = await b.ev("new URL(document.querySelector('[data-assistant-row]').href).pathname");
    await b.click("[data-assistant-row]");
    check(await b.wait(`location.pathname === ${JSON.stringify(to)}`, 15000), `${tag} a row opens its page (${to})`);
    if (phone) check(await b.wait(`!(${seen("[data-assistant-panel]")})`, 4000), `${tag} and the sheet steps aside`);
    else check(await b.ev(`${seen("[data-assistant-panel]")} && ${has("[data-assistant-row]")}`), `${tag} and the panel stays, with its conversation`);
  }
  // the busy and cut answers are 200 streams; only the browser's own offline and cut errors are expected
  const errors = b.errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to (load|fetch)|network error|NetworkError/i.test(e));
  check(errors.length === 0, `${tag} no console errors (${errors.slice(0, 3).join(" | ")})`);
} finally {
  await giveBack();
  rmSync(tmp, { recursive: true, force: true });
  b.close();
}
process.exit(done() ? 1 : 0);
