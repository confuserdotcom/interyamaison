"use client";
import { useListKeys } from "@/components/admin/ui";

/**
 * The list keys on a server-rendered list page: j / k, Enter, x, Escape (CON-93,
 * components/admin/ui/useListKeys.ts). docs/ADMIN-DESIGN.md §4.
 */
export function TableKeys() {
  useListKeys();
  return null;
}
