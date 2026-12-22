"use client";
import { useSyncExternalStore } from "react";
import { type Period, replyAt, replyLine } from "@/lib/shop/replyPromise";
import type { Locale } from "@/lib/site";

// a new minute: the line can change at the midday break, at closing, at midnight
const everyMinute = (fire: () => void) => { const id = setInterval(fire, 60_000); return () => clearInterval(id); };
const minuteNow = () => Math.floor(Date.now() / 60_000);

/**
 * The WhatsApp reply promise next to « Commander » (CON-390): within the promised hours inside the
 * atelier's hours, else when it is back. The product page is cached, so the line depends on the time
 * only in the browser: the server draws nothing, and a stale page never shows a wrong promise.
 */
export function ReplyPromise({ hours, callbackHours, lang }: { hours: Period[]; callbackHours: number; lang: Locale }) {
  const minute = useSyncExternalStore(everyMinute, minuteNow, () => null);
  if (minute === null) return null;
  const r = replyAt(new Date(minute * 60_000), hours);
  return <p className="buy-note reply-promise" data-reply={r.open ? "open" : "closed"}>{replyLine(r, callbackHours, lang)}</p>;
}
