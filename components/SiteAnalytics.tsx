"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { pageview } from "@/lib/analytics/events";
import { capture } from "@/lib/analytics/send";

/** one page view per page, for the dashboard's visits and sources (PostHog, no cookie) */
export function SiteAnalytics() {
  const path = usePathname();
  const last = useRef<string | null>(null);
  useEffect(() => {
    // the first page keeps the referring site; later ones came from our own previous page
    capture(pageview(location.href, last.current ?? document.referrer));
    last.current = location.href;
  }, [path]);
  return null;
}
