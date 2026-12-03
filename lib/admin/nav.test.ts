import { describe, expect, it } from "vitest";
import { currentHref, groupsFor, phoneBarFor } from "./nav";

import type { Role } from "@/lib/admin/permissions/matrix";

const hrefs = (role: Role) => groupsFor(role).flatMap((g) => g.items.map((i) => i.href));

describe("groupsFor", () => {
  it("groups the manager's places by job, in the D23 order", () => {
    expect(groupsFor("owner").map((g) => g.label)).toEqual([null, "Ventes", "Atelier", "Stock", null, "Catalogue", null]);
  });

  it("hides manager-only places from staff instead of greying them", () => {
    expect(hrefs("manager")).toContain("/admin/settings");
    expect(hrefs("manager")).toContain("/admin/dashboard");
    expect(hrefs("staff")).not.toContain("/admin/settings");
    expect(hrefs("staff")).not.toContain("/admin/dashboard");
    expect(hrefs("staff")).not.toContain("/admin/boutique");
  });

  it("drops a group left empty for a role", () => {
    for (const g of groupsFor("staff")) expect(g.items.length).toBeGreaterThan(0);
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

  it("gives quotes, production, deliveries and stock their own entries", () => {
    for (const h of ["/admin/quotes", "/admin/production", "/admin/deliveries", "/admin/stock"]) expect(hrefs("staff")).toContain(h);
  });
});

describe("phoneBarFor", () => {
  it("has five slots ending with Plus", () => {
    for (const r of ["owner", "manager", "staff", "artisan", "accountant"] as const) {
      const bar = phoneBarFor(r);
      expect(bar).toHaveLength(5);
      expect(bar.at(-1)!.href).toBe("/admin/menu");
    }
  });

  it("gives staff Livraisons where the manager has Rechercher", () => {
    expect(phoneBarFor("staff").map((i) => i.label)).toEqual(["Aujourd'hui", "Demandes", "Commandes", "Livraisons", "Plus"]);
    expect(phoneBarFor("manager").map((i) => i.label)).toEqual(["Aujourd'hui", "Demandes", "Commandes", "Rechercher", "Plus"]);
    expect(phoneBarFor("owner").map((i) => i.label)).toEqual(["Aujourd'hui", "Demandes", "Commandes", "Rechercher", "Plus"]);
  });

  it("gives the artisan the work and the accountant the books", () => {
    expect(phoneBarFor("artisan").map((i) => i.label)).toEqual(["Aujourd'hui", "Production", "Livraisons", "Matériaux", "Plus"]);
    expect(phoneBarFor("accountant").map((i) => i.label)).toEqual(["Aujourd'hui", "Commandes", "Tableau de bord", "Rechercher", "Plus"]);
  });

  it("only puts places on the bar that the role may open", () => {
    for (const r of ["owner", "manager", "staff", "artisan", "accountant"] as const) {
      const open = new Set([...hrefs(r), "/admin/menu", "/admin/search"]);
      for (const i of phoneBarFor(r)) expect(open.has(i.href), `${r} ${i.href}`).toBe(true);
    }
  });
});

describe("currentHref", () => {
  const items = groupsFor("manager").flatMap((g) => g.items);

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
  });
});
