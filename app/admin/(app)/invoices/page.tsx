import { redirect } from "next/navigation";
import { translator } from "@/lib/admin/i18n";
import { adminLang, adminT } from "@/lib/admin/lang-server";
import { readAll } from "@/lib/admin/paging/readAll";
import { can } from "@/lib/admin/permissions/matrix";
import { todayLocal } from "@/lib/admin/time";
import { countTabs, savedTabs } from "@/lib/admin/views/tabs";
import { parseView } from "@/lib/admin/views/query";
import { requireCan } from "@/lib/auth/session";
import { monthRange } from "@/lib/invoices/csv";
import { INVOICE_COLS, toInvoiceRow } from "@/lib/invoices/read";
import { INVOICE_STATES,
  groupInvoices, invoiceTotals, invoicesView, legacyInvoicesQuery, selectInvoices, shownMonth, toInvoiceItems,
} from "@/lib/invoices/view";
import { supabaseServer } from "@/lib/supabase/server";
import { TableKeys } from "../TableKeys";
import { InvoicesView } from "./InvoicesView";
import { MonthCard, monthLabel } from "./MonthCard";
import { monthInvoices } from "./rows";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Factures") };
}

/**
 * Every invoice and credit note as one view (CON-174, ADR 0007): filters, search, sort and the
 * grouping live in the address, so a link opens the same list. Read whole and filtered in memory
 * (`lib/invoices/view.ts`), because whether an invoice is paid comes from the payments ledger.
 * Above it, the accountant's month with its exports (CON-73).
 */
export default async function Invoices({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const me = await requireCan("invoices.read");
  const sp = await searchParams;
  const now = todayLocal().slice(0, 7);
  // links from before the views (`?mois=`, `?type=`) still open the same list
  const legacy = legacyInvoicesQuery(sp, now);
  if (legacy !== null) redirect(`/admin/invoices?${legacy}`);

  const params = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]])));
  const query = parseView(invoicesView, params);
  const lang = await adminLang(params.get("lang"));
  const t = translator(lang);
  const month = shownMonth(query, now);
  const { from, to } = monthRange(month)!;

  const sb = await supabaseServer();
  // this page's saved views, as tabs; RLS leaves out what this person may not see (CON-90)
  const views = await sb.from("admin_views").select("id, name, query").eq("page", "invoices").order("position").order("created_at").limit(50);
  const [all, acc] = await Promise.all([
    readAll(async (a, b) => {
      const { data, error } = await sb.from("invoices").select(INVOICE_COLS).order("created_at", { ascending: false }).order("id").range(a, b);
      return { data: data?.map(toInvoiceRow) ?? null, error };
    }, (r) => r.id),
    monthInvoices(sb, from, to),
  ]);

  const every = toInvoiceItems(all.rows);
  const items = selectInvoices(every, query);

  // every client once, for the client filter's chip
  const clients = new Map(every.flatMap((i) => (i.clientId ? [[i.clientId, i.client] as const] : [])));
  // the months that have invoices, this month, and any month asked for (its chip needs its name)
  const months = [...new Set([now, ...every.map((i) => i.month), ...(query.f.month ?? [])])].sort().reverse();

  return (
    <>
      <TableKeys />
      <InvoicesView
        orders={can(me.role, "sales.read")}
        query={query}
        counts={countTabs(query, "state", INVOICE_STATES, (q) => selectInvoices(every, q).length)}
        saved={savedTabs(views.data ?? [], invoicesView, "/admin/invoices", params, (q) => selectInvoices(every, q).length)}
        items={items}
        sections={groupInvoices(items, query.group)}
        totals={invoiceTotals(items)}
        clients={[...clients].map(([value, label]) => ({ value, label }))}
        months={months.map((m) => ({ value: m, label: monthLabel(t, m) }))}
        any={every.length > 0}
        capped={all.capped ? all.rows.length : 0}
        failed={all.failed}
        lang={lang}
      >
        <MonthCard t={t} month={month} now={now} query={query} rows={acc.rows} failed={acc.error} exporter={can(me.role, "export")} />
      </InvoicesView>
    </>
  );
}
