"use client";
import { useSyncExternalStore } from "react";
import { type Fav, type Seen, pushSeen, readFavs, readSeen, toggleFav } from "@/lib/shop/favourites";

// Favourites and "recently seen" in this browser only (CON-389), like the cart (./cart.ts): every
// component that shows them subscribes here. What is read back is checked in lib/shop/favourites.ts.
// A private window, a full or a missing storage: the lists live until the tab closes.

function store<T>(key: string, parse: (raw: string | null) => T[]) {
  const EMPTY: T[] = [];
  let cache: T[] | null = null;
  const listeners = new Set<() => void>();
  const read = (): T[] => {
    if (cache) return cache;
    try { cache = parse(window.localStorage.getItem(key)); } catch { cache = []; }
    return cache;
  };
  const write = (next: T[]) => {
    cache = next;
    try { window.localStorage.setItem(key, JSON.stringify(next)); } catch { /* kept for this tab only */ }
    listeners.forEach((l) => l());
  };
  const subscribe = (fn: () => void) => {
    listeners.add(fn);
    const onStorage = (e: StorageEvent) => { if (e.key === key) { cache = null; fn(); } };
    window.addEventListener("storage", onStorage);
    return () => { listeners.delete(fn); window.removeEventListener("storage", onStorage); };
  };
  const use = () => useSyncExternalStore(subscribe, read, () => EMPTY);
  return { read, write, use };
}

const favs = store<Fav>("interya-favs-v1", readFavs);
const seen = store<Seen>("interya-seen-v1", readSeen);

export const useFavs = favs.use;
export const useSeen = seen.use;

/** in or out; says which, for the screen reader's message and the analytics */
export function toggle(p: { slug: string; name: string }): boolean {
  const next = toggleFav(favs.read(), p, Date.now());
  favs.write(next);
  return next.some((f) => f.slug === p.slug);
}

export const isFav = (slug: string) => favs.read().some((f) => f.slug === slug);

export const dropFav = (slug: string) => favs.write(favs.read().filter((f) => f.slug !== slug));

export const markSeen = (p: Omit<Seen, "at">) => seen.write(pushSeen(seen.read(), p, Date.now()));
