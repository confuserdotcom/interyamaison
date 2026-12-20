"use client";
import { useSyncExternalStore } from "react";
import type { CartLine } from "@/lib/shop/order";
import { sameChoices } from "@/lib/shop/choices";
import { MAX_QTY } from "@/lib/shop/qty";

/**
 * The order being built, kept in this browser only (no account). Every page
 * that shows it subscribes here; the server re-prices it on checkout.
 */
const KEY = "interya-cart-v1";
const EMPTY: CartLine[] = [];
let lines: CartLine[] | null = null;
const listeners = new Set<() => void>();

function read(): CartLine[] {
  if (lines) return lines;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    lines = Array.isArray(parsed) ? parsed : [];
  } catch {
    lines = [];
  }
  return lines!;
}

function write(next: CartLine[]) {
  lines = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private window: the order lives until the tab closes */ }
  listeners.forEach((l) => l());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { lines = null; fn(); } };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(fn); window.removeEventListener("storage", onStorage); };
}

export const useCart = () => useSyncExternalStore(subscribe, read, () => EMPTY);

const same = (a: CartLine, b: CartLine) =>
  a.kind === b.kind && a.slug === b.slug && a.variant === b.variant && a.finish === b.finish && sameChoices(a.choices, b.choices) && a.config?.query === b.config?.query && a.upload === b.upload;

export const cart = {
  add(line: Omit<CartLine, "id">) {
    const cur = read();
    const hit = cur.find((l) => same(l, line as CartLine));
    // the same piece again: one line, with the wall it was last seen on
    if (hit) write(cur.map((l) => (l === hit ? { ...l, ...(line.design && { design: line.design }), qty: Math.min(MAX_QTY, l.qty + line.qty) } : l)));
    else write([...cur, { ...line, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` }]);
  },
  setQty(id: string, qty: number) {
    write(read().map((l) => (l.id === id ? { ...l, qty: Math.max(1, Math.min(MAX_QTY, qty)) } : l)));
  },
  remove(id: string) {
    write(read().filter((l) => l.id !== id));
  },
  /** puts a line taken out back where it was */
  restore(line: CartLine, at: number) {
    const cur = read();
    if (!cur.some((l) => l.id === line.id)) write([...cur.slice(0, at), line, ...cur.slice(at)]);
  },
  clear() {
    write([]);
  },
};

export const cartCount = (ls: CartLine[]) => ls.reduce((n, l) => n + l.qty, 0);
