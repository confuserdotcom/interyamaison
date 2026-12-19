import type { SupabaseClient } from "@supabase/supabase-js";
import type { GuideFacts } from "./guide";

/** "is there at least one": a row or two is enough, never a count of the whole table */
const some = async (q: PromiseLike<{ data: unknown[] | null }>) => ((await q).data ?? []).length;

/**
 * Reads the facts the set-up guide needs (CON-310), and only those: each is "has it ever been done",
 * so each question stops at the first row or two. Practice ("démo") clients and materials do not
 * count, so loading the demo data ticks nothing. A fact that cannot be read counts as not done.
 */
export async function readGuideFacts(sb: SupabaseClient, wanted: (keyof GuideFacts)[]): Promise<GuideFacts> {
  const want = new Set(wanted);
  const ask = <K extends keyof GuideFacts>(k: K, q: () => Promise<GuideFacts[K]>) => (want.has(k) ? q().catch(() => undefined) : Promise.resolve(undefined));
  const real = "clients.demo";
  const [detailsSaved, invoicingReady, teamSize, liveProducts, materials, answered, quotes, orders, deliveries, stepsDone, stockCounts] = await Promise.all([
    ask("detailsSaved", async () => !!(await sb.from("business_facts").select("updated_by").eq("id", 1).maybeSingle()).data?.updated_by),
    ask("invoicingReady", async () => (await sb.rpc("invoicing_ready")).data === true),
    ask("teamSize", () => some(sb.from("profiles").select("id").eq("active", true).limit(2))),
    ask("liveProducts", () => some(sb.from("products").select("id").eq("active", true).limit(1))),
    ask("materials", () => some(sb.from("materials").select("id").eq("demo", false).limit(1))),
    ask("answered", () => some(sb.from("requests").select("id, clients!inner(demo)").not("first_reply_at", "is", null).eq(real, false).limit(1))),
    ask("quotes", () => some(sb.from("quotes").select("id, clients!inner(demo)").eq(real, false).limit(1))),
    ask("orders", () => some(sb.from("orders").select("id, clients!inner(demo)").eq(real, false).limit(1))),
    ask("deliveries", () => some(sb.from("deliveries").select("id, orders!inner(clients!inner(demo))").eq("orders.clients.demo", false).limit(1))),
    ask("stepsDone", () => some(sb.from("production_steps").select("id, orders!inner(clients!inner(demo))").not("done_at", "is", null).eq("orders.clients.demo", false).limit(1))),
    ask("stockCounts", () => some(sb.from("stock_moves").select("id, materials!inner(demo)").eq("kind", "count").eq("materials.demo", false).limit(1))),
  ]);
  return {
    detailsSaved: detailsSaved ?? false, invoicingReady: invoicingReady ?? false, teamSize: teamSize ?? 1,
    liveProducts: liveProducts ?? 0, materials: materials ?? 0, answered: answered ?? 0, quotes: quotes ?? 0, orders: orders ?? 0,
    deliveries: deliveries ?? 0, stepsDone: stepsDone ?? 0, stockCounts: stockCounts ?? 0,
  };
}
