import "server-only";
import { todayLocal } from "@/lib/admin/time";
import { getBusiness } from "@/lib/businessFacts";
import { quotePdfName } from "@/lib/pdf/names";
import { type QuotePdfData, quotePdf } from "@/lib/pdf/quote";
import type { Line } from "@/lib/quotes/lines";
import { supabaseServer } from "@/lib/supabase/server";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

/** the quote as its PDF, read with the caller's rights; null when it can't be seen */
export async function quoteFile(sb: Sb, by: { id: string } | { number: string }): Promise<{ name: string; data: Buffer; number: string } | null> {
  const { data: q } = await sb.from("quotes")
    .select("id, number, lang, sent_at, valid_until, lead_time, note, deposit_pct, clients(name, phone, email, city)")
    .eq("id" in by ? "id" : "number", "id" in by ? by.id : by.number).maybeSingle();
  if (!q?.clients) return null;
  const [{ data: rows }, b] = await Promise.all([
    sb.from("quote_lines").select("id, kind, label, detail, qty, unit_c, discount_c").eq("quote_id", q.id).order("position"),
    getBusiness(),
  ]);
  const d: QuotePdfData = {
    number: q.number, lang: q.lang,
    // a sent quote carries the day it went out; a draft shows today, as a preview
    issuedOn: q.sent_at ? todayLocal(new Date(q.sent_at)) : todayLocal(),
    validUntil: q.valid_until, leadTime: q.lead_time, note: q.note, depositPct: q.deposit_pct,
    lines: (rows ?? []) as Line[],
    client: q.clients,
    atelier: { name: b.name, street: b.street, city: b.city, phones: b.phones, email: b.email },
  };
  return { name: quotePdfName(q.number, q.lang), data: await quotePdf(d), number: q.number };
}
