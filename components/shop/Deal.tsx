"use client";

import Link from "@/components/site/Link";
import { type ReactNode, createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import type { Locale } from "@/lib/site";
import { type Deal, type Promotion, bannerPromotion, changeTimes, phaseAt, phaseMoment, promoHeadline } from "@/lib/shop/promotions";

// Promotions on the public site (CON-81, ADR 0006). The shop frame hands the public promotions to
// this provider, with the moment the page was built. Pages are cached, so the browser works out which
// promotions run now and flips prices and the banner by itself when one starts or ends.

const Ctx = createContext<{ promotions: Promotion[]; at: number }>({ promotions: [], at: 0 });

export function DealProvider({ promotions, at, children }: { promotions: Promotion[]; at: number; children: ReactNode }) {
  const value = useMemo(() => ({ promotions, at }), [promotions, at]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// setTimeout overflows past about 24.8 days: wait a day at most, then look again
const DAY = 86_400_000;

/**
 * The promotion phase the visitor is in (see phaseAt): how many starts and ends have passed. The
 * server renders the phase of the moment the page was built; the browser moves to today's phase
 * right after hydration, and again at each start or end it lives through.
 */
function usePhaseOf(promotions: Promotion[], at: number): { times: number[]; phase: number } {
  const times = useMemo(() => changeTimes(promotions), [promotions]);
  const subscribe = useCallback((changed: () => void) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(timer);
      const next = times.find((x) => x > Date.now());
      if (next === undefined) return;
      timer = setTimeout(() => { changed(); arm(); }, Math.min(DAY, next - Date.now() + 50));
    };
    // a laptop that slept past a change: timers wake late, the tab coming back says so at once
    const back = () => { if (document.visibilityState === "visible") { changed(); arm(); } };
    arm();
    document.addEventListener("visibilitychange", back);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", back); };
  }, [times]);
  const phase = useSyncExternalStore(subscribe, () => phaseAt(times, Date.now()), () => phaseAt(times, at));
  return { times, phase };
}

/** the phase alone, for a price the server already worked out per phase (PhasedPrice, CON-352) */
export function usePhase(): number {
  const { promotions, at } = useContext(Ctx);
  return usePhaseOf(promotions, at).phase;
}

/**
 * The deal to hand to priceFor: the public promotions and a moment inside the current phase
 * (see phaseMoment). Undefined when no promotion exists, so priceFor gives list prices.
 */
export function useDeal(): Deal | undefined {
  const { promotions, at } = useContext(Ctx);
  const { times, phase } = usePhaseOf(promotions, at);
  return useMemo(() => (promotions.length ? { promotions, now: phaseMoment(times, phase) } : undefined), [promotions, times, phase]);
}

/** the strip above the header while a public promotion runs; gone the moment it ends */
export function PromoBanner({ lang }: { lang: Locale }) {
  const deal = useDeal();
  const p = deal && bannerPromotion(deal.promotions, deal.now);
  if (!p) return null;
  return (
    <aside className="promo-banner" aria-label={lang === "fr" ? "Promotion en cours" : "Promotion on now"} data-promo={p.id}>
      <p>
        <span>{promoHeadline(p, lang)}</span>
        {/* an in-site link: a plain <a> reloaded the whole site, with no page fade (CON-400) */}
        <Link className="promo-banner-link" href={`/${lang}/catalogue`}>{lang === "fr" ? "Voir la boutique" : "Shop now"}</Link>
      </p>
    </aside>
  );
}
