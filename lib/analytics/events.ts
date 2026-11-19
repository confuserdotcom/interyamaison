// What the public site tells PostHog (phase 8b), worked out without a browser so it can be
// tested. No cookie and no stored id: each page load gets a fresh random id kept in memory,
// so a visit is counted, never a person. Addresses lose their query (it can carry a design
// or a private token) except the utm_* tags that name a campaign.

export type Source = "google" | "instagram" | "facebook" | "whatsapp" | "direct" | "other";
export const SOURCES: Source[] = ["google", "instagram", "facebook", "whatsapp", "direct", "other"];

/** where a visit came from: the campaign tag first, then the referring site */
export function sourceOf(referrer: string, utmSource: string | null, ownHost: string): Source | null {
  const tag = (utmSource ?? "").toLowerCase();
  const pick = (s: string): Source | null =>
    /(^|\.)google\./.test(s) || s === "google" ? "google"
    : /instagram|^ig$/.test(s) ? "instagram"
    : /facebook|^fb$|(^|\.)fb\.(com|me)$/.test(s) ? "facebook"
    : /whatsapp|^wa$|(^|\.)wa\.me$/.test(s) ? "whatsapp"
    : null;
  if (tag) return pick(tag) ?? "other";
  let host = "";
  try { host = referrer ? new URL(referrer).hostname.toLowerCase() : ""; } catch { host = ""; }
  if (!host) return "direct";
  if (host === ownHost) return null; // a page after the first: not a new visit
  return pick(host) ?? "other";
}

/** the page as sent: no query but the utm_* tags, no hash */
export function cleanUrl(href: string): { url: string; path: string; utm: Record<string, string> } {
  const u = new URL(href);
  const utm: Record<string, string> = {};
  for (const k of ["utm_source", "utm_medium", "utm_campaign"]) {
    const v = u.searchParams.get(k);
    if (v) utm[k] = v.slice(0, 80);
  }
  const q = new URLSearchParams(utm).toString();
  return { url: `${u.origin}${u.pathname}${q ? `?${q}` : ""}`, path: u.pathname, utm };
}

/** pages that must never be reported: private links, the admin */
export const isPrivatePath = (path: string) => /^\/(admin|suivi|payer|api)(\/|$)/.test(path);

/** the language prefix off, so /fr/configurateur and /en/configurateur count together */
export const pageKey = (path: string) => path.replace(/^\/(fr|en)(?=\/|$)/, "") || "/";

export type Event = { name: string; props: Record<string, string | number | boolean> };

/** a page view, with whether it opens a visit and from where */
export function pageview(href: string, referrer: string): Event | null {
  const u = new URL(href);
  if (isPrivatePath(u.pathname)) return null;
  const { url, path, utm } = cleanUrl(href);
  const source = sourceOf(referrer, utm.utm_source ?? null, u.hostname.toLowerCase());
  return {
    name: "$pageview",
    props: { $current_url: url, $pathname: path, page: pageKey(path), landing: source !== null, ...(source ? { source } : {}), ...utm },
  };
}

type Spec = { shape: string; width: number; height: number; frame: string; glass: string; led: string; thickness?: string; bevel?: boolean; antifog?: boolean };
const FINISH = ["frame", "glass", "led", "thickness"] as const;

/**
 * What changed between two states of the configurator, as events: a new shape, a finish
 * chosen, an option turned on or off. The size is reported apart, once the sliders rest.
 */
export function specEvents(prev: Spec, next: Spec): Event[] {
  const out: Event[] = [];
  if (prev.shape !== next.shape) out.push({ name: "configurator_shape", props: { shape: next.shape } });
  for (const k of FINISH) {
    if (next[k] !== undefined && prev[k] !== next[k]) out.push({ name: "configurator_finish", props: { part: k, value: String(next[k]) } });
  }
  for (const k of ["bevel", "antifog"] as const) {
    if (next[k] !== undefined && prev[k] !== next[k]) out.push({ name: "configurator_option", props: { option: k, on: !!next[k] } });
  }
  return out;
}

/** the size, in the dashboard's bands (largest side) */
export function sizeBand(width: number, height: number): string {
  const m = Math.max(width, height);
  return m < 60 ? "lt60" : m < 90 ? "60-90" : m < 120 ? "90-120" : m < 160 ? "120-160" : "ge160";
}
