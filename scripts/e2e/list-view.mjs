// What the Stock, Suppliers and Inbox view tests share (CON-175): the local database, signing in with
// the admin in one language, and the moves a person makes on a list built with the views kit.
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { open } from "./browser.mjs";
import { loginAs } from "./login.mjs";

export const ok = ({ data, error }) => { if (error) throw error; return data; };

/** the service client (local only), the seeded team, and a word only this run uses */
export async function setup() {
  const st = await supabaseStatus();
  if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
  const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
  const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
  // letters only: the search reads digits as a phone
  const word = `Vue${[...run].map((d) => "abcdefghij"[Number(d)]).join("")}`;
  return { svc, team, run, word };
}

/** what the database could not save must not stay in the way of the next run */
export async function cleaned(steps) {
  for (const step of steps) {
    const { error } = await step();
    if (error) console.log(`(left behind: ${error.message})`);
  }
}

/** a browser signed in as `who`, the admin in `lang`; `close` gives the person their language back */
export async function session({ svc, who, base, w, h, lang, path }) {
  const { users } = ok(await svc.auth.admin.listUsers({ perPage: 1000 }));
  const id = users.find((u) => u.email === who.email).id;
  const before = ok(await svc.from("admin_prefs").select("lang").eq("user_id", id).maybeSingle());
  ok(await svc.from("admin_prefs").upsert({ user_id: id, lang }));
  const b = await open(w, h);
  await loginAs(b, base, who);
  await b.ev(`document.cookie = "adm-lang=${lang}; Path=/admin"`);
  const shots = process.env.SHOTS;
  if (shots) mkdirSync(shots, { recursive: true });

  const ROWS = "document.querySelectorAll('[data-view-table] tr[data-view-row]').length";
  const view = {
    b,
    go: async (qs = "") => {
      await b.go(`${base}${path}${qs ? `?${qs}` : ""}`);
      await b.wait("!!document.querySelector('[data-view-bar]')", 20000);
    },
    /** load the very same address again */
    reload: async () => {
      await b.go(`${base}${await b.url()}`);
      await b.wait("!!document.querySelector('[data-view-bar]')", 20000);
    },
    rows: () => b.ev(ROWS),
    hasRows: (n) => b.wait(`${ROWS} === ${n}`, 8000),
    /** "low:2,ok:3": the sections as shown, each with the count its heading says */
    sections: () => b.ev("[...document.querySelectorAll('[data-view-section]')].map((s) => s.dataset.viewSection + ':' + (s.querySelector('th span span:last-child')?.textContent.match(/^\\d+/)?.[0] ?? '?')).join()"),
    sectionOf: (sel) => b.ev(`document.querySelector(${JSON.stringify(sel)})?.closest('[data-view-section]')?.dataset.viewSection ?? null`),
    param: (k) => b.ev(`new URLSearchParams(location.search).get(${JSON.stringify(k)})`),
    isParam: (k, v) => b.wait(`new URLSearchParams(location.search).get(${JSON.stringify(k)}) === ${JSON.stringify(v)}`, 8000),
    /** open a menu of the bar (filter, sort, display) and press the item with this name */
    pick: async (menu, label) => {
      const item = `[...document.querySelectorAll('[role=menuitemcheckbox], [role=menuitemradio]')].find((e) => e.checkVisibility() && e.textContent.trim() === ${JSON.stringify(label)})`;
      await b.click(`[data-view-${menu}]`);
      if (!(await b.wait(`!!${item}`, 4000))) return false;
      // by keyboard, as a person could: the menu acts on the item it has highlighted, which a
      // scripted click (or a click with no mouse move before it) does not change
      await b.ev(`${item}.focus()`);
      await b.key("Enter");
      await b.key("Escape");
      return true;
    },
    shot: async (name) => shots && b.shot(`${shots}/${name}-${w}-${lang}.png`),
    /** nothing scrolls sideways (the page, nor the table in its card), and every control of the list is 44 px to tap on a phone */
    roomy: async () => {
      const out = [];
      if (await b.ev("document.documentElement.scrollWidth > innerWidth")) out.push("the page scrolls sideways");
      if (await b.ev("(() => { const t = document.querySelector('[data-view-table]'); return !!t && t.scrollWidth > t.clientWidth + 1; })()")) out.push("the table scrolls sideways");
      if (w < 768)
        out.push(...(await b.ev(`[...document.querySelectorAll('[data-view-bar] button, [data-view-table] button, [data-view-table] a:not(.dt-main)')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 44)
          .map((e) => (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30))`)));
      return out;
    },
    close: async () => {
      b.close();
      await svc.from("admin_prefs").update({ lang: before?.lang ?? null }).eq("user_id", id);
    },
  };
  return view;
}
