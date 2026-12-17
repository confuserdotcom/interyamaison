import { redirect } from "next/navigation";
import { translator } from "@/lib/admin/i18n";
import { adminLang, adminT } from "@/lib/admin/lang-server";
import { readAll } from "@/lib/admin/paging/readAll";
import { todayLocal } from "@/lib/admin/time";
import { countTabs, savedTabs } from "@/lib/admin/views/tabs";
import { parseView } from "@/lib/admin/views/query";
import { requireCan } from "@/lib/auth/session";
import { QUOTE_STATES, type QuoteRow, groupQuotes, legacyQuotesQuery, quoteTotals, quotesView, selectQuotes, toQuoteItem } from "@/lib/quotes/view";
import { waited } from "@/lib/requests/labels";
import { supabaseServer } from "@/lib/supabase/server";
import { TableKeys } from "../TableKeys";
import { QuotesView } from "./QuotesView";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Devis") };
}

const COLS = "id, number, status, total_c, valid_until, sent_at, created_at, client_id, client_name, client_phone, client_email" as const;

/**
 * Every quote as one view (CON-174, ADR 0007): filters, search, sort and the grouping live in the
 * address, so a link opens the same list. Read whole and filtered in memory (`lib/quotes/view.ts`),
 * so each section's total covers all its quotes.
 */
export default async function Quotes({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  await requireCan("sales.read");
  const sp = await searchParams;
  // links from before the views (`?tab=`, `?page=`) still open the same list
  const legacy = legacyQuotesQuery(sp);
  if (legacy !== null) redirect(`/admin/quotes${legacy ? `?${legacy}` : ""}`);

  const params = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]])));
  const query = parseView(quotesView, params);
  const lang = await adminLang(params.get("lang"));
  const t = translator(lang);

  const sb = await supabaseServer();
  // this page's saved views, as tabs; RLS leaves out what this person may not see (CON-90)
  const views = await sb.from("admin_views").select("id, name, query").eq("page", "quotes").order("position").order("created_at").limit(50);
  const all = await readAll(async (from, to) => {
    const { data, error } = await sb.from("quote_list").select(COLS).order("created_at", { ascending: false }).order("id").range(from, to);
    // a view's columns are typed as nullable; a quote always has its number, status, total and client
    return { data: data as QuoteRow[] | null, error };
  }, (r) => r.id);

  const today = todayLocal();
  const every = all.rows.map((r) => toQuoteItem(r, today));
  const items = selectQuotes(every, query);
  const now = new Date();

  return (
    <>
      <TableKeys />
      <QuotesView
        query={query}
        counts={countTabs(query, "state", QUOTE_STATES, (q) => selectQuotes(every, q).length)}
        saved={savedTabs(views.data ?? [], quotesView, "/admin/quotes", params, (q) => selectQuotes(every, q).length)}
        items={items}
        sections={groupQuotes(items, query.group)}
        totals={quoteTotals(items)}
        // worked out here: the browser's clock would draw another age than the server did
        ages={Object.fromEntries(items.map((i) => [i.id, waited(i.since, now, t)]))}
        clients={[...new Map(every.map((i) => [i.clientId, i.client]))].map(([value, label]) => ({ value, label }))}
        any={every.length > 0}
        capped={all.capped ? all.rows.length : 0}
        failed={all.failed}
        lang={lang}
      />
    </>
  );
}
