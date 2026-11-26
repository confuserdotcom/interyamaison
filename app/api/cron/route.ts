import { runNow } from "@/lib/automations/db";
import { authorized } from "@/lib/automations/run";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** the hourly call (GitHub Actions; Vercel's daily cron as backup): sends what is due, once */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "off" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!authorized(req.headers.get("authorization"), secret)) return Response.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const report = await runNow();
  return Response.json(report, { status: report.error ? 500 : 200, headers: { "Cache-Control": "no-store" } });
}
