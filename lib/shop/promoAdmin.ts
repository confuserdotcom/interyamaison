// The promotions admin (CON-80, ADR 0006): pure helpers for the screen in
// app/admin/(app)/boutique/promotions. The form becomes a row here, the list is sorted here, and the
// preview prices every product with priceFor, so the screen shows exactly what the shop will charge.

import { z } from "zod";
import { localToUtc } from "@/lib/admin/time";
import { type CategoryId, type Product, CATEGORIES, categoryIds, minPrice, onQuote } from "./catalog";
import { type Rates, priced, priceFor } from "./pricing";
import { type Promotion, normCode, percentOff } from "./promotions";

/** the preview warns from this share off; only a hint, the owner's cap in the database is the rule */
export const WARN_PERCENT = 30;

export type PromoStatus = "running" | "scheduled" | "ended" | "off";

/** an ended promotion stays ended even when it was also switched off; otherwise off wins over the dates */
export function promoStatus(p: Pick<Promotion, "active" | "startsAt" | "endsAt">, now: Date): PromoStatus {
  const t = now.getTime();
  if (p.endsAt !== null && Date.parse(p.endsAt) <= t) return "ended";
  if (!p.active) return "off";
  return Date.parse(p.startsAt) > t ? "scheduled" : "running";
}

const endMs = (p: Pick<Promotion, "endsAt">) => (p.endsAt === null ? Infinity : Date.parse(p.endsAt));

/** the three tabs: running (ending soonest first), scheduled (starting soonest first), ended or off (latest first) */
export function splitByStatus<P extends Promotion>(list: P[], now: Date) {
  const running: P[] = [];
  const scheduled: P[] = [];
  const ended: P[] = [];
  for (const p of list) {
    const s = promoStatus(p, now);
    (s === "running" ? running : s === "scheduled" ? scheduled : ended).push(p);
  }
  running.sort((a, b) => endMs(a) - endMs(b) || a.id.localeCompare(b.id));
  scheduled.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id));
  ended.sort((a, b) => endMs(b) - endMs(a) || a.id.localeCompare(b.id));
  return { running, scheduled, ended };
}

/** what the form sends: text as typed, times as `datetime-local` values in Oujda */
export type PromoForm = {
  name: string;
  scope: Promotion["scope"];
  categories: string[];
  products: string[];
  kind: Promotion["kind"];
  value: string;
  startsAt: string;
  endsAt: string;
  code: string;
};

/** the columns the admin writes; `active` and `version` are handled by the actions */
export type PromoRow = {
  name: string;
  scope: Promotion["scope"];
  categories: CategoryId[];
  products: string[];
  kind: Promotion["kind"];
  value: number;
  starts_at: string;
  ends_at: string | null;
  code: string | null;
};

export type PromoField = keyof PromoForm;
export type ParseResult = { ok: true; row: PromoRow } | { ok: false; errors: Partial<Record<PromoField, string>> };

const MSG = {
  fr: {
    name: "Donnez un nom (2 à 80 caractères).",
    value: "Un pourcentage de 1 à 90.",
    amount: "Un montant en dirhams, plus grand que 0.",
    startsAt: "Choisissez une date de début.",
    endsAt: "La fin doit venir après le début.",
    code: "De 3 à 20 lettres ou chiffres, sans espace.",
    categories: "Choisissez au moins une famille.",
    products: "Choisissez au moins un produit.",
  },
  en: {
    name: "Give it a name (2 to 80 characters).",
    value: "A percentage from 1 to 90.",
    amount: "An amount in dirhams, above 0.",
    startsAt: "Choose a start date.",
    endsAt: "The end must come after the start.",
    code: "3 to 20 letters or digits, no spaces.",
    categories: "Choose at least one family.",
    products: "Choose at least one product.",
  },
} as const;

/** the form's shape; the promotion commands take it as their input (CON-329) */
export const promoFormShape = z.object({
  name: z.string(),
  scope: z.enum(["all", "categories", "products", "custom"]),
  categories: z.array(z.string()),
  products: z.array(z.string()),
  kind: z.enum(["percent", "amount"]),
  value: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  code: z.string(),
});

/** the form as a row the database accepts, or one message per wrong field */
export function parsePromoForm(input: unknown, lang: "fr" | "en"): ParseResult {
  const m = MSG[lang];
  const s = promoFormShape.safeParse(input);
  if (!s.success) return { ok: false, errors: { name: m.name } };
  const f = s.data;
  const errors: Partial<Record<PromoField, string>> = {};

  const name = f.name.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) errors.name = m.name;

  // a comma is how most people here type a decimal
  const raw = f.value.trim().replace(",", ".");
  const value = /^\d+(\.\d{1,2})?$/.test(raw) ? Number(raw) : NaN;
  if (f.kind === "percent" && !(value >= 1 && value <= 90)) errors.value = m.value;
  if (f.kind === "amount" && !(value > 0 && value < 100_000_000)) errors.value = m.amount;

  const start = localToUtc(f.startsAt);
  if (!start) errors.startsAt = m.startsAt;
  const end = f.endsAt.trim() ? localToUtc(f.endsAt) : null;
  if (f.endsAt.trim() && (!end || (start && end <= start))) errors.endsAt = m.endsAt;

  const code = normCode(f.code);
  if (code !== null && !/^[A-Z0-9]{3,20}$/.test(code)) errors.code = m.code;

  const categories = f.scope === "categories" ? [...new Set(f.categories)] : [];
  if (f.scope === "categories" && (!categories.length || categories.some((c) => !(categoryIds as readonly string[]).includes(c)))) errors.categories = m.categories;
  const products = f.scope === "products" ? [...new Set(f.products.map((x) => x.trim()).filter(Boolean))] : [];
  if (f.scope === "products" && !products.length) errors.products = m.products;

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    row: {
      name, scope: f.scope, categories: categories as CategoryId[], products, kind: f.kind, value,
      starts_at: start!.toISOString(), ends_at: end ? end.toISOString() : null, code,
    },
  };
}

/**
 * The hourly cron (app/api/cron) refreshes the shop when a promotion started or ended since the
 * last run. The window is a little over an hour, so a late run never skips one.
 */
export const TURN_WINDOW_MS = 65 * 60_000;

/** the moments, between `since` (excluded) and `now` (included), that a scheduled start or end passed */
export function turnedSince(rows: { starts_at: string; ends_at: string | null }[], since: Date, now: Date): boolean {
  const a = since.getTime();
  const b = now.getTime();
  const inside = (iso: string | null) => iso !== null && Date.parse(iso) > a && Date.parse(iso) <= b;
  return rows.some((r) => inside(r.starts_at) || inside(r.ends_at));
}

export type PreviewRow ={ slug: string; name: string; before: number; after: number };
export type Preview = {
  /** each covered product at its cheapest size, before and after */
  rows: PreviewRow[];
  /** made-to-measure estimates from the studio are covered too */
  custom: boolean;
  /** the largest share off among the rows (or the percent itself) */
  maxPercent: number;
  warn: boolean;
};

// families the studio can make to measure: a made-to-measure mirror is a mirror (ADR 0006)
const studioFamilies = new Set(CATEGORIES.filter((c) => c.config).map((c) => c.id));

/**
 * What the promotion would do if it ran now, whatever its dates, switch and code say.
 * Prices come from priceFor, the only price function, with this promotion alone.
 */
export function previewPromo(p: Promotion, products: Product[], rates: Rates): Preview {
  // the same promotion, switched on, open to everyone, running from the epoch with no end
  const asRunning: Promotion = { ...p, active: true, code: null, startsAt: new Date(0).toISOString(), endsAt: null };
  const deal = { promotions: [asRunning], now: new Date(1) };
  const rows: PreviewRow[] = [];
  for (const prod of products) {
    if (prod.active === false || onQuote(prod)) continue;
    const cheapest = prod.variants.find((v) => v.price === minPrice(prod)) ?? prod.variants[0];
    const q = priceFor({ from: "product", product: priced(prod), variant: cheapest.id }, rates, deal);
    if (q.promotion) rows.push({ slug: prod.slug, name: prod.name, before: q.was ?? q.unit, after: q.unit });
  }
  const custom = p.scope === "all" || p.scope === "custom" || (p.scope === "categories" && p.categories.some((c) => studioFamilies.has(c)));
  const maxPercent = p.kind === "percent" ? p.value : Math.max(0, ...rows.map((r) => percentOff(r.before, r.after)));
  return { rows, custom, maxPercent, warn: maxPercent >= WARN_PERCENT };
}
