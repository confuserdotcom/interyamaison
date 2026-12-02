import { drainJobs } from "@/lib/ai/jobs";
import { runNow } from "@/lib/automations/db";
import { authorized } from "@/lib/automations/run";
import { sweepOrphans } from "@/lib/storage/orphans";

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
  return Response.json({ ...report, aiJobs: ai.ran, orphanFiles: files.removed }, { status: report.error ? 500 : 200, headers: { "Cache-Control": "no-store" } });
}
