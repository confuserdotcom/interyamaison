import { type T, frT } from "@/lib/admin/i18n/core";
import type { Database } from "@/lib/db/types";
import { toE164, waDigits } from "./phone";
import { validWeek } from "./week";
import { coordsFromMapsUrl } from "./mapsCoords";

type Facts = Database["public"]["Tables"]["business_facts"];
export type FactsUpdate = Omit<Facts["Update"], "id" | "version" | "updated_at" | "updated_by">;

/** the form's fields, as text, so a refused form can be shown again exactly as typed */
export const FACT_FIELDS = ["name", "email", "whatsapp", "phones", "street", "city", "plus_code", "lat", "lng", "maps_url", "facebook", "instagram", "tiktok", "week"] as const;
export type FactsValues = Record<(typeof FACT_FIELDS)[number], string>;

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const orNull = (s: string) => (s === "" ? null : s);
const MAX = 160;

export function formValues(f: FormData): FactsValues {
  return Object.fromEntries(FACT_FIELDS.map((k) => [k, String(f.get(k) ?? "")])) as FactsValues;
}

export function parseFactsForm(f: FormData, t: T = frT): { ok: true; value: FactsUpdate } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const name = str(f, "name"), city = str(f, "city"), email = str(f, "email").toLowerCase();
  if (!name) errors.name = t("Le nom est obligatoire.");
  if (!city) errors.city = t("La ville est obligatoire.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = t("Adresse e-mail invalide.");
  for (const k of ["name", "city", "street", "plus_code"]) if (str(f, k).length > MAX) errors[k] = t("{max} caractères au plus.", { max: MAX });

  const wa = str(f, "whatsapp");
  const waE164 = wa ? toE164(wa) : null;
  if (wa && !waE164) errors.whatsapp = t("Numéro WhatsApp invalide.");

  const phoneLines = str(f, "phones").split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const phones = phoneLines.map(toE164);
  if (phones.some((p) => !p)) errors.phones = t("Un des numéros est invalide (un numéro par ligne).");
  else if (phones.length > 4) errors.phones = t("Quatre numéros au plus.");

  const urls = ["maps_url", "facebook", "instagram", "tiktok"] as const;
  const urlValues = Object.fromEntries(urls.map((k) => [k, orNull(str(f, k))])) as Record<(typeof urls)[number], string | null>;
  for (const k of urls) {
    const v = urlValues[k];
    if (v && (!/^https:\/\/\S+$/.test(v) || v.length > 500)) errors[k] = t("Le lien doit commencer par https://");
  }

  const num = (k: string) => { const s = str(f, k); if (!s) return null; const n = Number(s.replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
  // the spot comes from the Google Maps link when nobody typed it under "Avancé" (CON-172)
  const fromLink = coordsFromMapsUrl(str(f, "maps_url"));
  const lat = num("lat") ?? fromLink?.lat ?? null, lng = num("lng") ?? fromLink?.lng ?? null;
  if (Number.isNaN(lat) || (lat != null && Math.abs(lat) > 90)) errors.lat = t("Latitude invalide.");
  if (Number.isNaN(lng) || (lng != null && Math.abs(lng) > 180)) errors.lng = t("Longitude invalide.");

  let week: unknown = null;
  try { week = JSON.parse(str(f, "week")); } catch { /* reported below */ }
  if (!validWeek(week)) errors.week = t("Horaires invalides : chaque plage doit fermer après son ouverture, sans chevauchement.");

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name, city, email, street: orNull(str(f, "street")), plus_code: orNull(str(f, "plus_code")),
      whatsapp: waE164 ? waDigits(waE164) : null, phones: phones as string[],
      lat, lng, week: week as Facts["Row"]["week"], ...urlValues,
    },
  };
}
