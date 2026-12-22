// Favourites and "recently seen", kept on the visitor's phone only, with no account (CON-389).
// What is kept is what shows which piece it is: slug, name, the date, and for "recently seen" the
// photo. Never a price: prices always come from the server's catalogue on the page that shows them.
// Everything read back from storage is checked here, because storage can hold anything.

export type Fav = { slug: string; name: string; at: number };
export type Seen = Fav & { src: string; w: number; h: number };

export const MAX_FAVS = 60;
export const MAX_SEEN = 8;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// a photo from our own files or the product photos' storage; anything else is dropped
const PHOTO = /^(\/[^/]|https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/)/;

const text = (x: unknown) => (typeof x === "string" ? x.slice(0, 120) : null);
const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);

function list(raw: string | null): unknown[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function fav(x: unknown): Fav | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const name = text(o.name);
  if (typeof o.slug !== "string" || !SLUG.test(o.slug) || name === null) return null;
  return { slug: o.slug, name, at: num(o.at) };
}

export function readFavs(raw: string | null): Fav[] {
  return list(raw).map(fav).filter((f): f is Fav => f !== null).slice(0, MAX_FAVS);
}

export function readSeen(raw: string | null): Seen[] {
  return list(raw)
    .map((x) => {
      const f = fav(x);
      const o = x as Record<string, unknown>;
      if (!f || typeof o.src !== "string" || !PHOTO.test(o.src)) return null;
      return { ...f, src: o.src, w: num(o.w) || 4, h: num(o.h) || 5 };
    })
    .filter((s): s is Seen => s !== null)
    .slice(0, MAX_SEEN);
}

/** a tap on the heart: in if it was out (newest first), out if it was in */
export function toggleFav(cur: Fav[], p: { slug: string; name: string }, now: number): Fav[] {
  if (cur.some((f) => f.slug === p.slug)) return cur.filter((f) => f.slug !== p.slug);
  return [{ slug: p.slug, name: p.name, at: now }, ...cur].slice(0, MAX_FAVS);
}

/** a product page opened: to the front, once */
export function pushSeen(cur: Seen[], p: Omit<Seen, "at">, now: number): Seen[] {
  return [{ ...p, at: now }, ...cur.filter((s) => s.slug !== p.slug)].slice(0, MAX_SEEN);
}
