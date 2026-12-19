/**
 * The last design made in the studio, kept in this browser (CON-125): a visitor who leaves the
 * studio to look at the shop, or closes the tab, finds their piece again when they come back to
 * the studio from the menu. Kept in localStorage as the studio's own address (the link is the
 * design: lib/design/document.ts), with when it was made, for 30 days.
 *
 * It is used only when the studio opens with nothing in its address. A link that names a design
 * (a product's "Voir en 3D", a shared link, a room page) always wins, so nothing here can open a
 * design the visitor did not ask for.
 */
export const LAST_KEY = "interya.design.last";
const MAX_AGE_MS = 30 * 86_400_000;
const MAX_LEN = 6000;

/** an address with no design in it: empty, or only tracking (utm_*, gclid, fbclid) */
export function bareAddress(search: string): boolean {
  return [...new URLSearchParams(search).keys()].every((k) => /^utm_|^(gclid|fbclid|msclkid)$/.test(k));
}

/** the address to keep, as stored */
export const keep = (address: string, now: number): string => JSON.stringify({ q: address.replace(/^\?/, ""), at: now });

/** the address kept, if it is one, recent, and not empty; null otherwise */
export function readKept(raw: string | null, now: number): string | null {
  if (!raw) return null;
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return null; }
  const o = v as { q?: unknown; at?: unknown } | null;
  if (!o || typeof o.q !== "string" || typeof o.at !== "number") return null;
  if (!o.q || o.q.length > MAX_LEN || bareAddress(o.q)) return null;
  if (o.at > now + 60_000 || now - o.at > MAX_AGE_MS) return null;
  return o.q;
}
