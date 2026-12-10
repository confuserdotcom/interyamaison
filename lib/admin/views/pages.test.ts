import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { VIEW_PAGES } from "./pages";

// the app and the database must agree on who may open a page's saved views
const dir = "supabase/migrations";
const sql = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(`${dir}/${f}`, "utf8"))
  .join("\n");
const fn = sql.slice(sql.lastIndexOf("function public.view_page_cap"));
const dbCaps = Object.fromEntries([...fn.slice(0, fn.indexOf("$$;")).matchAll(/when '([a-z-]+)' then '([a-z.]+)'/g)].map((m) => [m[1], m[2]]));

describe("pages with saved views (CON-90)", () => {
  it("uses the same capability as public.view_page_cap", () => {
    for (const [page, p] of Object.entries(VIEW_PAGES)) expect(dbCaps[page], page).toBe(p.cap);
  });
});
