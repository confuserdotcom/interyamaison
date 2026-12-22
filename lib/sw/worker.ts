/**
 * The public site's service worker (ADR 0032, CON-381): it keeps code and photos on the phone,
 * never a page or a price. `app/sw.js/route.ts` serves the script these functions write.
 *
 * An allowlist: `swKind` names the only requests the worker answers. Anything it returns null
 * for (a page, React's page data, a POST, /api, /admin, /commande, /payer, /suivi, another
 * origin, a signed URL, another bucket) is never touched and goes to the network as without a worker.
 * A new kind of file is added here on purpose, with its reason and a test; a wide rule is not allowed.
 */

/** the prefix of every cache the worker makes, so switching it off deletes exactly those */
export const SW_CACHE_PREFIX = "interya-sw-";

export type SwKind = "code" | "photo" | "shipped" | null;

/**
 * What the worker does with one request:
 * - "code": `/_next/static/*` (scripts, styles, next/font files). The name carries the build's
 *   hash, so the bytes never change: cache first.
 * - "photo": `/_next/image` of a product photo in the public `products` bucket stored under its
 *   content hash (`<shot>-<12 hex>.<ext>`, `hashedName`). A new photo is a new name: cache first.
 * - "shipped": `/_next/image` of a photo shipped in `public/` (photos, catalog, brand). It only
 *   changes with a deploy: the copy at once, fetched again in the background once it is a day old.
 * - null: not the worker's business.
 *
 * Self-contained on purpose: the worker script embeds it with `toString()` (as `PIC_FALLBACK`
 * does), so it may not use anything outside its own body.
 */
export function swKind(href: string, origin: string, method: string, mode: string, rsc: boolean, range: boolean): SwKind {
  if (method !== "GET" || mode === "navigate" || rsc || range) return null;
  let u: URL;
  try { u = new URL(href); } catch { return null; }
  if (u.origin !== origin || u.searchParams.has("_rsc")) return null;
  // Vercel's skew protection may add ?dpl=<deployment>; that names a deploy, so it is still immutable
  if (u.pathname.startsWith("/_next/static/")) return [...u.searchParams.keys()].every((k) => k === "dpl") ? "code" : null;
  if (u.pathname !== "/_next/image") return null;
  const src = u.searchParams.get("url") ?? "";
  if (src.startsWith("/")) {
    // the site's own files: only the shipped photo folders, never a path that climbs out of them
    return /^\/(photos|catalog|brand)\/[\w./-]+\.(webp|avif|jpe?g|png)$/i.test(src) && !src.includes("..") ? "shipped" : null;
  }
  let p: URL;
  try { p = new URL(src); } catch { return null; }
  // a signed URL (/object/sign/…), a query string, or any other bucket is refused
  if (p.protocol !== "https:" || !/^[a-z0-9-]+\.supabase\.co$/i.test(p.hostname) || p.search || p.hash) return null;
  return /^\/storage\/v1\/object\/public\/products\/[a-z0-9-]+\/[a-z]+-[0-9a-f]{12}\.(jpg|png|webp)$/.test(p.pathname) ? "photo" : null;
}

/** how many files each cache keeps; the oldest go first */
export const SW_CAPS = { code: 400, photos: 150 } as const;

/**
 * The worker script. `on` false writes the off switch instead: a worker that deletes every
 * cache it made and unregisters itself, so a visitor who has the worker is clean after one visit.
 * `version` changes with every deploy, so every deploy is a new worker.
 */
export function workerSource(on: boolean, version: string): string {
  const v = JSON.stringify(version);
  const prefix = JSON.stringify(SW_CACHE_PREFIX);
  if (!on) {
    return `// Interya public site: the service worker is switched off (NEXT_PUBLIC_SW_ENABLED is not 1, ADR 0032).
// It deletes what an earlier version kept and unregisters itself. Pages and prices were never kept.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(${prefix})) await caches.delete(k);
  await self.registration.unregister();
})()));
`;
  }
  return `// Interya public site (ADR 0032): keeps code and photos on the phone, never a page or a price. Version ${version}.
const PREFIX = ${prefix};
const CODE = PREFIX + "code-" + ${v};
const PHOTOS = PREFIX + "photos";
const CAPS = { [CODE]: ${SW_CAPS.code}, [PHOTOS]: ${SW_CAPS.photos} };
const DAY = 86400000;
const kind = ${swKind.toString()};

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  // keep this deploy's code and the one before it (a tab opened before the deploy may still ask for an
  // old chunk); the photos are shared across deploys. Caches list in the order they were made.
  const ours = (await caches.keys()).filter((k) => k.startsWith(PREFIX));
  const older = ours.filter((k) => k.startsWith(PREFIX + "code-") && k !== CODE);
  const keep = new Set([CODE, PHOTOS, ...older.slice(-1)]);
  await Promise.all(ours.filter((k) => !keep.has(k)).map((k) => caches.delete(k)));
  await self.clients.claim();
})()));

// only a whole, plain answer from this site is kept: never an error, a 402 from the optimizer or a no-store answer
const keepable = (res) => res.ok && res.status === 200 && res.type === "basic" && !/no-store/i.test(res.headers.get("Cache-Control") || "");

async function put(name, req, res) {
  const c = await caches.open(name);
  await c.put(req, res);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - CAPS[name]; i++) await c.delete(keys[i]);
}

async function fromNetwork(req, name) {
  const res = await fetch(req);
  if (keepable(res)) await put(name, req, res.clone());
  return res;
}

self.addEventListener("fetch", (e) => {
  const r = e.request;
  const k = kind(r.url, self.location.origin, r.method, r.mode, r.headers.has("RSC") || r.headers.has("Next-Router-State-Tree"), r.headers.has("Range"));
  if (!k) return; // the network, untouched
  const name = k === "code" ? CODE : PHOTOS;
  e.respondWith((async () => {
    const hit = await caches.match(r);
    if (!hit) return fromNetwork(r, name);
    // a shipped photo only changes with a deploy: a day-old copy is fetched again for next time
    if (k === "shipped" && !(Date.now() - Date.parse(hit.headers.get("Date") || "") < DAY)) e.waitUntil(fromNetwork(r, name).catch(() => {}));
    return hit;
  })());
});
`;
}
