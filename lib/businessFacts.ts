import "server-only";
import { unstable_cache } from "next/cache";
import { formatPhoneIntl } from "@/lib/admin/phone";
import { describeWeek, openingHours, validWeek } from "@/lib/admin/week";
import { BUSINESS, type Business, mapsPage } from "@/lib/business";
import type { Database } from "@/lib/db/types";
import { supabasePublic } from "@/lib/supabase/public";

export type FactsRow = Database["public"]["Tables"]["business_facts"]["Row"];

/** the database row in the shape the site already uses */
export function rowToBusiness(r: FactsRow): Business {
  const week = validWeek(r.week) ? r.week : null;
  return {
    ...BUSINESS,
    name: r.name,
    email: r.email,
    whatsapp: r.whatsapp,
    phones: r.phones.map(formatPhoneIntl),
    city: r.city,
    street: r.street,
    plusCode: r.plus_code ?? BUSINESS.plusCode,
    geo: r.lat != null && r.lng != null ? { lat: r.lat, lng: r.lng } : BUSINESS.geo,
    hours: week ? { fr: describeWeek(week, "fr"), en: describeWeek(week, "en") } : BUSINESS.hours,
    openingHours: week ? openingHours(week) : BUSINESS.openingHours,
    mapsUrl: mapsPage(r.maps_url),
    facebook: r.facebook ?? BUSINESS.facebook,
    instagram: r.instagram ?? BUSINESS.instagram,
    tiktok: r.tiktok ?? BUSINESS.tiktok,
  };
}

/** a slow database must never hold up a page or a build */
const TIMEOUT_MS = 4000;

/** throws on failure, so a failure is never cached; only good answers are */
const fromDatabase = unstable_cache(
  async (): Promise<Business> => {
    const sb = supabasePublic();
    if (!sb) return BUSINESS;
    const { data, error } = await sb.from("business_facts").select("*").eq("id", 1).abortSignal(AbortSignal.timeout(TIMEOUT_MS)).maybeSingle();
    if (error) throw new Error(`business_facts: ${error.message}`);
    if (!data) throw new Error("business_facts: row 1 missing");
    return rowToBusiness(data);
  },
  ["business-facts"],
  { tags: ["business"], revalidate: 3600 },
);

/** the facts the site shows; never throws, falls back to lib/business.ts */
export async function getBusiness(): Promise<Business> {
  try {
    return await fromDatabase();
  } catch (e) {
    console.warn("[getBusiness] using built-in facts:", e instanceof Error ? e.message : e);
    return BUSINESS;
  }
}
