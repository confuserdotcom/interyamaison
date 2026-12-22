import { z } from "zod";
import { NO_OPTIONS_OFF, type OptionsOff } from "./options";
import { NO_SLOT, type NextSlot } from "./nextSlot";
import { DEFAULT_RATES, type Rates } from "./pricing";

export const paymentIds = ["cod", "card", "transfer", "cashplus", "wafacash", "paypal", "showroom"] as const;
export type PaymentId = (typeof paymentIds)[number];

export type Zone = { id: string; name: { fr: string; en: string }; price: number; days: [number, number]; hanging: boolean };

/**
 * Everything the owner sets for the shop. Stored as one JSON row
 * (shop_settings) and merged over these defaults, so a missing field never
 * breaks a page. The values here are TEST DATA until the owner fills them.
 */
export type ShopSettings = {
  rates: Rates;
  /** share of a made-to-measure order paid before production (0.3 = 30 %) */
  depositPct: number;
  zones: Zone[];
  /** surcharge for big glass by carrier outside Oujda */
  fragileExtra: number;
  /** large pieces (CON-299): above `over` cm on the longest side delivery adds `pct` of the piece's price, above `overMore` cm `pctMore` */
  large: { over: number; pct: number; overMore: number; pctMore: number };
  payments: Record<PaymentId, boolean>;
  bank: { holder: string; bank: string; rib: string; iban: string; swift: string };
  transfer: { name: string; cin: string; city: string };
  paypal: { link: string; eurRate: number };
  /** what is promised next to every buy button */
  promise: { callbackHours: number; guaranteeYears: number; returnDays: number };
  /** configurator choices switched off (out of stock, can't be made for now) */
  off: OptionsOff;
  /** the next free atelier slot, shown on product pages while it is true (CON-388, lib/shop/nextSlot.ts) */
  slot: NextSlot;
};

export const DEFAULT_SETTINGS: ShopSettings = {
  rates: DEFAULT_RATES,
  depositPct: 0.3,
  zones: [
    { id: "oujda", name: { fr: "Oujda — livré et posé", en: "Oujda — delivered and hung" }, price: 0, days: [0, 2], hanging: true },
    { id: "oriental", name: { fr: "Région de l’Oriental (Berkane, Nador, Saïdia…)", en: "Oriental region (Berkane, Nador, Saïdia…)" }, price: 90, days: [1, 3], hanging: false },
    { id: "maroc", name: { fr: "Reste du Maroc, par transporteur", en: "Rest of Morocco, by carrier" }, price: 150, days: [2, 5], hanging: false },
    { id: "abroad", name: { fr: "Hors du Maroc (sur devis)", en: "Outside Morocco (quoted)" }, price: 0, days: [7, 15], hanging: false },
  ],
  fragileExtra: 120,
  large: { over: 100, pct: 0.05, overMore: 150, pctMore: 0.1 },
  payments: { cod: true, card: true, transfer: true, cashplus: true, wafacash: true, paypal: true, showroom: true },
  bank: { holder: "INTERYA SARL (test)", bank: "Banque (à renseigner)", rib: "000 000 0000000000000000 00", iban: "MA64 0000 0000 0000 0000 0000 000", swift: "XXXXMAMC" },
  transfer: { name: "Nom du gérant (à renseigner)", cin: "", city: "Oujda" },
  paypal: { link: "", eurRate: 10.9 },
  promise: { callbackHours: 2, guaranteeYears: 2, returnDays: 7 },
  off: NO_OPTIONS_OFF,
  slot: NO_SLOT,
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

// The rates as the owner saves them: exactly the keys of DEFAULT_RATES, each a number of 0 or
// more. Built from the defaults, so a rate added there is checked here too. Strict on purpose:
// mergeDeep would swap a misspelled key or a number typed as text for the default TEST price
// and say "Enregistré" (CON-77).
type Shape = z.ZodType;
const schemaOf = (v: unknown): Shape =>
  isObj(v) ? z.strictObject(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, schemaOf(x)]))) : z.number().nonnegative();
const RATES_SCHEMA = schemaOf(DEFAULT_RATES);

/** the rates typed in Réglages boutique, refused whole when one is wrong; `field` names it (null: not JSON) */
export function parseRates(text: string): { ok: true; rates: Rates } | { ok: false; field: string | null } {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, field: null }; }
  const r = RATES_SCHEMA.safeParse(raw);
  if (r.success) return { ok: true, rates: r.data as Rates };
  const issue = r.error.issues[0];
  const path = [...issue.path, ...(issue.code === "unrecognized_keys" ? issue.keys.slice(0, 1) : [])];
  return { ok: false, field: path.join(".") || "" };
}

/** stored values over the defaults, key by key; arrays and wrong types are taken whole or ignored */
export function mergeDeep<T>(base: T, over: unknown): T {
  if (!isObj(base) || !isObj(over)) return (over !== undefined && typeof over === typeof base && Array.isArray(over) === Array.isArray(base) ? over : base) as T;
  const out: Record<string, unknown> = { ...base };
  for (const k of Object.keys(base)) out[k] = mergeDeep((base as Record<string, unknown>)[k], over[k]);
  return out as T;
}
