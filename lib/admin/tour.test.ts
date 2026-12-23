import { describe, expect, it } from "vitest";
import { ARTICLES } from "@/lib/admin/help/articles";
import { placesFor, sidebarFor } from "@/lib/admin/nav";
import { ROLES } from "@/lib/admin/permissions/matrix";
import { parseOnboarding, withOnboarding } from "./guide";
import { DAY_TOUR, HINTS, hintFor, tourFor } from "./tour";

describe("the day's tour (CON-310 step 3)", () => {
  it("shows each role only the places it may open, and always the start and the help", () => {
    for (const role of ROLES) {
      const places = new Set(placesFor(role).map((p) => p.key));
      const steps = tourFor(role);
      expect(steps[0].id, role).toBe("bienvenue");
      expect(steps.at(-1)!.id, role).toBe("aide");
      for (const s of steps) if (s.nav) expect(places, `${role} ${s.id}`).toContain(s.nav);
    }
    expect(tourFor("artisan").map((s) => s.id)).toEqual(["bienvenue", "aujourdhui", "atelier", "aide"]);
    expect(tourFor("owner")).toHaveLength(DAY_TOUR.length);
  });
  it("points at a real place, and at the group that holds it when the sidebar folds it", () => {
    const s = sidebarFor("owner");
    const groups = [...s.top, ...s.rest].filter((e) => "items" in e) as { key: string; items: { key: string }[] }[];
    for (const step of DAY_TOUR) {
      if (!step.nav) continue;
      const place = placesFor("owner").find((p) => p.key === step.nav)!;
      expect(place.href, step.id).toBe(step.href);
      if (step.group) expect(groups.find((g) => g.key === step.group)?.items.map((i) => i.key), step.id).toContain(step.nav);
    }
  });
  it("is written in both languages", () => {
    for (const s of DAY_TOUR) for (const x of [s.title, s.body]) expect(x.fr && x.en, s.id).toBeTruthy();
  });
});

describe("the first-visit tips", () => {
  it("shows a page's tip once, to a role that may use it, never a keyboard tip on a phone", () => {
    expect(hintFor("/admin/quotes", "owner", [], { phone: false })?.id).toBe("devis");
    expect(hintFor("/admin/quotes", "owner", ["hint:devis"], { phone: false })).toBeNull();
    expect(hintFor("/admin/quotes/DV-2026-0001", "owner", [], { phone: false })).toBeNull();
    expect(hintFor("/admin/produits", "staff", [], { phone: false })).toBeNull();
    expect(hintFor("/admin/requests", "owner", [], { phone: true })).toBeNull();
    // the artisan has neither button these two tips name (CON-324)
    for (const p of ["/admin/production", "/admin/calendar"]) {
      expect(hintFor(p, "staff", [], { phone: true }), p).not.toBeNull();
      expect(hintFor(p, "artisan", [], { phone: true }), p).toBeNull();
    }
    expect(hintFor("/admin/requests", "owner", [], { phone: false })?.id).toBe("boite");
  });
  it("each points at a real help article, on a page of its own", () => {
    const articles = new Set(ARTICLES.map((a) => a.id));
    expect(new Set(HINTS.map((h) => h.page)).size).toBe(HINTS.length);
    for (const h of HINTS) {
      if (h.help) expect(articles, h.id).toContain(h.help);
      expect(h.text.fr && h.text.en, h.id).toBeTruthy();
    }
  });
});

describe("what a person has seen", () => {
  it("keeps tour and tip marks, once each, and nothing else", () => {
    expect(parseOnboarding({ seen: ["hint:devis", "hint:devis", "tour:journee", "x", 3, "hint:" + "a".repeat(50)] }).seen).toEqual(["hint:devis", "tour:journee"]);
    const now = parseOnboarding({ guideHidden: true });
    const next = withOnboarding(now, { seen: "hint:devis" });
    expect(next).toEqual({ guideHidden: true, seen: ["hint:devis"] });
    expect(withOnboarding(next, { seen: "hint:devis" })).toEqual(next);
    expect(withOnboarding(next, { seen: "drop table" })).toEqual(next);
    expect(withOnboarding(next, { guideHidden: false })).toEqual({ guideHidden: false, seen: ["hint:devis"] });
  });
});
