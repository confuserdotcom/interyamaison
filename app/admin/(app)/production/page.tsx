import { adminT } from "@/lib/admin/lang-server";
import { redirect } from "next/navigation";
import { READ_MAX, readAll } from "@/lib/admin/paging/readAll";
import { todayLocal } from "@/lib/admin/time";
import { countTabs, savedTabs } from "@/lib/admin/views/tabs";
import { parseView } from "@/lib/admin/views/query";
import { can } from "@/lib/admin/permissions/matrix";
import { requireCan } from "@/lib/auth/session";
import {
  type BoardRow, type Kind, type PieceLine, STAGES, groupWork, kindOf, legacyProductionQuery, productionView, selectWork, stageOf, toWork, workTotals,
} from "@/lib/production/view";
import { myWork } from "@/lib/production/mine";
import { SEED_PRODUCTS } from "@/lib/shop/seed";
import { supabaseServer } from "@/lib/supabase/server";
import { TableKeys } from "../TableKeys";
import { BoardBulk, type MovableCard } from "./BoardBulk";
import { MyWork } from "./MyWork";
import { ProductionView } from "./ProductionView";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Atelier") };
}

const COLS = "id, number, status, due_on, created_at, version, client_name, steps_n, done_n, items_n";
const LINE = "id, order_id, label, shape:design->spec->>shape, spec_kind:design->spec->>kind, query:design->>query, config_type:design->config->>type, slug:design->>slug, orders!inner(status)";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

/**
 * The workshop as one view (CON-173, ADR 0007): filters, search, sort and the grouping live in the
 * address, so a link opens the same list. The orders in the workshop are read whole up to CAP and
 * filtered in memory (`lib/production/view.ts`): a section's count is then the count of what it holds.
 */
export default async function Production({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const me = await requireCan("production.work");
  const move = can(me.role, "sales.write");
  const open = can(me.role, "sales.read");
  // the artisan may not read orders, so the board below is always empty for them: my_work() gives them the
  // pieces and their steps, with no client and no price, and they tick the steps here (CON-324)
  if (!open) {
    const { data, error } = await (await supabaseServer()).rpc("my_work");
    return <MyWork work={myWork(data, todayLocal())} failed={!!error} />;
  }
  const sp = await searchParams;
  // links from before the views (`?col=`) still open the same list
  const legacy = legacyProductionQuery(sp);
  if (legacy !== null) redirect(`/admin/production${legacy ? `?${legacy}` : ""}`);

  const params = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]])));
  const query = parseView(productionView, params);
  const sb = await supabaseServer();
  // this page's saved views, as tabs; RLS leaves out what this person may not see (CON-90)
  const views = await sb.from("admin_views").select("id, name, query").eq("page", "production").order("position").order("created_at").limit(50);
  const [board, pieces] = await Promise.all([
    readAll((a, b) => sb.from("production_board").select(COLS).order("due_on", { ascending: true, nullsFirst: false }).order("id").range(a, b), (o) => String(o.id)),
    readKinds(sb),
  ]);
  const today = todayLocal();
  const rows = board.rows as BoardRow[];
  const all = rows.map((o) => toWork(o, pieces.kinds.get(o.id) ?? [], today));
  const items = selectWork(all, query);
  const sections = groupWork(items, query.group);

  // the rows that can move on, top to bottom as shown, for ticking several at once (CON-92)
  const movable: MovableCard[] = sections.flatMap((s) =>
    s.rows.filter((o) => stageOf(o.stage).next).map((o) => ({ id: o.id, number: o.number, client: o.client, version: o.version, from: o.stage, due: o.due ?? "" })),
  );

  return (
    <>
      <TableKeys />
      <BoardBulk cards={move ? movable : []}>
        <ProductionView
          move={move}
          open={open}
          query={query}
          counts={countTabs(query, "stage", STAGES, (q) => selectWork(all, q).length)}
          saved={savedTabs(views.data ?? [], productionView, "/admin/production", params, (q) => selectWork(all, q).length)}
          items={items}
          sections={sections}
          totals={workTotals(items)}
          any={all.length > 0}
          cap={board.capped ? READ_MAX : null}
          failed={board.failed || pieces.failed}
        />
      </BoardBulk>
    </>
  );
}

/** what each order in the workshop is made of, by order id; no price is read (the artisan sees this page) */
async function readKinds(sb: Sb): Promise<{ kinds: Map<string, Set<Kind>>; failed: boolean }> {
  // an order has one to a few lines, so a full board may take more than one read
  const read = await readAll(
    async (a, b) => {
      const { data, error } = await sb.from("order_items").select(LINE).eq("kind", "item").in("orders.status", [...STAGES]).order("id").range(a, b);
      return { data: data as unknown as (PieceLine & { id: string })[] | null, error };
    },
    (l) => l.id,
    { max: 5 * READ_MAX },
  );
  const lines: PieceLine[] = read.rows;
  // a cut list of lines would show some orders without their kind: say it, as for a failed read
  const failed = read.failed || read.capped;

  // a shop line may only name its product: the product's category says what it is
  const category = new Map<string, string>(SEED_PRODUCTS.map((p) => [p.slug, p.category]));
  const slugs = [...new Set(lines.flatMap((l) => (l.slug && !l.config_type ? [l.slug] : [])))];
  if (slugs.length) {
    const { data } = await sb.from("products").select("slug, category").in("slug", slugs);
    for (const p of data ?? []) category.set(p.slug, p.category);
  }

  const kinds = new Map<string, Set<Kind>>();
  for (const l of lines) {
    const set = kinds.get(l.order_id) ?? new Set<Kind>();
    set.add(kindOf(l, (s) => category.get(s)));
    kinds.set(l.order_id, set);
  }
  return { kinds, failed };
}
