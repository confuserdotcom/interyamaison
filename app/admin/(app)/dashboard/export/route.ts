import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { csvFile } from "@/lib/dashboard/csv";
import { PARTS, csvParts, isPart } from "@/lib/dashboard/report";
import { load, loadSite } from "../data";

/** the dashboard as CSV for Excel: one part (?part=money) or every part; manager only */
export async function GET(req: Request) {
  await requireCan("reports.read");
  const t = await adminT();
  const u = new URL(req.url).searchParams;
  const part = u.get("part");
  if (part && !isPart(part)) return new Response(t("Partie inconnue."), { status: 404 });
  const { period, data } = await load({ p: u.get("p") ?? undefined, from: u.get("from") ?? undefined, to: u.get("to") ?? undefined });
  if (!data) return new Response(t("Les chiffres n'ont pas pu être lus."), { status: 500 });
  const site = !part || part === "site" ? await loadSite(period.from, period.to) : null;
  const all = csvParts(data, typeof site === "object" ? site : null, t);
  const keys = (part ? [part] : PARTS).filter((k) => k in all);
  if (!keys.length) return new Response(t("Les statistiques du site ne sont pas branchées."), { status: 404 });
  const body = csvFile(keys.map((k) => all[k]));
  const name = `interya-${part ?? "tableau-de-bord"}-${period.from}-${period.to}.csv`;
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
