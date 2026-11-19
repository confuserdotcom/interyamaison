import { todayLocal } from "@/lib/admin/time";
import { readPeriod } from "@/lib/dashboard/period";
import type { Dashboard } from "@/lib/dashboard/report";
import { supabaseServer } from "@/lib/supabase/server";

export type Query = { p?: string; from?: string; to?: string };

/** the period the address asks for, and the figures for it (the caller checked the manager) */
export async function load(q: Query, from?: string, to?: string) {
  const period = readPeriod(q, todayLocal(new Date()));
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("dashboard", { p_from: from ?? period.from, p_to: to ?? period.to });
  return { period, data: (data ?? null) as Dashboard | null, error };
}

/** the period as query string, for links that keep it */
export const keep = (p: { kind: string; from: string; to: string }) =>
  p.kind === "custom" ? `p=custom&from=${p.from}&to=${p.to}` : `p=${p.kind}`;
