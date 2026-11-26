// Phase 9d: phone alerts, against a local build that sends to a stand-in push service:
//   node scripts/e2e/push-fake.mjs 3196 &
//   VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… PUSH_API_URL=http://127.0.0.1:3196 CRON_SECRET=… (build and start)
//   node scripts/e2e/push.mjs http://localhost:3187 390 844 http://127.0.0.1:3196
// A staff member turns alerts on from the bell, chooses them, gets a test; a site request makes one
// alert; the morning brief goes once however often the hour runs; a dead device cleans itself up;
// an iPhone that isn't on the home screen sees the guide; removing the device stops it all.
import { createECDH, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", pushUrl = "http://127.0.0.1:3196"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const secret = process.env.CRON_SECRET;
if (!secret) throw new Error("CRON_SECRET is needed");

const st = JSON.parse((s => s.slice(s.indexOf("{")))(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" })));
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };
const until = async (fn, ms = 10000) => { for (let t = 0; t < ms; t += 250) { const v = await fn(); if (v) return v; await sleep(250); } return null; };
const sent = async () => (await fetch(`${pushUrl}/sent`)).json();
const clear = () => fetch(`${pushUrl}/sent`, { method: "DELETE" });
const mineSent = async (id) => (await sent()).filter((x) => x.id === id);

const staffId = ok(await svc.auth.admin.listUsers({ perPage: 1000 })).users.find((u) => u.email === team.staff.email)?.id;
if (!staffId) throw new Error("seeded staff user missing");
ok(await svc.from("push_subscriptions").delete().eq("user_id", staffId).select("id"));
ok(await svc.from("notify_prefs").delete().eq("user_id", staffId).select("user_id"));
await clear();

/** a browser whose push manager hands out a subscription to the stand-in (real keys, so the payload is really encrypted) */
async function browser(id, { iphone = false } = {}) {
  const b = await open(w, h);
  await b.send("Browser.grantPermissions", { permissions: ["notifications"], origin: new URL(base).origin });
  if (iphone) {
    await b.send("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1" });
    await b.send("Page.addScriptToEvaluateOnNewDocument", { source: "delete window.PushManager;" });
  } else {
    const ecdh = createECDH("prime256v1"); ecdh.generateKeys();
    const sub = { endpoint: `${pushUrl}/push/${id}`, keys: { p256dh: ecdh.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") } };
    await b.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
      if (location.protocol !== "http:" && location.protocol !== "https:") return;
      const sub = ${JSON.stringify(sub)};
      const obj = { endpoint: sub.endpoint, toJSON: () => sub, unsubscribe: async () => true };
      let has = sessionStorage.getItem("e2e-sub") === "1";
      PushManager.prototype.getSubscription = async function () { return has ? obj : null; };
      PushManager.prototype.subscribe = async function () { has = true; sessionStorage.setItem("e2e-sub", "1"); return obj; };
    })();` });
    b.sub = sub;
  }
  await b.go(`${base}/admin/login`);
  await b.fill('input[name="email"]', team.staff.email);
  await b.fill('input[name="password"]', team.staff.password);
  await b.click("[data-login]");
  await b.wait("location.pathname === '/admin'");
  return b;
}

// ---- turning alerts on, from the bell
const id = `e2e-${w}-${Date.now()}`;
const b = await browser(id);
check(await b.ev("!!document.querySelector('[data-push-hint]')"), `${tag} home: a hint to turn phone alerts on`);
await b.click(w >= 900 ? "[data-notif-link-desk]" : "[data-notif-link]");
check(await b.wait("location.pathname === '/admin/notifications'"), `${tag} bell: opens the notifications page`);
check(await b.wait("!!document.querySelector('[data-push-state=\"ready\"]')"), `${tag} page: this device is ready to be turned on (${await b.ev("document.querySelector('[data-push-state]')?.dataset.pushState")}; ${b.errors.slice(0, 2).join(" | ")})`);
await b.click("[data-push-on]");
check(await b.wait("!!document.querySelector('[data-push-state=\"on\"]')"), `${tag} page: turned on`);
const row = await until(async () => (await svc.from("push_subscriptions").select("id, endpoint, label").eq("user_id", staffId)).data?.find((x) => x.endpoint === b.sub.endpoint));
check(!!row, `${tag} db: the device is stored for this person`);
await b.go(`${base}/admin/notifications`);
check(await b.wait("document.querySelectorAll('[data-push-device]').length === 1"), `${tag} page: the device is listed`);
check(await b.ev("document.querySelector('[data-push-state]')?.dataset.pushState === 'on'"), `${tag} page: after a reload it still knows this device is on`);
await b.go(`${base}/admin`);
check(!(await b.ev("!!document.querySelector('[data-push-hint]')")), `${tag} home: the hint is gone once a device is on`);
await b.go(`${base}/admin/notifications`);

// ---- choices
check(await b.ev("document.querySelector('[data-pref=\"new_request\"]')?.checked === true"), `${tag} prefs: staff get new requests by default`);
check(!(await b.ev("!!document.querySelector('[data-pref=\"weekly_summary\"]')")), `${tag} prefs: the manager-only summary is not offered to staff`);
await b.click('[data-pref="morning_brief"]');
await b.click("[data-prefs-save]");
check(await b.wait("!!document.querySelector('[data-prefs-saved]')"), `${tag} prefs: saved`);
check(ok(await svc.from("notify_prefs").select("morning_brief").eq("user_id", staffId).single()).morning_brief === false, `${tag} prefs: the brief is off in the database`);
await b.click('[data-pref="morning_brief"]');
await b.click("[data-prefs-save]");
await until(async () => ok(await svc.from("notify_prefs").select("morning_brief").eq("user_id", staffId).single()).morning_brief === true);

// ---- a test
await b.click("[data-push-test]");
check(await b.wait("!!document.querySelector('[data-push-tested]')"), `${tag} test: the page says it went`);
const t1 = await mineSent(id);
check(t1.length === 1 && t1[0].ok && t1[0].bytes > 0, `${tag} test: the stand-in got one encrypted, signed message`);

// ---- a site request alerts at once, once
await clear();
const c = await open(w, h);
await c.go(`${base}/fr/contact`);
await c.fill('input[name="name"]', "Nadia Push");
await c.fill('input[name="phone"]', `06${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`);
await c.fill('input[name="city"]', "Oujda");
await c.fill('textarea[name="message"]', "Un miroir rond de 60 cm, pour tester les alertes.");
await c.click('input[name="consent"]');
await c.click('.contact-form button[type="submit"]');
check(await c.wait("!!document.querySelector('[data-request-sent]')", 15000), `${tag} site: the request is sent`);
check(!!(await until(async () => (await mineSent(id)).length >= 1)), `${tag} site request: the phone is alerted`);
await sleep(3000);
check((await mineSent(id)).length === 1, `${tag} site request: exactly one alert`);

// ---- the morning brief: once a day, however often the hour runs
await clear();
ok(await svc.from("automations").update({ enabled: true, wait: 5 }).eq("id", "morning_brief").select("id"));
ok(await svc.from("automation_sends").delete().eq("key", "morning_brief").like("subject", `${staffId}:%`).select("id"));
for (let i = 0; i < 2; i++) {
  const r = await fetch(`${base}/api/cron`, { headers: { Authorization: `Bearer ${secret}` } });
  check(r.ok, `${tag} cron: run ${i + 1} answers`);
}
check((await mineSent(id)).length === 1, `${tag} brief: one alert after two runs`);

// ---- a dead device cleans itself up
const gone = `${pushUrl}/push/gone-${id}`;
ok(await svc.from("push_subscriptions").insert({ user_id: staffId, endpoint: gone, p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth, label: "Vieux" }).select("id"));
await b.go(`${base}/admin/notifications`);
await b.click("[data-push-test]");
check(!!(await until(async () => !(await svc.from("push_subscriptions").select("id").eq("endpoint", gone)).data?.length)), `${tag} gone: the dead device is removed`);

// ---- layout
await b.go(`${base}/admin/notifications`);
check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} page: no sideways scroll`);
const small = await b.ev(`[...document.querySelectorAll('main button, main .check-row, .icon-btn, [data-notif-link-desk]')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim() || e.className).slice(0, 3)`);
check(small.length === 0, `${tag} page: every control is at least 44px (${small.join(" | ")})`);
check(b.errors.length === 0, `${tag} page: no console errors (${b.errors.slice(0, 3).join(" | ")})`);

// ---- iPhone, not on the home screen
const ip = await browser(`${id}-ip`, { iphone: true });
await ip.go(`${base}/admin/notifications`);
check(await ip.wait("document.querySelector('[data-push-state]')?.dataset.pushState === 'ios-guide'"), `${tag} iPhone: the add-to-home-screen guide shows`);
check(await ip.ev("document.querySelectorAll('[data-ios-guide] li').length === 3"), `${tag} iPhone: in three steps`);

// ---- removing the device
await b.go(`${base}/admin/notifications`);
await b.click("[data-push-remove]");
check(await b.wait("document.querySelectorAll('[data-push-device]').length === 0"), `${tag} remove: the device leaves the list`);
check(!(await svc.from("push_subscriptions").select("id").eq("endpoint", b.sub.endpoint)).data?.length, `${tag} remove: and the database`);

ok(await svc.from("automations").update({ enabled: true, wait: 8 }).eq("id", "morning_brief").select("id"));
for (const x of [b, c, ip]) x.close();
done();
