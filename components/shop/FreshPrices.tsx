"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Reads the page's prices again from the server, on the pages where the client is about to pay:
 * the cart and the checkout (CON-418). Both are prerendered, and Next keeps a visited or prefetched
 * one in the browser for five minutes: a client moving on without reloading read the old price while
 * the order was stored at the new one. So the page asks again when it opens, and when the client
 * comes back to its tab. What they typed and their cart stay as they are.
 */
export function FreshPrices() {
  const router = useRouter();
  useEffect(() => {
    router.refresh();
    const back = () => { if (document.visibilityState === "visible") router.refresh(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [router]);
  return null;
}
