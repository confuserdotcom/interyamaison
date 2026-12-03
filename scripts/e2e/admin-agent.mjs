// UI SDK agent bridge in the admin (CON-46, ADR 0005): the controls show up in
// window.agent.snapshot() by their labels, act() drives them, and a control marked
// data-agent-confirm (sign-out here) is refused.
//   node scripts/db/seed-users.mjs && node scripts/e2e/admin-agent.mjs http://localhost:3116 1440 900
import { checker, open, sleep } from "./browser.mjs";
import { loginAs } from "./login.mjs";
import { act, find, ready, snapshot } from "./agent.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H), phone = w < 768;
const { check, done } = checker();
const tag = `${w}px`;
const b = await open(w, h);
const landed = await loginAs(b, base);
check(!/^\/admin\/(login|mfa)/.test(landed), `${tag}: dev root signs in (${landed})`);

// Plus page: the theme switch is a segmented control the bridge can read and drive
await b.go(`${base}/admin/menu`);
check(await ready(b), `${tag}: window.agent is on the page`);
const theme = await find(b, "Thème");
check(theme?.component === "segmented-control", `${tag}: the bridge sees the theme switch (${theme?.component})`);
check(theme?.actions?.includes("setValue"), `${tag}: the theme switch can be set (${theme?.actions})`);
const r = await act(b, [{ ref: "Thème", action: "setValue", args: ["dark"] }]);
check(r?.ok, `${tag}: act sets the theme (${r?.error?.message ?? "ok"})`);
check(await b.wait(`document.documentElement.dataset.theme === 'dark'`, 2000), `${tag}: the page turns dark from an agent step`);
await sleep(400); // the thumb slides for 200 ms
const thumb = await b.ev(`(() => { const i = document.querySelector('[data-theme-switch] [data-slot="segmented-control-indicator"]'); const c = document.querySelector('[data-theme-choice="dark"]'); if (!i || !c) return null; const a = i.getBoundingClientRect(), z = c.getBoundingClientRect(); return Math.abs(a.left - z.left) < 4 && Math.abs(a.width - z.width) < 4 ? true : JSON.stringify([a.left, a.width, z.left, z.width]); })()`);
check(thumb === true, `${tag}: the thumb sits under the chosen segment (${thumb})`);
check(await b.ev(`[...document.querySelectorAll('[data-theme-choice]')].every((e) => e.getBoundingClientRect().height >= (${phone} ? 44 : 28))`), `${tag}: segment targets big enough`);
await act(b, [{ ref: "Thème", action: "setValue", args: ["system"] }]);
check(await b.wait(`!('theme' in document.documentElement.dataset)`, 2000), `${tag}: back to Auto`);

// keyboard, as a person: the group is one tab stop and the arrows move the choice
check(await b.ev(`document.querySelector('[data-theme-switch]')?.getAttribute('role') === 'radiogroup'`), `${tag}: the theme switch is a radio group to a screen reader`);
await b.ev(`document.querySelector('[data-theme-choice="system"]').focus()`);
await b.key("ArrowRight");
check(await b.wait(`document.documentElement.dataset.theme === 'light'`, 2000), `${tag}: ArrowRight picks Clair`);
check(await b.ev(`document.activeElement?.dataset.themeChoice === 'light'`), `${tag}: focus follows the choice`);
await b.key("ArrowLeft");
check(await b.wait(`!('theme' in document.documentElement.dataset)`, 2000), `${tag}: ArrowLeft goes back to Auto`);

// the account menu (desk): seen by the bridge, and sign-out is refused to an agent
if (!phone) {
  await b.go(`${base}/admin/orders`);
  await ready(b);
  const all = await snapshot(b);
  const menu = all.find((c) => c.component === "menu");
  check(!!menu, `${tag}: the account menu is in the snapshot (${all.map((c) => `${c.component}:${c.label}`).join(", ")})`);
  await b.click("[data-user-menu]");
  check(await b.wait(`!!document.querySelector('[data-signout]')`, 3000), `${tag}: the account menu opens`);
  const out = await act(b, [{ ref: menu?.ref ?? "menu", action: "press", args: ["Se déconnecter"] }]);
  check(!out?.ok && /person/i.test(out?.error?.message ?? ""), `${tag}: an agent may not sign the person out (${out?.error?.message})`);
  await b.key("Escape");
  check(await b.wait(`!document.querySelector('[data-signout]')`, 2000), `${tag}: Esc closes the account menu`);
  check(await b.ev(`document.activeElement?.hasAttribute('data-user-menu')`), `${tag}: focus goes back to the account button`);
  check(!(await b.url()).startsWith("/admin/login"), `${tag}: still signed in`);
  // keyboard: Enter opens, arrows move, Esc closes
  await b.key("Enter");
  check(await b.wait(`!!document.querySelector('[data-signout]')`, 2000), `${tag}: Enter opens the account menu`);
  await b.key("ArrowDown");
  check(await b.ev(`!!document.activeElement?.closest('[data-slot="menu-content"]') || !!document.querySelector('[data-slot="menu-content"] [data-highlighted]')`), `${tag}: arrows move inside the menu`);
  await b.key("Escape");
}

check(b.errors.length === 0, `${tag}: no page errors (${b.errors.slice(0, 3).join(" | ")})`);
b.close();
await sleep(100);
process.exit(done() ? 1 : 0);
