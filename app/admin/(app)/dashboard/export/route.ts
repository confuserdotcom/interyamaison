import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { csvFile } from "@/lib/dashboard/csv";
import { csvParts } from "@/lib/dashboard/report";
import { TAB_FILE, TAB_PARTS, isTab } from "@/lib/dashboard/tabs";
import { load, loadSite } from "../data";

/** one tab of the dashboard as CSV for Excel (?tab=sales), for the same period as the page; manager only */
export async function GET(req: Request) {
  await requireCan("reports.read");
  const t = await adminT();
  const u = new URL(req.url).searchParams;
  const tab = u.get("tab");
  if (!isTab(tab)) return new Response(t("Partie inconnue."), { status: 404 });
  const { period, data } = await load({ p: u.get("p") ?? undefined, from: u.get("from") ?? undefined, to: u.get("to") ?? undefined });
  if (!data) return new Response(t("Les chiffres n'ont pas pu être lus."), { status: 500 });
  const site = tab === "sales" ? await loadSite(period.from, period.to) : null;
  const all = csvParts(data, typeof site === "object" ? site : null, t);
  // the site's own figures are missing while PostHog is off
  const body = csvFile(TAB_PARTS[tab].filter((k) => k in all).map((k) => all[k]));
  const name = `interya-${TAB_FILE[tab]}-${period.from}-${period.to}.csv`;
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
