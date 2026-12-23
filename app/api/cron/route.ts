import { drainJobs } from "@/lib/ai/jobs";
import { runNow } from "@/lib/automations/db";
import { watchCost } from "@/lib/assistant/watch";
import { notifyNow } from "@/lib/push/server";
import { assistantCostNow } from "@/lib/server/privileged/assistantCost";
import { claimAutomation, finishAutomation } from "@/lib/server/privileged/automations";
import { endExpiredDemo } from "@/lib/server/privileged/demo";
import { authorized } from "@/lib/automations/run";
import { revalidateTag } from "next/cache";
import { TURN_WINDOW_MS, turnedSince } from "@/lib/shop/promoAdmin";
import { shopCardShort } from "@/lib/server/privileged/cardPayments";
import { sweepOrphans } from "@/lib/server/privileged/orphans";
import { promotionDatesBetween } from "@/lib/server/privileged/promotions";

/**
 * A promotion planned in advance (CON-80, ADR 0006): the shop caches the public promotions, so a
 * start or an end that passed since the last run refreshes the shop cache. `expire: 0` makes the
 * next visitor get fresh prices, never the cached ones from before the sale started.
 */
async function refreshShopIfPromotionsTurned(): Promise<boolean> {
  const now = new Date();
  const since = new Date(now.getTime() - TURN_WINDOW_MS);
  if (!turnedSince(await promotionDatesBetween(since, now), since, now)) return false;
  revalidateTag("shop", { expire: 0 });
  return true;
}

/**
 * Web orders showing less paid than CMI took for them (CON-192, ADR 0018). It should never find
 * one; if it does, Sentry gets the refs so the manager fixes `paid` before the client calls.
 * Cheap (one grouped query), so it runs every hour rather than once a day.
 */
async function shopCardShortfalls(): Promise<number> {
  const rows = await shopCardShort();
  if (rows.length) console.error("[cron] web orders paid by card but not shown as paid:", rows.map((r) => `${r.ref} paid_c=${r.paid_c} card_c=${r.card_c}`).join(", "));
  return rows.length;
}

export const dynamic = "force-dynamic";
/** room for the AI photo sweep after the automations */
export const maxDuration = 300;

/** the hourly call (GitHub Actions; Vercel's daily cron as backup): sends what is due, once */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "off" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!authorized(req.headers.get("authorization"), secret)) return Response.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const report = await runNow();
  // studio photos left behind (server stopped mid-way): finished here, never more than a few a run
  const ai = await drainJobs(4, 200_000).catch(() => ({ ran: 0 }));
  // uploads nothing points to, a day after they arrived (a lost connection, a closed tab)
  const files = await sweepOrphans().catch((e: unknown) => ({ removed: 0, error: String(e) }));
  if (files.error) console.error("[cron] orphan files:", files.error);
  const promotions = await refreshShopIfPromotionsTurned().catch((e: unknown) => {
    console.error("[cron] promotions:", e instanceof Error ? e.message : e);
    return false;
  });
  // a practice demo whose end has passed goes, with its photos (CON-310 step 5)
  const demoEnded = await endExpiredDemo().catch((e: unknown) => {
    console.error("[cron] demo end:", e instanceof Error ? e.message : e);
    return -1;
  });
  const cardShort = await shopCardShortfalls().catch((e: unknown) => {
    console.error("[cron] card check:", e instanceof Error ? e.message : e);
    return -1;
  });
  // what the admin assistant costs: the owner hears of a problem once (CON-341)
  const assistantCost = await watchCost(new Date(), { read: assistantCostNow, claim: claimAutomation, done: finishAutomation, notify: notifyNow }).catch((e: unknown) => {
    console.error("[cron] assistant cost:", e instanceof Error ? e.message : e);
    return null;
  });
  return Response.json({ ...report, aiJobs: ai.ran, orphanFiles: files.removed, shopRefreshed: promotions, cardShort, demoEnded, assistantCost }, { status: report.error ? 500 : 200, headers: { "Cache-Control": "no-store" } });
}
