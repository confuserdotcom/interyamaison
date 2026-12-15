"use server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { convertRefusal } from "@/lib/admin/convert";
import { orderStatuses } from "@/lib/admin/orders";
import { toE164 } from "@/lib/admin/phone";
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
  if (!r.success) return { seq, error: fr("Vérifiez les champs.") };
  const { ref, version, ...patch } = r.data;
  const sb = await supabaseServer();
  const { data, error } = await sb.from("shop_orders").update(patch as never).eq("ref", ref).eq("version", version).select("version").maybeSingle();
  if (error) return { seq, error: fr("Enregistrement impossible. Réessayez.") };
  if (!data) return { seq, error: fr("Modifiée entre-temps par quelqu'un d'autre. Rechargez la page.") };
  revalidatePath(`/admin/commandes/${ref}`);
  revalidatePath("/admin/orders");
  return { seq, ok: fr("Enregistré.") };
}

const convertSchema = z.object({ ref: schema.shape.ref, version: schema.shape.version });

/**
 * "Convert to atelier order" (CON-24, ADR 0002). One database call does it all or nothing,
 * copies the amounts as the website charged them, and returns the same atelier order if the
 * web order was converted already. On success, opens the atelier order.
 */
export async function convertOrder(prev: OrderState, form: FormData): Promise<OrderState> {
  await requireCan("sales.write");
  const seq = prev.seq + 1;
  const r = convertSchema.safeParse(Object.fromEntries(form));
  if (!r.success) return { seq, error: convertRefusal({ message: "not_found" }) };
  const sb = await supabaseServer();
  const { data: o } = await sb.from("shop_orders").select("phone").eq("ref", r.data.ref).maybeSingle();
  if (!o) return { seq, error: convertRefusal({ message: "not_found" }) };
  const { data: number, error } = await sb.rpc("convert_shop_order", {
    p_ref: r.data.ref,
    p_version: r.data.version,
    // an unreadable number gives null, and the function then finds the client by e-mail;
    // the generated types cannot say "or null", hence the cast
    p_phone: toE164(o.phone) as string,
  });
  if (error || !number) return { seq, error: convertRefusal(error) };
  revalidatePath(`/admin/commandes/${r.data.ref}`);
  revalidatePath("/admin/orders");
  redirect(`/admin/orders/${number}`);
}
