import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { needsFor } from "./bom";

/**
 * Works out what an order's mirrors use and reserves it. Returns what has no material
 * in the list yet. Never throws: an order must not fail because stock is not set up.
 */
export async function reserveOrder(sb: SupabaseClient<Database>, orderId: string): Promise<{ missing: { kind: string; variant: string | null; qty: number }[]; error?: string }> {
  try {
    const { data: items, error } = await sb.from("order_items").select("id, qty, design, kind").eq("order_id", orderId);
    if (error) return { missing: [], error: error.message };
    const needs = (items ?? []).filter((i) => i.kind === "item")
      .flatMap((i) => needsFor(i.design, i.qty).map((n) => ({ item: i.id, ...n })));
    const { data, error: e2 } = await sb.rpc("reserve_order", { p_order: orderId, p_needs: needs as never });
    if (e2) return { missing: [], error: e2.message };
    return { missing: (data ?? []) as { kind: string; variant: string | null; qty: number }[] };
  } catch (e) {
    return { missing: [], error: e instanceof Error ? e.message : "reserve failed" };
  }
}

/** after a quote is accepted (by the team or on the client's link): reserve the new order's materials */
export async function reserveByNumber(number: string): Promise<void> {
  try {
    const { supabaseService } = await import("@/lib/supabase/service");
    const sb = supabaseService();
    const { data } = await sb.from("orders").select("id").eq("number", number).maybeSingle();
    if (data) await reserveOrder(sb, data.id);
  } catch {
    // stock not set up or keys missing: the order stands, the team can recalculate from its page
  }
}
