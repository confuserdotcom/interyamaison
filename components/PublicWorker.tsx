"use client";
import { useEffect } from "react";
import { SW_CACHE_PREFIX } from "@/lib/sw/worker";

// set in Vercel and redeployed to switch the worker on; any other value switches it off (ADR 0032, CON-381)
const ON = process.env.NEXT_PUBLIC_SW_ENABLED === "1" && process.env.NODE_ENV === "production";

/** the public worker's registration (scope "/", /sw.js), never the admin's alerts worker (admin-sw.js) */
const isPublic = (r: ServiceWorkerRegistration) => {
  const url = (r.active ?? r.waiting ?? r.installing)?.scriptURL;
  return !!url && new URL(url).pathname === "/sw.js";
};

/** switched off: unregister the worker and delete every cache it made, so a phone is clean after one visit */
async function forget() {
  for (const r of await navigator.serviceWorker.getRegistrations()) if (isPublic(r)) await r.unregister();
  if ("caches" in window) for (const k of await caches.keys()) if (k.startsWith(SW_CACHE_PREFIX)) await caches.delete(k);
}

/**
 * Registers the public service worker once the page has loaded, so it never competes with the
 * first photo. Only in the public layout: the admin never registers it.
 */
export function PublicWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (!ON) { forget().catch(() => {}); return; }
    const go = () => { navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {}); };
    if (document.readyState === "complete") { go(); return; }
    window.addEventListener("load", go, { once: true });
    return () => window.removeEventListener("load", go);
  }, []);
  return null;
}
