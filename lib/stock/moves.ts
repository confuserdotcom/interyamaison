import { type Role, can } from "@/lib/admin/permissions/matrix";

/** what a person can record by hand on a material */
export type MoveKind = "receive" | "adjust" | "count";

/**
 * The moves this role may make, the usual one first; the database's move_stock() refuses the others.
 * The artisan counts and takes away; what a supplier brings is received on its purchase order, or by
 * the workshop team. The accountant only reads.
 */
export function movesFor(role: Role): MoveKind[] {
  if (!can(role, "stock.move")) return [];
  return role === "artisan" ? ["count", "adjust"] : ["receive", "adjust", "count"];
}
