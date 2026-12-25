import { describe, expect, it } from "vitest";
import { type NavEntry, currentHref, isGroup, pagesOf, phoneBarFor, placesFor, primaryFor, sidebarFor, tabsAt } from "./nav";

import { type Role, can } from "@/lib/admin/permissions/matrix";

const ROLES = ["owner", "manager", "staff", "artisan", "accountant"] as const;
const hrefs = (role: Role) => placesFor(role).map((i) => i.href);
const labels = (items: { label: string }[]) => items.map((i) => i.label);
const groupsOf = (role: Role) => [...sidebarFor(role).top, ...sidebarFor(role).rest].filter(isGroup);
/** one line per row: a page is its key, a group is key(entries) */
const outline = (l: NavEntry[]) => l.map((e) => (isGroup(e) ? `${e.key}(${e.items.map((i) => i.key).join(",")})` : e.key));

describe("primaryFor (the phone's bottom bar)", () => {
  it("gives the sales team Today, Inbox, Orders, Clients", () => {
    for (const r of ["owner", "manager", "staff"] as const)
      expect(labels(primaryFor(r))).toEqual(["Aujourd'hui", "Boîte de réception", "Commandes", "Clients"]);
  });

  it("gives the artisan the work and the accountant the books", () => {
    expect(labels(primaryFor("artisan"))).toEqual(["Aujourd'hui", "Production", "Livraisons", "Matériaux"]);
    expect(labels(primaryFor("accountant"))).toEqual(["Aujourd'hui", "Commandes", "Factures", "Tableau de bord"]);
  });

  it("only lists places the role may open", () => {
    for (const r of ROLES) for (const i of primaryFor(r)) expect(hrefs(r), `${r} ${i.href}`).toContain(i.href);
  });

  it("has an English label for every entry", () => {
    for (const r of ROLES) for (const i of [...pagesOf(sidebarFor(r)), ...groupsOf(r)]) expect(i.en, i.key).toBeTruthy();
  });
});

describe("sidebarFor (nine places, ADR 0021)", () => {
  it("gives the owner nine places in the order of the work, the rest in the account menu", () => {
    const s = sidebarFor("owner");
    expect(outline(s.top)).toEqual(["today", "inbox", "quotes", "orders", "atelier(production,deliveries,calendar)", "clients"]);
    expect(outline(s.rest)).toEqual(["stock(stock,purchases,suppliers)", "catalogue(products,shop,prices,promotions)", "finances(invoices,dashboard)"]);
    // CON-310: Aide joins the account menu, last
    expect(outline(s.account)).toEqual(["sav", "journal", "settings", "help"]);
    expect(s.top.length + s.rest.length).toBe(9);
  });

  it("reaches every place the role may open, each exactly once", () => {
    for (const r of ROLES) expect(pagesOf(sidebarFor(r)).map((i) => i.href).sort(), r).toEqual([...hrefs(r)].sort());
  });

  it("shows a group of one as the page itself", () => {
    for (const r of ROLES) for (const g of groupsOf(r)) expect(g.items.length, `${r} ${g.key}`).toBeGreaterThan(1);
  });

  it("starts every group folded, but the artisan's Atelier", () => {
    for (const r of ROLES) expect(groupsOf(r).filter((g) => g.open).map((g) => g.key), r).toEqual(r === "artisan" ? ["atelier"] : []);
  });

  it("gives every group its own icon for the folded rail, never one of a page's icons", () => {
    for (const r of ROLES) {
      const icons = groupsOf(r).map((g) => g.icon);
      expect(new Set(icons).size, r).toBe(icons.length);
      for (const i of pagesOf(sidebarFor(r))) expect(icons, `${r} ${i.key}`).not.toContain(i.icon);
    }
  });

  it("gives every group a short key for the adm-ui cookie", () => {
    for (const r of ROLES) for (const g of groupsOf(r)) expect(g.key).toMatch(/^[a-z][a-z0-9-]{0,23}$/);
  });

  it("shows Tarifs and Promos to whoever may open those pages", () => {
    for (const r of ROLES) {
      const all = pagesOf(sidebarFor(r)).map((i) => i.href);
      expect(all.includes("/admin/boutique/prix"), r).toBe(can(r, "catalogue.write"));
      // the page asks for catalogue.write (runs them) or reports.read (reads them and their results)
      expect(all.includes("/admin/boutique/promotions"), r).toBe(can(r, "catalogue.write") || can(r, "reports.read"));
    }
  });

  it("marks Tarifs or Promos, not Boutique, as the current place on their pages", () => {
    expect(currentHref("/admin/boutique/prix", placesFor("owner"))).toBe("/admin/boutique/prix");
    expect(currentHref("/admin/boutique/promotions", placesFor("owner"))).toBe("/admin/boutique/promotions");
    expect(currentHref("/admin/boutique", placesFor("owner"))).toBe("/admin/boutique");
  });

  it("puts tabs on the pages of Atelier and Finances, not on a record or an ungrouped page", () => {
    const s = sidebarFor("owner");
    expect(tabsAt(s, "/admin/deliveries")?.key).toBe("atelier");
    expect(tabsAt(s, "/admin/dashboard")?.key).toBe("finances");
    for (const p of ["/admin/calendar/nouveau", "/admin/orders", "/admin/stock"]) expect(tabsAt(s, p), p).toBeNull();
    // the accountant opens only the Agenda in Atelier: one page, no tabs
    expect(tabsAt(sidebarFor("accountant"), "/admin/calendar")).toBeNull();
  });

  it("never renames an entry key: admin_prefs stores them (CON-91)", () => {
    expect(placesFor("owner").map((i) => i.key).sort()).toEqual([
      "calendar", "clients", "dashboard", "deliveries", "help", "inbox", "invoices", "journal", "orders", "prices", "production",
      "products", "promotions", "purchases", "quotes", "sav", "settings", "shop", "stock", "suppliers", "today",
    ]);
  });
});

describe("placesFor (permissions)", () => {
  it("hides manager-only places from staff instead of greying them", () => {
    expect(hrefs("manager")).toEqual(expect.arrayContaining(["/admin/settings", "/admin/dashboard"]));
    for (const h of ["/admin/settings", "/admin/dashboard", "/admin/boutique"]) expect(hrefs("staff")).not.toContain(h);
  });

  it("gives the owner every place", () => {
    for (const h of ["/admin/settings", "/admin/dashboard", "/admin/boutique", "/admin/stock/suppliers"]) expect(hrefs("owner")).toContain(h);
  });

  it("keeps the artisan to the work: no sales, no money, no settings", () => {
    expect(hrefs("artisan")).toEqual(expect.arrayContaining(["/admin", "/admin/production", "/admin/deliveries", "/admin/stock"]));
    for (const h of ["/admin/requests", "/admin/quotes", "/admin/orders", "/admin/clients", "/admin/dashboard", "/admin/settings", "/admin/stock/suppliers", "/admin/boutique"])
      expect(hrefs("artisan")).not.toContain(h);
  });

  it("shows the accountant sales, purchasing and reports but nothing to run", () => {
    expect(hrefs("accountant")).toEqual(expect.arrayContaining(["/admin/orders", "/admin/quotes", "/admin/stock/commandes", "/admin/stock/suppliers", "/admin/dashboard"]));
    for (const h of ["/admin/production", "/admin/deliveries", "/admin/boutique", "/admin/settings"]) expect(hrefs("accountant")).not.toContain(h);
  });
});

describe("phoneBarFor", () => {
  it("is the four primaries then Plus, for every role", () => {
    for (const r of ROLES) {
      const bar = phoneBarFor(r);
      expect(bar).toHaveLength(5);
      expect(bar.slice(0, 4)).toEqual(primaryFor(r));
      expect(bar.at(-1)!.href).toBe("/admin/menu");
    }
  });
});

describe("currentHref", () => {
  const items = placesFor("manager");

  it("matches the deepest place that contains the path", () => {
    expect(currentHref("/admin/stock/commandes/BC-2026-0049", items)).toBe("/admin/stock/commandes");
    expect(currentHref("/admin/stock/abc", items)).toBe("/admin/stock");
    expect(currentHref("/admin/orders/C-2026-0445", items)).toBe("/admin/orders");
  });

  it("matches home only on itself", () => {
    expect(currentHref("/admin", items)).toBe("/admin");
    expect(currentHref("/admin/unknown", items)).toBeNull();
  });

  it("does not match a prefix that is not a path segment", () => {
    expect(currentHref("/admin/ordersx", items)).toBeNull();
  });

  it("counts a place's extra paths as that place", () => {
    expect(currentHref("/admin/reviews", items)).toBe("/admin/clients");
    expect(currentHref("/admin/demandes/12", items)).toBe("/admin/requests");
    expect(currentHref("/admin/commandes/W-1", items)).toBe("/admin/orders");
  });
});
