import { currentHref, placesFor } from "@/lib/admin/nav";
import { type Role, can } from "@/lib/admin/permissions/matrix";
import { ARTICLES, type HelpArticle, type HelpStep } from "./articles";

type Lang = "fr" | "en";

/** whether the page a step links to is one this role may open: the place it sits in is on their menu */
function opens(role: Role, href: string): boolean {
  const place = currentHref(href.split("?")[0], placesFor("owner"));
  return !place || placesFor(role).some((p) => p.href === place);
}

/**
 * The articles this role may use: one about inviting the team is not shown to someone who cannot.
 * A step or a line keeps its words but loses its link when the page would refuse them (CON-324).
 */
export function articlesFor(role: Role): HelpArticle[] {
  const reachable = (s: HelpStep) => (s.href && !opens(role, s.href) ? { ...s, href: undefined } : s);
  return ARTICLES.filter((a) => !a.cap || [a.cap].flat().some((c) => can(role, c)))
    .map((a) => ({ ...a, steps: a.steps.map(reachable), sections: a.sections?.map((x) => ({ ...x, lines: x.lines.map(reachable) })) }));
}

export const articleById = (id: string, role: Role): HelpArticle | undefined => articlesFor(role).find((a) => a.id === id);

/** how closely a path sits under a page: its length when it is that page or a record under it, else 0 */
const reach = (path: string, page: string) => (page === "/admin" ? (path === "/admin" ? 1 : 0) : path === page || path.startsWith(`${page}/`) ? page.length : 0);

/**
 * The articles for the page a person is on, the closest first: on an order, those about orders;
 * on a product, those about products. "Se repérer" always closes the list on the home page.
 */
export function forPage(path: string, role: Role): HelpArticle[] {
  return articlesFor(role)
    .map((a, i) => ({ a, i, r: Math.max(0, ...a.pages.map((p) => reach(path, p))) }))
    .filter((x) => x.r > 0)
    .sort((x, y) => y.r - x.r || x.i - y.i)
    .map((x) => x.a);
}

/** French guillemets take a narrow no-break space inside: « Livrée », never «Livrée» nor a « alone at a line's end */
export const said = (s: string, lang: "fr" | "en") => (lang === "fr" ? s.replace(/«\s*/g, "«\u202f").replace(/\s*»/g, "\u202f»") : s);

/** lower case, no accents, apostrophes as spaces: "Réglages" and "reglages" are the same word */
export const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’'«»“”]/g, " ");

/**
 * The articles a search finds, best first. Every word typed must be somewhere in the article
 * (in either language, so "facture" finds it in English too); a word in the title counts most.
 */
export function searchHelp(term: string, lang: Lang, role: Role): HelpArticle[] {
  const words = fold(term).split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return [];
  const other: Lang = lang === "fr" ? "en" : "fr";
  return articlesFor(role)
    .map((a, i) => {
      const title = fold(`${a.title[lang]} ${a.title[other]}`);
      const head = fold(`${a.summary[lang]} ${a.words ?? ""}`);
      const body = fold([...a.steps, ...(a.sections ?? []).flatMap((x) => [x.title, ...x.lines]), ...(a.tips ?? [])].map((s) => `${s[lang]} ${s[other]}`).join(" ") + ` ${a.summary[other]}`);
      let score = 0;
      for (const w of words) {
        const s = title.includes(w) ? 3 : head.includes(w) ? 2 : body.includes(w) ? 1 : 0;
        if (!s) return null;
        score += s;
      }
      return { a, i, score };
    })
    .filter((x): x is { a: HelpArticle; i: number; score: number } => x !== null)
    .sort((x, y) => y.score - x.score || x.i - y.i)
    .map((x) => x.a);
}
