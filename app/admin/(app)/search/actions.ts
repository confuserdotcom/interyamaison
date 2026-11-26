"use server";
import { z } from "zod";
import type { Hit } from "@/lib/admin/search/kinds";
import { searchAll } from "@/lib/admin/search/server";
import { requireStaff } from "@/lib/auth/session";

const Query = z.string().max(100);

/** the command palette's search: signed-in team only, bounded input */
export async function searchAction(q: unknown): Promise<{ hits: Hit[]; failed: boolean }> {
  await requireStaff();
  const parsed = Query.safeParse(q);
  if (!parsed.success) return { hits: [], failed: false };
  return searchAll(parsed.data, 20);
}
