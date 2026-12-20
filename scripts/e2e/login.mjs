// Signs in as the local dev root (scripts/db/dev-root.mjs; local Supabase only), with the two-step code.
import { readFileSync } from "node:fs";
import { sleep } from "./browser.mjs";
import { totp } from "./totp.mjs";
import { devRootId } from "../db/dev-root-id.mjs";

/** the dev root this session signs in as: the shared one, or its own when DEV_ROOT is set (CON-123) */
export const devRoot = () => JSON.parse(readFileSync(new URL(`../db/${devRootId(process.env.DEV_ROOT).file}`, import.meta.url), "utf8"));

/** a code from a 30 s window no earlier login used, so the server never sees a replay */
let lastWindow = 0;
export async function freshCode(secret) {
  let win = Math.floor(Date.now() / 30000);
  if (win <= lastWindow) { await sleep((lastWindow + 1) * 30000 - Date.now() + 1500); win = Math.floor(Date.now() / 30000); }
  if (Date.now() % 30000 > 27000) { await sleep(3500); win = Math.floor(Date.now() / 30000); }
  lastWindow = win;
  return totp(secret);
}

export async function loginAs(b, base, who = devRoot()) {
  await b.go(`${base}/admin/login`);
  await b.wait("!!document.querySelector('input[name=email]')", 20000); // a busy runner can be slow to send the page
  await b.fill('input[name="email"]', who.email);
  await b.fill('input[name="password"]', who.password);
  await b.click("[data-login]");
  await b.wait("location.pathname !== '/admin/login' || !!document.querySelector('[role=alert]')?.textContent.trim()");
  // the two-step code, and once more with the next window's code if the first is turned down: a test
  // that went on from the code page failed later on a page that "did not open" (CON-361)
  for (let i = 0; i < 2 && who.totpSecret && (await b.url()).startsWith("/admin/mfa"); i++) {
    await b.fill('input[name="code"]', await freshCode(who.totpSecret));
    await b.click("[data-verify]");
    await b.wait("!location.pathname.startsWith('/admin/mfa')", 15000);
  }
  const url = await b.url();
  if (!signedIn(url)) console.log(`  sign-in stopped at ${url}: ${await b.ev("document.querySelector('[role=alert]')?.textContent.trim() || document.querySelector('h1')?.textContent.trim() || ''")}`);
  return url;
}

/** past both the password and the two-step code */
export const signedIn = (url) => !/^\/admin\/(login|mfa)/.test(url);
