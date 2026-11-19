"use client";

import { track } from "@vercel/analytics";
import { useEffect } from "react";
import { capture } from "@/lib/analytics/send";
import { eventForLink } from "@/lib/track";

/** One listener for the whole page: counts WhatsApp, call, email and configurator clicks. */
export function TrackClicks() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!a) return;
      const ev = eventForLink(a.getAttribute("href")!, location.origin, location.pathname);
      if (!ev) return;
      track(ev.name, ev.props);
      capture(ev);
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);
  return null;
}
