import { redirect } from "next/navigation";
import { adminLang, adminT } from "@/lib/admin/lang-server";
import { countTabs, savedTabs } from "@/lib/admin/views/tabs";
import { parseView } from "@/lib/admin/views/query";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { supabaseServer } from "@/lib/supabase/server";
import { VIEW_STATES, groupInbox, inboxTotals, inboxView, legacyInboxQuery, selectInbox } from "@/lib/requests/view";
import { SplitView } from "@/components/admin/ui";
import { RECORD, REQUEST_NUMBER } from "@/lib/admin/split";
import { TableKeys } from "../TableKeys";
import { RequestRecordPage } from "./[number]/record";
import { type InboxRowItem, InboxView } from "./InboxView";
import { type Entry, loadInbox } from "./load";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Boîte de réception") };
}

/** what the browser needs of a row: not the whole message the search reads */
function forScreen(e: Entry): InboxRowItem {
  const { text, ...row } = e;
  void text;
  return row;
}

/**
 * The one Inbox (CON-41) as a view (CON-175, ADR 0007): atelier requests, shop messages, web orders
 * to confirm, reviews and after-sales in one list, in sections by state. Filters, search, sort and
 * grouping live in the address; every source is read whole (load.ts) so the counts are right.
 */
export default async function InboxPage({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const me = await requireCan("sales.read");
  const sp = await searchParams;
  // links from before the view (`?tab=`, `?kind=`, `?source=`, `?who=`) still open the same list
  const legacy = legacyInboxQuery(sp);
  if (legacy !== null) redirect(`/admin/requests${legacy ? `?${legacy}` : ""}`);

  const params = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]])));
  const query = parseView(inboxView, params);
  const lang = await adminLang(params.get("lang"));
  // this page's saved views, as tabs; RLS leaves out what this person may not see (CON-90)
  const views = await (await supabaseServer()).from("admin_views").select("id, name, query").eq("page", "requests").order("position").order("created_at").limit(50);
  const now = new Date();
  const number = params.get(RECORD);
  const t = await adminT();
  const { items: all, capped, failed } = await loadInbox(me.id, now);
  const items = selectInbox(all, query).map(forScreen);

  return (
    <>
      <TableKeys />
      <SplitView
        kind="request" lang={lang}
        record={number && REQUEST_NUMBER.test(number) ? <RequestRecordPage key={number} number={number} missing={<p className="alert alert-bad" role="alert" data-split-missing>{t("Fiche {n} introuvable.", { n: number })}</p>} /> : null}
        list={
          <InboxView
            query={query}
            counts={countTabs(query, "state", VIEW_STATES, (q) => selectInbox(all, q).length)}
            saved={savedTabs(views.data ?? [], inboxView, "/admin/requests", params, (q) => selectInbox(all, q).length)}
            items={items}
            sections={groupInbox(items, query.group)}
            totals={inboxTotals(all)}
            any={all.some((i) => i.state !== "spam")}
            capped={capped}
            failed={failed}
            now={now.toISOString()}
            lang={lang}
            canWrite={can(me.role, "sales.write")}
          />
        }
      />
    </>
  );
}
