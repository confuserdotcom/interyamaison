import { drainJobs } from "@/lib/ai/jobs";
import { runNow } from "@/lib/automations/db";
import { authorized } from "@/lib/automations/run";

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
  return Response.json({ ...report, aiJobs: ai.ran }, { status: report.error ? 500 : 200, headers: { "Cache-Control": "no-store" } });
}
