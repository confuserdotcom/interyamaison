"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { orderStatuses } from "@/lib/admin/orders";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";

const schema = z.object({
  ref: z.string().regex(/^INT-[2-9A-Z]{6}$/),
  version: z.coerce.number().int(),
  status: z.enum(orderStatuses as [string, ...string[]]),
  payment_status: z.enum(["unpaid", "deposit_paid", "paid", "refunded"]),
  paid: z.coerce.number().int().min(0).max(10_000_000),
  staff_note: z.string().max(2000),
});

export type OrderState = { ok?: string; error?: string; seq: number };

export async function saveOrder(prev: OrderState, form: FormData): Promise<OrderState> {
  await requireCan("sales.write");
  const seq = prev.seq + 1;
  const r = schema.safeParse(Object.fromEntries(form));
  if (!r.success) return { seq, error: "Vérifiez les champs." };
  const { ref, version, ...patch } = r.data;
  const sb = await supabaseServer();
  const { data, error } = await sb.from("shop_orders").update(patch as never).eq("ref", ref).eq("version", version).select("version").maybeSingle();
  if (error) return { seq, error: "Enregistrement impossible. Réessayez." };
  if (!data) return { seq, error: "Modifiée entre-temps par quelqu'un d'autre. Rechargez la page." };
  revalidatePath(`/admin/commandes/${ref}`);
  revalidatePath("/admin/commandes");
  return { seq, ok: "Enregistré." };
}
