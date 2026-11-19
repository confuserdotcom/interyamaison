import { requireManager } from "@/lib/auth/session";
import { csvFile } from "@/lib/dashboard/csv";
import { PARTS, csvParts, isPart } from "@/lib/dashboard/report";
import { load } from "../data";

/** the dashboard as CSV for Excel: one part (?part=money) or every part; manager only */
export async function GET(req: Request) {
  await requireManager();
  const u = new URL(req.url).searchParams;
  const part = u.get("part");
  if (part && !isPart(part)) return new Response("Partie inconnue.", { status: 404 });
  const { period, data } = await load({ p: u.get("p") ?? undefined, from: u.get("from") ?? undefined, to: u.get("to") ?? undefined });
  if (!data) return new Response("Les chiffres n'ont pas pu être lus.", { status: 500 });
  const all = csvParts(data);
  const body = csvFile((part ? [part] : PARTS).map((k) => all[k as keyof typeof all]));
  const name = `interya-${part ?? "tableau-de-bord"}-${period.from}-${period.to}.csv`;
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
