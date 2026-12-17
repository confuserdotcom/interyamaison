import "server-only";
import { waDigits } from "@/lib/admin/phone";
import { utcToLocal } from "@/lib/admin/time";
import type { Business } from "@/lib/business";
import { viewLinks } from "@/lib/server/privileged/workFiles";
import { supabaseServer } from "@/lib/supabase/server";
import { visitMessage, whenText } from "@/lib/visits/messages";
import type { Kind, Measure, VisitStatus } from "@/lib/visits/plan";
import { showroomLine } from "@/lib/visits/send";
import type { Visit } from "./VisitCard";

type Client = { name: string; phone: string | null; lang: string };

/** the visits of a request, or every visit of a client, ready for VisitCard */
export async function loadVisits(by: { request: string } | { client: string }, c: Client, b: Business, names: Map<string, string>, now: Date): Promise<Visit[]> {
  const sb = await supabaseServer();
  const q = sb.from("appointments").select("id, version, kind, status, starts_at, minutes, address, city, staff_id, note, report, measures, appointment_photos(id, path, created_at)");
  const { data } = await ("request" in by ? q.eq("request_id", by.request) : q.eq("client_id", by.client)).order("starts_at", { ascending: false });
  const rows = data ?? [];
  const links = await viewLinks(rows.flatMap((a) => a.appointment_photos.map((p) => p.path)));
  const soon = now.getTime() + 12 * 3_600_000;
  return rows.map((a) => {
    const wa = c.phone && a.status === "planned"
      ? `https://wa.me/${waDigits(c.phone)}?text=${encodeURIComponent(visitMessage({
        lang: c.lang, client: c.name, atelier: b.name, kind: a.kind as Kind, at: a.starts_at,
        address: a.address, showroom: showroomLine(b), phone: b.phones[0] ?? null,
      }).text)}`
      : null;
    const when = whenText(a.starts_at, "fr");
    return {
      id: a.id, version: a.version, kind: a.kind as Kind, status: a.status as VisitStatus,
      local: utcToLocal(a.starts_at), when: when[0].toUpperCase() + when.slice(1), minutes: a.minutes,
      address: a.address, city: a.city, staff_id: a.staff_id, staff: a.staff_id ? names.get(a.staff_id) ?? "Ancien membre" : null,
      note: a.note, report: a.report, measures: (a.measures as Measure[] | null) ?? null,
      photos: [...a.appointment_photos].sort((x, y) => x.created_at.localeCompare(y.created_at)).map((p) => ({ id: p.id, url: links.get(p.path) ?? null })),
      due: new Date(a.starts_at).getTime() <= soon, wa,
    };
  });
}
