"use client";
import { useSyncExternalStore } from "react";
import type { Business } from "@/lib/business";
import { replyLine, replyPromise } from "@/lib/shop/replyPromise";
import type { Locale } from "@/lib/site";

// the minute, as the clock the promise is read from: stable within a minute, ticks once a minute
const subscribe = (tick: () => void) => { const id = setInterval(tick, 60_000); return () => clearInterval(id); };
const minute = () => Math.floor(Date.now() / 60_000);

/**
 * When the atelier will answer a WhatsApp message, from its real hours (CON-390). The page is cached,
 * so the line is worked out in the browser from its clock; on the server it is an empty line of the
 * same height, so nothing moves when it fills in.
 */
export function ReplyPromise({ hours, lang }: { hours: Business["openingHours"]; lang: Locale }) {
  const now = useSyncExternalStore(subscribe, minute, () => null);
  const p = now === null ? null : replyPromise(hours, new Date(now * 60_000));
  return (
    <p id="buy-reply" className="buy-note buy-reply" data-reply={p?.kind}>
      {p ? replyLine(p, lang) : ""}
    </p>
  );
}
