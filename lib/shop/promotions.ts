// Promotions (ADR 0006, CON-79). A promotion is a row in `promotions`; these pure functions
// decide which one a line gets. Only priceFor calls them, so every screen and the checkout
// agree. No stacking: on each line the single biggest discount wins.

import { z } from "zod";
import { type CategoryId, categoryIds } from "./catalog";

export type Promotion = {
  id: string;
  name: string;
  /** everything, catalogue families, chosen products (by slug), or every made-to-measure estimate */
  scope: "all" | "categories" | "products" | "custom";
  categories: CategoryId[];
  products: string[];
  /** percent: 1 to 90; amount: dirhams off each piece */
  kind: "percent" | "amount";
  value: number;
  /** ISO times: from startsAt (included) to endsAt (excluded); no end runs until switched off */
  startsAt: string;
  endsAt: string | null;
  /** upper case; applies only when the visitor typed it */
  code: string | null;
  active: boolean;
};

/** what priceFor needs to apply promotions: the ones that exist, the moment, and the code typed */
export type Deal = { promotions: Promotion[]; now: Date; code?: string };

/** the promotion a line got, copied onto the order so later changes never alter it */
export type Applied = { id: string; name: string; code: string | null; off: number };

/** what a line is, for deciding which promotions cover it */
export type LineScope = {
  /** the catalogue family, or the family of a studio piece */
  category: CategoryId | null;
  /** the catalogue product whose price the line has, if any */
  slug: string | null;
  /** a made-to-measure estimate rather than a catalogue price */
  estimate: boolean;
};

export const normCode = (c: string | null | undefined) => (c ?? "").trim().toUpperCase() || null;

/** dirhams off one piece: a percent to the nearest whole dirham, never more than the price */
export function discountOn(unit: number, p: Pick<Promotion, "kind" | "value">): number {
  const off = p.kind === "percent" ? Math.round((unit * p.value) / 100) : Math.round(p.value);
  return Math.max(0, Math.min(unit, off));
}

const covers = (p: Promotion, l: LineScope) => {
  switch (p.scope) {
    case "all": return true;
    case "categories": return !!l.category && p.categories.includes(l.category);
    case "products": return !!l.slug && p.products.includes(l.slug);
    case "custom": return l.estimate;
  }
};

const runs = (p: Promotion, now: Date, code: string | null) => {
  const t = now.getTime();
  return p.active && Date.parse(p.startsAt) <= t && (p.endsAt === null || t < Date.parse(p.endsAt)) && (p.code === null || p.code === code);
};

const endOf = (p: Promotion) => (p.endsAt === null ? Infinity : Date.parse(p.endsAt));

/** the one promotion this line gets, or null; ties go to the one ending first, then the lower id */
export function bestPromotion(promotions: Promotion[], line: LineScope, unit: number, now: Date, code?: string): Applied | null {
  const typed = normCode(code);
  let best: { p: Promotion; off: number } | null = null;
  for (const p of promotions) {
    if (!runs(p, now, typed) || !covers(p, line)) continue;
    const off = discountOn(unit, p);
    if (off <= 0) continue;
    if (!best || off > best.off || (off === best.off && (endOf(p) < endOf(best.p) || (endOf(p) === endOf(best.p) && p.id < best.p.id)))) best = { p, off };
  }
  return best && { id: best.p.id, name: best.p.name, code: best.p.code, off: best.off };
}

const rowSchema = z.object({
  id: z.string(),
  name: z.string(),
  scope: z.enum(["all", "categories", "products", "custom"]),
  categories: z.array(z.string()).nullish(),
  products: z.array(z.string()).nullish(),
  kind: z.enum(["percent", "amount"]),
  value: z.number().positive(),
  starts_at: z.string(),
  ends_at: z.string().nullish(),
  code: z.string().nullish(),
  active: z.boolean(),
});

/** what rowToPromotion() needs of a `promotions` row */
export const PROMO_COLUMNS = "id, name, scope, categories, products, kind, value, starts_at, ends_at, code, active";

/** a `promotions` row as priceFor uses it; null for a row that cannot be trusted (it is then ignored) */
export function rowToPromotion(row: unknown): Promotion | null {
  const r = rowSchema.safeParse(row);
  if (!r.success) return null;
  const d = r.data;
  if (d.kind === "percent" && d.value > 90) return null;
  return {
    id: d.id, name: d.name, scope: d.scope,
    categories: (d.categories ?? []).filter((c): c is CategoryId => (categoryIds as readonly string[]).includes(c)),
    products: d.products ?? [],
    kind: d.kind, value: d.value,
    startsAt: d.starts_at, endsAt: d.ends_at ?? null,
    code: normCode(d.code), active: d.active,
  };
}

// ---- Showing promotions on the site (CON-81) ----
// Pages are cached, so the moment they were built is not the moment they are read. The page carries
// the list of promotions; the browser picks the "phase" it is in (how many starts and ends have passed)
// and prices with a moment inside that phase. Same phase, same prices, so the server render and the
// browser agree until a start or an end actually passes, and then the browser flips on its own.

/** every start and end of the promotions that are on, once each, earliest first (ms since epoch) */
export function changeTimes(promotions: Promotion[]): number[] {
  const t = new Set<number>();
  for (const p of promotions) {
    if (!p.active) continue;
    t.add(Date.parse(p.startsAt));
    if (p.endsAt !== null) t.add(Date.parse(p.endsAt));
  }
  return [...t].filter(Number.isFinite).sort((a, b) => a - b);
}

/** how many of the change times have passed at `ms` (a start counts from its exact moment) */
export const phaseAt = (times: number[], ms: number) => times.filter((x) => x <= ms).length;

/** a moment inside phase `k`: every moment of one phase gives the same prices */
export const phaseMoment = (times: number[], k: number) => new Date(k === 0 ? (times[0] ?? 0) - 1 : times[k - 1]);

/** the promotion the banner speaks of: public, running now, the one ending first; null when none */
export function bannerPromotion(promotions: Promotion[], now: Date): Promotion | null {
  const open = promotions.filter((p) => p.code === null && runs(p, now, null));
  open.sort((a, b) => endOf(a) - endOf(b) || (a.id < b.id ? -1 : 1));
  return open[0] ?? null;
}

const FAMILY: Record<CategoryId, { fr: string; en: string }> = {
  miroirs: { fr: "les miroirs", en: "mirrors" },
  neons: { fr: "les néons LED", en: "LED neon" },
  bois: { fr: "le bois mural", en: "wood walls" },
  "papier-peint": { fr: "le papier peint", en: "wallpaper" },
  tableaux: { fr: "les tableaux", en: "art" },
  "sur-mesure": { fr: "le sur-mesure", en: "made-to-measure" },
};

const list = (xs: string[], and: string) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${and} ${xs.at(-1)}`);

/** the last day a promotion runs, as people say it in Oujda ("jusqu’au 24 décembre", "until 24 December") */
function lastDay(endsAt: string, lang: "fr" | "en") {
  const d = new Date(Date.parse(endsAt) - 1); // the end is excluded: the day before midnight is the last one
  const parts = new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", timeZone: "Africa/Casablanca" }).formatToParts(d);
  const day = parts.find((x) => x.type === "day")!.value;
  const month = parts.find((x) => x.type === "month")!.value;
  return lang === "fr" ? `${day === "1" ? "1er" : day} ${month}` : `${day} ${month}`;
}

/** one line for the banner: what is off, on what, until when */
export function promoHeadline(p: Promotion, lang: "fr" | "en"): string {
  const fr = lang === "fr";
  const amount = p.kind === "percent"
    ? (fr ? `−${p.value} %` : `${p.value}%`)
    : `${fr ? "−" : ""}${new Intl.NumberFormat(fr ? "fr-FR" : "en-US").format(p.value)} DH`;
  const on = (() => {
    switch (p.scope) {
      case "all": return fr ? "sur toute la boutique" : "off everything";
      case "custom": return fr ? "sur les pièces sur mesure" : "off made-to-measure pieces";
      case "products": return fr ? "sur une sélection de pièces" : "off selected pieces";
      case "categories": {
        const names = p.categories.map((c) => FAMILY[c][lang]);
        return names.length ? (fr ? `sur ${list(names, "et")}` : `off ${list(names, "and")}`) : (fr ? "sur une sélection de pièces" : "off selected pieces");
      }
    }
  })();
  const until = p.endsAt ? (fr ? `, jusqu’au ${lastDay(p.endsAt, lang)}` : `, until ${lastDay(p.endsAt, lang)}`) : "";
  return `${amount} ${on}${until}`;
}

/** the badge: the share of the list price taken off, rounded */
export const percentOff = (was: number, now: number) => (was > 0 ? Math.round(((was - now) / was) * 100) : 0);
