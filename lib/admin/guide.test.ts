import { describe, expect, it } from "vitest";
import { ARTICLES } from "@/lib/admin/help/articles";
import { ROLES } from "@/lib/admin/permissions/matrix";
import { type GuideFacts, factsFor, guideFor, parseOnboarding } from "./guide";

const none: GuideFacts = {
  detailsSaved: false, invoicingReady: false, teamSize: 1, liveProducts: 0, materials: 0,
  answered: 0, quotes: 0, orders: 0, deliveries: 0, stepsDone: 0, stockCounts: 0,
};
const ids = (g: ReturnType<typeof guideFor>) => g?.rows.map((r) => r.id);

describe("the set-up guide (CON-310)", () => {
  it("gives the owner the whole set-up, then a first sale", () => {
    const g = guideFor("owner", none)!;
    expect(g.title.fr).toBe("Préparez votre atelier");
    expect(ids(g)).toEqual(["coordonnees", "factures", "equipe", "produit", "materiaux", "vente"]);
    expect([g.done, g.total, g.next]).toEqual([0, 6, "coordonnees"]);
  });
  it("leaves out what a role may not do: the manager neither edits the atelier's details nor invites", () => {
    expect(ids(guideFor("manager", none))).toEqual(["factures", "produit", "materiaux", "vente"]);
  });
  it("gives the workshop team and the artisan their own day", () => {
    expect(guideFor("staff", none)!.title.fr).toBe("Bien démarrer");
    expect(ids(guideFor("staff", none))).toEqual(["repondre", "devis", "livraison"]);
    expect(ids(guideFor("artisan", none))).toEqual(["etape", "inventaire"]);
  });
  it("has no guide for the accountant, who sets nothing up", () => {
    expect(guideFor("accountant", none)).toBeNull();
  });
  it("ticks each task from what was really done, and points at the first one left", () => {
    const g = guideFor("owner", { ...none, detailsSaved: true, invoicingReady: true, teamSize: 3, orders: 1 })!;
    expect(g.rows.filter((r) => r.done).map((r) => r.id)).toEqual(["coordonnees", "factures", "equipe", "vente"]);
    expect([g.done, g.next]).toEqual([4, "produit"]);
    // the owner alone is no team
    expect(guideFor("owner", none)!.rows.find((r) => r.id === "equipe")!.done).toBe(false);
  });
  it("says when everything is done", () => {
    const all: GuideFacts = { ...none, detailsSaved: true, invoicingReady: true, teamSize: 2, liveProducts: 1, materials: 4, orders: 1 };
    const g = guideFor("owner", all)!;
    expect([g.done, g.total, g.next]).toEqual([6, 6, null]);
    expect(g.finished.fr).toBe("Votre atelier est prêt");
    expect(guideFor("staff", { ...none, answered: 1, quotes: 1, deliveries: 1 })!.finished.fr).toBe("Vous êtes prêt");
  });
  it("links each task to a real help article and an admin page, in both languages", () => {
    const articles = new Set(ARTICLES.map((a) => a.id));
    for (const role of ROLES) {
      for (const r of guideFor(role, none)?.rows ?? []) {
        if (r.help) expect(articles, `${role} ${r.id}`).toContain(r.help);
        expect(r.href, r.id).toMatch(/^\/admin\//);
        expect(r.title.en && r.why.en && r.title.fr && r.why.fr, r.id).toBeTruthy();
      }
    }
  });
});

describe("what the page asks the database", () => {
  it("only the facts this person's guide reads", () => {
    expect(factsFor("artisan").sort()).toEqual(["stepsDone", "stockCounts"]);
    expect(factsFor("staff").sort()).toEqual(["answered", "deliveries", "quotes"]);
    expect(factsFor("accountant")).toEqual([]);
    expect(factsFor("manager").sort()).toEqual(["invoicingReady", "liveProducts", "materials", "orders"]);
  });
});

describe("what a person chose about the guide", () => {
  it("reads a stored choice, and anything else as none yet", () => {
    // step 3 adds what the person has seen beside it
    expect(parseOnboarding({ guideHidden: true })).toEqual({ guideHidden: true, seen: [] });
    for (const x of [null, undefined, "x", [], { guideHidden: "yes" }, {}]) expect(parseOnboarding(x)).toEqual({ guideHidden: false, seen: [] });
  });
});
