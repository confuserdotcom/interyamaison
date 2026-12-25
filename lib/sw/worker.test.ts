import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { SW_CACHE_PREFIX, SW_CAPS, swKind, workerSource } from "./worker";

const O = "https://interya.ma";
const kind = (path: string, { method = "GET", mode = "cors", rsc = false, range = false } = {}) => swKind(`${O}${path}`, O, method, mode, rsc, range);
const img = (src: string) => `/_next/image?url=${encodeURIComponent(src)}&w=828&q=78`;
const BUCKET = "https://abcd.supabase.co/storage/v1/object/public";

describe("swKind: the worker answers only the allowlist (ADR 0032)", () => {
  it("keeps the build's code, styles and fonts", () => {
    expect(kind("/_next/static/chunks/0a1b2c.js")).toBe("code");
    expect(kind("/_next/static/css/9f8e.css")).toBe("code");
    expect(kind("/_next/static/media/inter-tight-latin.0f1e2d.woff2")).toBe("code");
    expect(kind("/_next/static/chunks/0a1b2c.js?dpl=dpl_abc")).toBe("code");
    expect(kind("/_next/static/chunks/0a1b2c.js?v=2")).toBeNull();
  });

  it("keeps product photos stored under their content hash", () => {
    expect(kind(img(`${BUCKET}/products/miroir-lune/photo-0123456789ab.webp`))).toBe("photo");
    expect(kind(img(`${BUCKET}/products/miroir-lune/room-abcdef012345.jpg`))).toBe("photo");
  });

  it("keeps the photos shipped with the site, refreshed once a day", () => {
    expect(kind(img("/photos/bath-round.webp"))).toBe("shipped");
    expect(kind(img("/catalog/pieces/neon-salam-pink.jpg"))).toBe("shipped");
    expect(kind(img("/brand/atelier.png"))).toBe("shipped");
  });

  it("never touches a page or React's page data, so never a price", () => {
    expect(kind("/fr/produit/miroir-lune", { mode: "navigate" })).toBeNull();
    expect(kind("/fr/catalogue")).toBeNull();
    expect(kind("/fr/catalogue", { rsc: true })).toBeNull();
    expect(kind("/fr/catalogue?_rsc=1x2y3")).toBeNull();
    expect(kind("/_next/static/chunks/a.js?_rsc=1")).toBeNull();
    expect(kind("/_next/static/chunks/a.js", { rsc: true })).toBeNull();
    expect(kind("/fr/panier")).toBeNull();
  });

  it("never touches a non-GET (server actions), a range request, or the private and money paths", () => {
    expect(kind("/_next/static/chunks/a.js", { method: "POST" })).toBeNull();
    expect(kind("/_next/static/media/film.mp4", { range: true })).toBeNull();
    for (const p of ["/api/cron", "/admin", "/admin/_next/static/x.js", "/fr/commande", "/commande", "/payer/abc", "/suivi/abc", "/sw.js", "/admin-sw.js", "/photos/a.webp"]) expect(kind(p)).toBeNull();
  });

  it("never touches another origin, a signed URL, another bucket or an unhashed name", () => {
    expect(swKind(`${BUCKET}/products/x/photo-0123456789ab.webp`, O, "GET", "cors", false, false)).toBeNull();
    expect(swKind(`https://evil.example${img("/photos/a.webp")}`, O, "GET", "no-cors", false, false)).toBeNull();
    expect(kind(img("https://abcd.supabase.co/storage/v1/object/sign/receipts/r.jpg?token=x"))).toBeNull();
    expect(kind(img(`${BUCKET}/products/x/photo-0123456789ab.webp?token=x`))).toBeNull();
    for (const b of ["receipts", "work", "requests", "client-photos", "reviews"]) expect(kind(img(`${BUCKET}/${b}/x/photo-0123456789ab.webp`))).toBeNull();
    // the older names the photo script writes can be overwritten in place: not kept
    expect(kind(img(`${BUCKET}/products/x/photo-brass.webp`))).toBeNull();
    expect(kind(img(`${BUCKET}/products/x/photo.webp`))).toBeNull();
    expect(kind(img(`http://abcd.supabase.co/storage/v1/object/public/products/x/photo-0123456789ab.webp`))).toBeNull();
    expect(kind(img(`https://abcd.supabase.co.evil.example/storage/v1/object/public/products/x/photo-0123456789ab.webp`))).toBeNull();
  });

  it("refuses a shipped path that climbs out of its folder, or that is not a photo", () => {
    expect(kind(img("/photos/../admin/x.png"))).toBeNull();
    expect(kind(img("/hero/a.webp"))).toBeNull();
    expect(kind(img("/photos/a.svg"))).toBeNull();
    expect(kind(img("//evil.example/photos/a.webp"))).toBeNull();
    expect(kind("/_next/image")).toBeNull();
  });
});

// a tiny service-worker world: the script runs as written, with fake caches and fetch
type Entry = { url: string; res: FakeRes };
class FakeRes {
  constructor(public status = 200, public headers = new Map<string, string>(), public type = "basic") {}
  get ok() { return this.status >= 200 && this.status < 300; }
  clone() { return this; }
}
function world(names: string[] = [], answer: () => FakeRes = () => new FakeRes(200, new Map([["date", new Date().toUTCString()]]))) {
  const store = new Map<string, Entry[]>(names.map((n) => [n, [{ url: `${O}/old`, res: new FakeRes() }]]));
  const listeners: Record<string, (e: unknown) => void> = {};
  let unregistered = false;
  const open = async (n: string) => {
    if (!store.has(n)) store.set(n, []);
    const list = store.get(n)!;
    return {
      put: async (req: { url: string }, res: FakeRes) => { list.push({ url: req.url, res }); },
      keys: async () => list.map((e) => ({ url: e.url })),
      delete: async (req: { url: string }) => { const i = list.findIndex((e) => e.url === req.url); if (i >= 0) list.splice(i, 1); return i >= 0; },
    };
  };
  const caches = {
    keys: async () => [...store.keys()],
    delete: async (n: string) => store.delete(n),
    open,
    match: async (req: { url: string }) => { for (const l of store.values()) { const e = l.find((x) => x.url === req.url); if (e) return e.res; } return undefined; },
  };
  let net = 0;
  const self = {
    location: { origin: O },
    addEventListener: (t: string, cb: (e: unknown) => void) => { listeners[t] = cb; },
    skipWaiting: () => {},
    clients: { claim: async () => {} },
    registration: { unregister: async () => { unregistered = true; return true; } },
  };
  const fetch = async () => { net++; return answer(); };
  const run = (src: string) => runInNewContext(src, { self, caches, fetch, URL, Date, Set, Promise });
  const waitUntil = async (fire: (e: { waitUntil: (p: Promise<unknown>) => void }) => void) => {
    const ps: Promise<unknown>[] = [];
    fire({ waitUntil: (p) => ps.push(p) });
    await Promise.all(ps);
  };
  const request = async (path: string, mode = "cors") => {
    let answer: Promise<unknown> | undefined;
    const ps: Promise<unknown>[] = [];
    const headers = { has: () => false };
    listeners.fetch({ request: { url: `${O}${path}`, method: "GET", mode, headers }, respondWith: (p: Promise<unknown>) => { answer = p; }, waitUntil: (p: Promise<unknown>) => ps.push(p) });
    const r = await answer;
    await Promise.all(ps);
    return { answered: !!answer, r };
  };
  return { store, listeners, run, waitUntil, request, net: () => net, unregistered: () => unregistered };
}

describe("workerSource: the script itself", () => {
  it("on: keeps the code of this deploy and the one before, deletes older ones, keeps the photos", async () => {
    const w = world([`${SW_CACHE_PREFIX}code-a`, `${SW_CACHE_PREFIX}code-b`, `${SW_CACHE_PREFIX}photos`, "someone-else"]);
    w.run(workerSource(true, "c"));
    await w.waitUntil((e) => w.listeners.activate(e));
    expect([...w.store.keys()].sort()).toEqual([`${SW_CACHE_PREFIX}code-b`, `${SW_CACHE_PREFIX}photos`, "someone-else"]);
  });

  it("on: a page is never answered, code is answered from the copy on the second ask", async () => {
    const w = world();
    w.run(workerSource(true, "v1"));
    expect((await w.request("/fr/produit/miroir-lune", "navigate")).answered).toBe(false);
    expect((await w.request("/fr/catalogue?_rsc=1")).answered).toBe(false);
    await w.request("/_next/static/chunks/a.js");
    expect(w.net()).toBe(1);
    await w.request("/_next/static/chunks/a.js");
    expect(w.net()).toBe(1);
    expect(w.store.get(`${SW_CACHE_PREFIX}code-v1`)?.map((e) => e.url)).toEqual([`${O}/_next/static/chunks/a.js`]);
  });

  it("on: an optimizer refusal (402) is passed on, never kept", async () => {
    const refused = new FakeRes(402);
    const w = world([], () => refused);
    w.run(workerSource(true, "v1"));
    expect((await w.request(img("/photos/a.webp"))).r).toBe(refused);
    expect(w.store.get(`${SW_CACHE_PREFIX}photos`) ?? []).toEqual([]);
  });

  it("on: the photo cache holds at most its cap, the oldest dropped first", async () => {
    const w = world();
    w.run(workerSource(true, "v1"));
    for (let i = 0; i <= SW_CAPS.photos; i++) await w.request(img(`/photos/p${i}.webp`));
    const kept = w.store.get(`${SW_CACHE_PREFIX}photos`)!;
    expect(kept.length).toBe(SW_CAPS.photos);
    expect(kept[0].url).toContain("p1.webp");
  });

  it("off: deletes every cache it made, leaves the others, and unregisters itself", async () => {
    const w = world([`${SW_CACHE_PREFIX}code-a`, `${SW_CACHE_PREFIX}photos`, "someone-else"]);
    w.run(workerSource(false, "v2"));
    expect(w.listeners.fetch).toBeUndefined();
    await w.waitUntil((e) => w.listeners.activate(e));
    expect([...w.store.keys()]).toEqual(["someone-else"]);
    expect(w.unregistered()).toBe(true);
  });
});
