"use server";
import { revalidatePath } from "next/cache";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";

export async function markLead(form: FormData) {
  await requireCan("sales.write");
  const id = String(form.get("id") ?? "");
  const handled = form.get("handled") === "1";
  if (!/^[0-9a-f-]{36}$/.test(id)) return;
  const sb = await supabaseServer();
  await sb.from("leads").update({ handled }).eq("id", id);
  revalidatePath("/admin/requests");
  revalidatePath("/admin");
}
