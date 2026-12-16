import { describe, expect, it } from "vitest";
import {
  accountFor,
  currentHref,
  moreFor,
  pagesFor,
  phoneBarFor,
  placeAt,
  primaryFor,
  sidebarPlacesFor,
} from "./nav";

import { type Role, can } from "@/lib/admin/permissions/matrix";

const ROLES = ["owner", "manager", "staff", "artisan", "accountant"] as const;
const hrefs = (role: Role) => pagesFor(role).map((i) => i.href);
const labels = (items: { label: string }[]) => items.map((i) => i.label);
const keys = (items: { key: string }[]) => items.map((i) => i.key);
const tabsOf = (role: Role, k: string) => sidebarPlacesFor(role).find((p) => p.key === k)?.tabs?.map((t) => t.href) ?? [];

describe("the sidebar: nine places named after the work (ADR 0021)", () => {
  it("gives the owner the six daily places, then Gestion with Stock, Catalogue, Finances", () => {
    expect(labels(primaryFor("owner"))).toEqual(["Aujourd'hui", "Boîte", "Devis", "Commandes", "Atelier", "Clients"]);
    expect(moreFor("owner").map((g) => g.key)).toEqual(["gestion"]);
    expect(labels(moreFor("owner")[0].items)).toEqual(["Stock", "Catalogue", "Finances"]);
  });

  it("keeps SAV, Journal and Réglages out of the sidebar, in the account menu", () => {
    const side = sidebarPlacesFor("owner").flatMap((p) => p.tabs ?? []).map((t) => t.href);
    for (const h of ["/admin/sav", "/admin/journal", "/admin/settings"]) expect(side).not.toContain(h);
    expect(accountFor("owner").map((i) => i.href)).toEqual(["/admin/sav", "/admin/journal", "/admin/settings"]);
  });

  it("reaches every page the role may open: a sidebar tab or the account menu, nothing lost", () => {
    for (const r of ROLES) {
      const shown = [...sidebarPlacesFor(r).flatMap((p) => p.tabs ?? []), ...accountFor(r)].map((i) => i.href).sort();
      expect(shown, r).toEqual([...hrefs(r)].sort());
    }
  });

  it("gives each place its pages as tabs, and links the place to its first tab", () => {
    expect(tabsOf("owner", "atelier")).toEqual(["/admin/production", "/admin/deliveries", "/admin/calendar"]);
    expect(tabsOf("owner", "stock")).toEqual(["/admin/stock", "/admin/stock/commandes", "/admin/stock/suppliers"]);
    expect(tabsOf("owner", "catalogue")).toEqual(["/admin/produits", "/admin/boutique", "/admin/boutique/prix", "/admin/boutique/promotions"]);
    expect(tabsOf("owner", "finances")).toEqual(["/admin/invoices", "/admin/dashboard"]);
    for (const r of ROLES) for (const p of sidebarPlacesFor(r)) expect(p.href, `${r} ${p.key}`).toBe(p.tabs![0].href);
  });

  it("shows a tab only when the role may open its page, and a place only when it has a tab", () => {
    for (const r of ROLES) {
      for (const p of sidebarPlacesFor(r)) {
        expect(p.tabs!.length, `${r} ${p.key}`).toBeGreaterThan(0);
        for (const t of p.tabs!) expect(hrefs(r), `${r} ${t.href}`).toContain(t.href);
      }
    }
  });

  it("keeps the artisan to the work: Today, Atelier and Stock, Materials only", () => {
    expect(keys(primaryFor("artisan"))).toEqual(["today", "atelier"]);
    expect(keys(moreFor("artisan").flatMap((g) => g.items))).toEqual(["stock"]);
    expect(tabsOf("artisan", "stock")).toEqual(["/admin/stock", "/admin/stock/commandes"]);
    expect(accountFor("artisan")).toEqual([]);
  });

  it("gives the accountant the money, and of the workshop only the calendar", () => {
    expect(keys(sidebarPlacesFor("accountant"))).toEqual(["today", "inbox", "quotes", "orders", "atelier", "clients", "stock", "catalogue", "finances"]);
    expect(tabsOf("accountant", "atelier")).toEqual(["/admin/calendar"]);
    expect(tabsOf("accountant", "catalogue")).toEqual(["/admin/produits", "/admin/boutique/promotions"]);
  });

  it("links a place to the first tab the role may open", () => {
    // the accountant may not open Production or Livraisons: Atelier opens on Agenda
    expect(sidebarPlacesFor("accountant").find((p) => p.key === "atelier")?.href).toBe("/admin/calendar");
  });

  it("has an English label for every place and tab", () => {
    for (const r of ROLES) for (const p of sidebarPlacesFor(r)) for (const i of [p, ...p.tabs!]) expect(i.en, i.href).toBeTruthy();
  });

  it("gives the Gestion section its own icon for the folded rail, never one of its places' icons", () => {
    for (const r of ROLES) for (const g of moreFor(r)) expect(g.items.map((i) => i.icon)).not.toContain(g.icon);
  });

  it("uses keys the adm-ui cookie and admin_prefs accept", () => {
    for (const r of ROLES) {
      for (const k of [...moreFor(r).map((g) => g.key), ...keys(sidebarPlacesFor(r))]) expect(k).toMatch(/^[a-z][a-z0-9-]{0,23}$/);
    }
  });

  it("shows Tarifs and Promos to whoever may open those pages", () => {
    for (const r of ROLES) {
      expect(tabsOf(r, "catalogue").includes("/admin/boutique/prix"), r).toBe(can(r, "catalogue.write"));
      expect(tabsOf(r, "catalogue").includes("/admin/boutique/promotions"), r).toBe(can(r, "catalogue.write") || can(r, "reports.read"));
    }
  });
});

describe("pagesFor (permissions)", () => {
  it("hides manager-only pages from staff instead of greying them", () => {
    expect(hrefs("manager")).toEqual(expect.arrayContaining(["/admin/settings", "/admin/dashboard"]));
    for (const h of ["/admin/settings", "/admin/dashboard", "/admin/boutique"]) expect(hrefs("staff")).not.toContain(h);
  });

  it("gives the owner every page", () => {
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
  it("is at most four places, then Plus, for every role", () => {
    for (const r of ROLES) {
      const bar = phoneBarFor(r);
      expect(bar.length, r).toBeLessThanOrEqual(5);
      expect(bar.at(-1)!.href).toBe("/admin/menu");
      for (const i of bar.slice(0, -1)) expect(keys(sidebarPlacesFor(r)), `${r} ${i.key}`).toContain(i.key);
    }
  });

  it("gives the sales team Today, Inbox, Orders, Clients and the artisan the work", () => {
    for (const r of ["owner", "manager", "staff"] as const) expect(keys(phoneBarFor(r))).toEqual(["today", "inbox", "orders", "clients", "menu"]);
    expect(keys(phoneBarFor("artisan"))).toEqual(["today", "atelier", "stock", "menu"]);
    expect(keys(phoneBarFor("accountant"))).toEqual(["today", "orders", "clients", "finances", "menu"]);
  });
});

describe("placeAt (the place and tab a page belongs to)", () => {
  it("finds the place and the open tab, deep paths included", () => {
    expect(placeAt("/admin/deliveries/12", "owner")).toMatchObject({ place: { key: "atelier" }, tab: "/admin/deliveries" });
    expect(placeAt("/admin/stock/commandes/BC-2026-0049", "owner")).toMatchObject({ place: { key: "stock" }, tab: "/admin/stock/commandes" });
    expect(placeAt("/admin/boutique/prix", "owner")).toMatchObject({ place: { key: "catalogue" }, tab: "/admin/boutique/prix" });
    expect(placeAt("/admin", "owner")).toMatchObject({ place: { key: "today" }, tab: "/admin" });
  });

  it("puts reviews in the Inbox and web orders in Orders", () => {
    expect(placeAt("/admin/reviews", "owner")?.place.key).toBe("inbox");
    expect(placeAt("/admin/commandes/W-1", "owner")?.place.key).toBe("orders");
  });

  it("is null on account pages and unknown paths", () => {
    for (const p of ["/admin/settings", "/admin/sav/3", "/admin/journal", "/admin/unknown"]) expect(placeAt(p, "owner"), p).toBeNull();
  });
});

describe("currentHref", () => {
  const items = pagesFor("manager");

  it("matches the deepest page that contains the path", () => {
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

  it("counts a page's extra paths as that page", () => {
    expect(currentHref("/admin/reviews", items)).toBe("/admin/requests");
    expect(currentHref("/admin/demandes/12", items)).toBe("/admin/requests");
    expect(currentHref("/admin/commandes/W-1", items)).toBe("/admin/orders");
  });

  it("marks Tarifs or Promotions, not Boutique, on their pages", () => {
    expect(currentHref("/admin/boutique/prix", pagesFor("owner"))).toBe("/admin/boutique/prix");
    expect(currentHref("/admin/boutique/promotions", pagesFor("owner"))).toBe("/admin/boutique/promotions");
    expect(currentHref("/admin/boutique", pagesFor("owner"))).toBe("/admin/boutique");
  });
});
