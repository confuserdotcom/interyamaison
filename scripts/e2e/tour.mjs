// CON-310 step 3: the day's tour and the first-visit tips. Against a local build with a local database:
//   npm run e2e:tour   (or: npm run db:seed-users && node scripts/e2e/tour.mjs http://localhost:3112 1440 900)
// The tour dims the page and lights up each place in the real menu (the sidebar on a desk, the bottom
// bar on a phone), moves on with its buttons or the arrow keys, keeps the keyboard in its card, and
// once left does not offer itself again. A list page shows its tip once, until "Compris", and not
// again after a reload. A keyboard tip is not shown on a phone. The artisan's tour skips sales.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const desk = w >= 768;
const shots = process.env.SHOTS ?? "/tmp";
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const st = await supabaseStatus();
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };
const users = ok(await svc.auth.admin.listUsers({ perPage: 1000 })).users;
const reset = (who) => svc.from("admin_prefs").update({ onboarding: {} }).eq("user_id", users.find((u) => u.email === who.email)?.id);

async function signIn(who) {
  const m = await open(w, h);
  await m.go(`${base}/admin/login`);
  await m.fill('input[name="email"]', who.email);
  await m.fill('input[name="password"]', who.password);
  await m.click("[data-login]");
  await m.wait("!location.pathname.startsWith('/admin/login')");
  await m.go(`${base}/admin/settings`);
  await m.wait("!!document.querySelector('input[name=code], [data-help-button]')", 15000);
  if (await m.ev("!!document.querySelector('input[name=code]')")) {
    await m.fill('input[name="code"]', await freshCode(who.totpSecret));
    await m.click("[data-verify]");
    await m.wait("!location.pathname.startsWith('/admin/mfa')", 15000);
  }
  return m;
}
const card = "document.querySelector('[data-tour-card]')";
// the help panel slides in: a click while it moves lands where the button was, not where it is
const settled = "(() => { const b = document.querySelector('[data-help-tour]'); if (!b?.checkVisibility()) return false; const r = b.getBoundingClientRect(); const was = window.__helpAt; window.__helpAt = r.left; return r.left >= 0 && r.right <= innerWidth && was === r.left; })()";
const step = () => `document.querySelector('[data-tour]')?.dataset.tour`;
const overlaps = (sel) => `(() => { const a = document.querySelector('[data-tour-spot]')?.getBoundingClientRect(); const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((e) => e.getBoundingClientRect().width > 0)?.getBoundingClientRect();
  return !!a && !!b && a.left <= b.left + 1 && a.top <= b.top + 1 && a.right >= b.right - 1 && a.bottom >= b.bottom - 1; })()`;

// the tours and tips seen before this run do not count
await Promise.all([reset(team.owner), reset(team.artisan)]);
const m = await signIn(team.owner);
try {
  await m.go(`${base}/admin`);
  await m.wait("!!document.querySelector('[data-today]')", 15000);
  // a desk starts it from the guide; a phone from the help panel
  if (desk) {
    check(await m.wait("!!document.querySelector('[data-guide-tour]')", 5000), `${tag} the guide offers the tour`);
    await m.click("[data-guide-tour]");
  } else {
    await m.click("[data-help-button]");
    await m.wait(settled, 8000);
    await m.click("[data-help-tour]");
  }
  check(await m.wait(`!!${card}`, 8000), `${tag} the tour starts`);
  check(await m.ev("/^1 sur \\d+$/.test(document.querySelector('[data-tour-count]').textContent)"), `${tag} it says where it is`);
  check(await m.ev("document.activeElement?.matches('[data-tour-next]')"), `${tag} the keyboard is in its card`);
  await m.click("[data-tour-next]");
  check(await m.wait(`${step()} === 'aujourdhui'`, 3000), `${tag} "Suivant" moves on`);
  await m.key("ArrowRight");
  check(await m.wait(`${step()} === 'boite'`, 3000), `${tag} so does the right arrow`);
  const inbox = desk ? "[data-nav=side] [data-nav-key=inbox]" : '[data-nav=bar] a[href="/admin/requests"]';
  check(await m.wait(overlaps(inbox), 3000), `${tag} it lights up the inbox in the ${desk ? "sidebar" : "bottom bar"}`);
  await m.shot(`${shots}/con-310-tour-${w}.png`);
  await m.key("ArrowLeft");
  check(await m.wait(`${step()} === 'aujourdhui'`, 3000), `${tag} the left arrow goes back`);
  // the keyboard stays in the card
  for (let i = 0; i < 4; i++) await m.key("Tab");
  check(await m.ev(`${card}.contains(document.activeElement)`), `${tag} Tab never leaves the card`);
  const small = await m.ev(`[...${card}.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < (innerWidth < 768 ? 44 : 32)).map((b) => b.textContent)`);
  check(small.length === 0, `${tag} every button is big enough to tap (${small.join(", ")})`);
  check(!(await m.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} no sideways scroll`);
  await m.key("Escape");
  check(await m.wait(`!${card}`, 3000), `${tag} Escape leaves the tour`);
  await m.go(`${base}/admin`);
  await m.wait("!!document.querySelector('[data-today]')", 15000);
  check(await m.wait("!document.querySelector('[data-guide-tour]')", 5000), `${tag} once left, the guide no longer offers it`);

  // first-visit tips
  await m.go(`${base}/admin/quotes`);
  check(await m.wait("document.querySelector('[data-first-hint]')?.dataset.firstHint === 'devis'", 15000), `${tag} Devis shows its tip on the first visit`);
  await m.shot(`${shots}/con-310-hint-${w}.png`);
  await m.click("[data-first-hint-ok]");
  check(await m.wait("!document.querySelector('[data-first-hint]')", 3000), `${tag} "Compris" puts it away`);
  await m.go(`${base}/admin/quotes`);
  await m.wait("!!document.querySelector('[data-help-button]')", 15000);
  check(await m.ev("!document.querySelector('[data-first-hint]')"), `${tag} and it does not come back after a reload`);
  await m.go(`${base}/admin/requests`);
  await m.wait("!!document.querySelector('[data-help-button]')", 15000);
  if (desk) check(await m.wait("document.querySelector('[data-first-hint]')?.dataset.firstHint === 'boite'", 5000), `${tag} the inbox's keyboard tip shows on a desk`);
  else check(await m.ev("!document.querySelector('[data-first-hint]')"), `${tag} the inbox's keyboard tip is not shown on a phone`);

  // English
  await m.ev("document.cookie = 'adm-lang=en; path=/'");
  await m.go(`${base}/admin/clients`);
  await m.wait("!!document.querySelector('[data-first-hint]')", 15000);
  check(/^Tip: filter the list/.test(await m.ev("document.querySelector('[data-first-hint]').innerText")), `${tag} a tip reads in English`);
} finally {
  await m.ev("document.cookie = 'adm-lang=; path=/; max-age=0'").catch(() => {});
  await reset(team.owner);
  m.close();
}

// the artisan's tour: no sales stops
const a = await signIn(team.artisan);
try {
  await a.go(`${base}/admin`);
  await a.wait("!!document.querySelector('[data-help-button]')", 15000);
  await a.click("[data-help-button]");
  await a.wait(settled, 8000);
  await a.click("[data-help-tour]");
  check(await a.wait("/^1 sur 4$/.test(document.querySelector('[data-tour-count]')?.textContent ?? '')", 8000), `${tag} the artisan's tour has 4 stops, no sales`);
  await a.key("Escape");
} finally {
  await reset(team.artisan);
  a.close();
}

process.exit(done() ? 1 : 0);
