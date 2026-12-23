import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EN } from "@/lib/admin/i18n/en";
import { CAPS } from "@/lib/admin/permissions/matrix";
import { DAY_TOUR, HINTS } from "@/lib/admin/tour";
import { ARTICLES, TOPICS } from "./articles";
import { articleById, articlesFor, forPage, searchHelp } from "./find";

const texts = (a: (typeof ARTICLES)[number]) => [a.title, a.summary, ...a.steps, ...(a.sections ?? []).flatMap((x) => [x.title, ...x.lines]), ...(a.tips ?? [])];

describe("the help articles (CON-310)", () => {
  it("each has a unique id, a known topic, and every text in French and English", () => {
    expect(new Set(ARTICLES.map((a) => a.id)).size).toBe(ARTICLES.length);
    for (const a of ARTICLES) {
      expect(a.id, a.id).toMatch(/^[a-z0-9-]+$/);
      expect(TOPICS.map((t) => t.id), a.id).toContain(a.topic);
      expect(a.steps.length, a.id).toBeGreaterThan(1);
      for (const x of texts(a)) {
        expect(x.fr.trim(), `${a.id}: ${x.en}`).not.toBe("");
        expect(x.en.trim(), `${a.id}: ${x.fr}`).not.toBe("");
      }
    }
    for (const t of TOPICS) expect(ARTICLES.some((a) => a.topic === t.id), t.id).toBe(true);
  });

  it("names only permissions that exist", () => {
    for (const a of ARTICLES) for (const c of [a.cap ?? []].flat()) expect(Object.keys(CAPS), a.id).toContain(c);
  });

  // a link or a page that leads nowhere is worse than none
  it("links only to admin pages that exist", () => {
    const root = join(process.cwd(), "app/admin/(app)");
    const exists = (path: string) => {
      let dir = root;
      for (const part of path.replace(/^\/admin\/?/, "").split("/").filter(Boolean)) {
        const kids = readdirSync(dir).filter((k) => statSync(join(dir, k)).isDirectory());
        const next = kids.find((k) => k === part) ?? kids.find((k) => /^\[.+\]$/.test(k));
        if (!next) return false;
        dir = join(dir, next);
      }
      return existsSync(join(dir, "page.tsx"));
    };
    for (const a of ARTICLES) {
      for (const p of a.pages) expect(exists(p), `${a.id}: page ${p}`).toBe(true);
      for (const s of [...a.steps, ...(a.sections ?? []).flatMap((x) => x.lines)]) if (s.href) expect(exists(s.href.split("?")[0]), `${a.id}: link ${s.href}`).toBe(true);
    }
  });

  // An article writes what is on screen «in French» and “in English”. Each one must still be on
  // screen: a renamed button fails here, instead of the help sending someone after a button that
  // is gone.
  it("names buttons and pages exactly as the admin shows them", () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const k of readdirSync(d)) {
        const f = join(d, k);
        if (statSync(f).isDirectory()) walk(f);
        else if (/\.(tsx?|mjs)$/.test(k) && !/\.test\./.test(k) && !f.includes(join("lib", "admin", "help"))) files.push(f);
      }
    };
    walk(join(process.cwd(), "app/admin"));
    walk(join(process.cwd(), "lib"));
    walk(join(process.cwd(), "components/admin"));
    const source = files.map((f) => readFileSync(f, "utf8")).join("\n");
    const english = new Set(Object.values(EN));
    const quoted = (s: string, open: string, close: string) => [...s.matchAll(new RegExp(`${open}\\s*([^${close}]+?)\\s*${close}`, "g"))].map((m) => m[1]);
    const missing: string[] = [];
    let checked = 0;
    // the tour and the first-visit tips (CON-310 step 3) name buttons too
    const all = [
      ...ARTICLES.map((a) => ({ id: a.id, xs: texts(a) })),
      ...DAY_TOUR.map((s) => ({ id: `tour ${s.id}`, xs: [s.title, s.body] })),
      ...HINTS.map((h) => ({ id: `hint ${h.id}`, xs: [h.text] })),
    ];
    for (const a of all) {
      for (const x of a.xs) {
        for (const l of quoted(x.fr, "«", "»")) { checked++; if (!source.includes(l)) missing.push(`${a.id} fr «${l}»`); }
        for (const l of quoted(x.en, "“", "”")) { checked++; if (!english.has(l) && !source.includes(l)) missing.push(`${a.id} en “${l}”`); }
      }
    }
    expect(missing).toEqual([]);
    // the check reads the labels at all: a broken pattern would find none and pass
    expect(checked).toBeGreaterThan(100);
    expect(quoted("Puis «Créer la commande» et « Le coursier a payé ».", "«", "»")).toEqual(["Créer la commande", "Le coursier a payé"]);
    expect(source.includes("Un bouton qui n'existe pas")).toBe(false);
  });
});

describe("finding an article", () => {
  it("offers the page's own articles first, and the records under it too", () => {
    expect(forPage("/admin/orders/C-2026-0012", "owner").map((a) => a.id)).toEqual(expect.arrayContaining(["fabriquer", "livrer", "encaisser", "facturer"]));
    expect(forPage("/admin/produits/miroir-lune", "owner")[0].topic).toBe("catalogue");
    expect(forPage("/admin", "owner").map((a) => a.id)).toEqual(["se-reperer"]);
    expect(forPage("/admin/nowhere", "owner")).toEqual([]);
  });
  it("shows each role only what it may do", () => {
    expect(articlesFor("staff").map((a) => a.id)).not.toContain("inviter");
    expect(articlesFor("owner").map((a) => a.id)).toContain("inviter");
    expect(articlesFor("artisan").map((a) => a.id)).toEqual(expect.arrayContaining(["fabriquer", "stock", "mot-de-passe"]));
    expect(articlesFor("artisan").map((a) => a.id)).not.toContain("encaisser");
    expect(forPage("/admin/settings/users", "staff").map((a) => a.id)).toEqual(["mot-de-passe"]);
  });
  it("finds by any word, without accents, in either language, the title first", () => {
    expect(searchHelp("facture", "fr", "owner")[0].id).toBe("facturer");
    expect(searchHelp("reglages equipe", "fr", "owner")[0].id).toBe("inviter");
    expect(searchHelp("invoice", "fr", "owner")[0].id).toBe("facturer");
    expect(searchHelp("lost phone", "en", "owner")[0].id).toBe("mot-de-passe");
    expect(searchHelp("devis", "fr", "owner").map((a) => a.id).slice(0, 2)).toEqual(expect.arrayContaining(["devis-accepte"]));
    expect(searchHelp("xyzzy", "fr", "owner")).toEqual([]);
    expect(searchHelp(" ", "fr", "owner")).toEqual([]);
    // a word that must all be there: "facture" alone finds it; "facture pizza" does not
    expect(searchHelp("facture pizza", "fr", "owner")).toEqual([]);
  });
  it("hides from search what the role may not do", () => {
    expect(searchHelp("inviter", "fr", "staff").map((a) => a.id)).not.toContain("inviter");
  });
  it("gives no link to a page the role would be refused (CON-324)", () => {
    const links = (role: Parameters<typeof articlesFor>[0], id: string) => articleById(id, role)!.steps.flatMap((s) => s.href ?? []);
    expect(links("owner", "fabriquer")).toEqual(["/admin/orders", "/admin/production"]);
    expect(links("artisan", "fabriquer")).toEqual(["/admin/production"]);
    expect(links("artisan", "stock")).toEqual(["/admin/stock", "/admin/stock/commandes"]);
  });
  it("shows the assistant's guide to everyone, the costs link only to who may open it (CON-343)", () => {
    const costs = (role: Parameters<typeof articlesFor>[0]) => articleById("assistant", role)!.sections!.flatMap((x) => x.lines.flatMap((l) => l.href ?? []));
    expect(costs("owner")).toEqual(["/admin/settings/assistant"]);
    expect(costs("manager")).toEqual(["/admin/settings/assistant"]);
    expect(costs("artisan")).toEqual([]);
    // the words of a section are searched too
    expect(searchHelp("anthropic", "fr", "staff").map((a) => a.id)).toContain("assistant");
    expect(searchHelp("mme alaoui", "fr", "owner").map((a) => a.id)).toEqual(["assistant"]);
  });
  it("finds an article by its id", () => {
    expect(articleById("sav", "owner")?.topic).toBe("after");
    expect(articleById("nope", "owner")).toBeUndefined();
  });
});

describe("French quotation marks", () => {
  it("take a narrow no-break space inside, in French only", async () => {
    const { said } = await import("./find");
    expect(said("Puis «Livrée» et « Compris ».", "fr")).toBe("Puis «\u202fLivrée\u202f» et «\u202fCompris\u202f».");
    expect(said("Then “Delivered”.", "en")).toBe("Then “Delivered”.");
  });
});
