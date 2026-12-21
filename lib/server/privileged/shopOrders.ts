import "server-only";
import type { Database } from "@/lib/db/types";
import { supabaseService } from "@/lib/supabase/service";
import { serviceConfigured } from "./configured";

/*
 * What a visitor leaves in the shop: an order, or a name and phone to call back.
 *
 * The gate: the visitor is not signed in and the tables are closed to the public key. Before
 * calling, the server action has checked the fields, held back scripts (overLimit) and, for an
 * order, worked out every price itself (priceLine, totals). Insert only, with one read: the ref
 * of an order this same attempt already stored, found by its key (CON-393).
 */

type Tables = Database["public"]["Tables"];

/** the error goes to storeOrder(), which draws a new reference when this one is taken */
export async function insertShopOrder(row: Tables["shop_orders"]["Insert"]): Promise<{ error: { code?: string; message: string } | null }> {
  const { error } = await supabaseService().from("shop_orders").insert(row);
  // a database without the CON-393 migration yet (it reaches live by hand, with the owner's yes):
  // the order is still stored, only without the guard against a second send
  if (error?.code === "PGRST204" && row.idempotency_key != null && error.message.includes("idempotency_key")) {
    console.warn("[insertShopOrder] no idempotency_key column yet: stored without it");
    const { idempotency_key: _, ...rest } = row;
    return { error: (await supabaseService().from("shop_orders").insert(rest)).error };
  }
  return { error };
}

/** the ref of the order stored with this key, when a send arrives twice (CON-393) */
export async function shopOrderRefByKey(key: string): Promise<string | null> {
  const { data } = await supabaseService().from("shop_orders").select("ref").eq("idempotency_key", key).maybeSingle();
  return data?.ref ?? null;
}

/** false when it was not stored: no database on this deployment, or the database refused */
export async function saveLead(row: Pick<Tables["leads"]["Insert"], "kind" | "name" | "phone" | "message" | "upload" | "analysis">): Promise<boolean> {
  if (!serviceConfigured()) return false;
  const { error } = await supabaseService().from("leads").insert(row);
  if (error) console.error("[saveLead]", row.kind, error.message);
  return !error;
}
