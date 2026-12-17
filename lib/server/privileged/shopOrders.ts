import "server-only";
import type { Database } from "@/lib/db/types";
import { supabaseService } from "@/lib/supabase/service";
import { serviceConfigured } from "./configured";

/*
 * What a visitor leaves in the shop: an order, or a name and phone to call back.
 *
 * The gate: the visitor is not signed in and the tables are closed to the public key. Before
 * calling, the server action has checked the fields, held back scripts (overLimit) and, for an
 * order, worked out every price itself (priceLine, totals). Insert only: nothing is read back.
 */

type Tables = Database["public"]["Tables"];

/** the error goes to storeOrder(), which draws a new reference when this one is taken */
export async function insertShopOrder(row: Tables["shop_orders"]["Insert"]): Promise<{ error: { code?: string; message: string } | null }> {
  const { error } = await supabaseService().from("shop_orders").insert(row);
  return { error };
}

/** false when it was not stored: no database on this deployment, or the database refused */
export async function saveLead(row: Pick<Tables["leads"]["Insert"], "kind" | "name" | "phone" | "message" | "upload" | "analysis">): Promise<boolean> {
  if (!serviceConfigured()) return false;
  const { error } = await supabaseService().from("leads").insert(row);
  if (error) console.error("[saveLead]", row.kind, error.message);
  return !error;
}
