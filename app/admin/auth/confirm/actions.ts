"use server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth/access";
import { supabaseServer } from "@/lib/supabase/server";

const TYPES: EmailOtpType[] = ["invite", "recovery", "email"];

/** the button of the confirm page: spends the one-time token and opens the session */
export async function openLink(form: FormData): Promise<void> {
  const token_hash = String(form.get("token_hash") ?? ""), type = String(form.get("type") ?? "") as EmailOtpType;
  if (token_hash && TYPES.includes(type)) {
    const { error } = await (await supabaseServer()).auth.verifyOtp({ type, token_hash });
    if (!error) redirect(safeNext(String(form.get("next") ?? "")));
  }
  redirect("/admin/login?link=expired");
}
