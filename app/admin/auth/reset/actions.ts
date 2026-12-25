"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

/** opens the session a reset link carries; Supabase refuses one that is forged or out of date */
export async function openReset(access_token: string, refresh_token: string): Promise<void> {
  if (typeof access_token === "string" && access_token && typeof refresh_token === "string" && refresh_token) {
    const { error } = await (await supabaseServer()).auth.setSession({ access_token, refresh_token });
    if (!error) redirect("/admin/password");
  }
  redirect("/admin/login?link=expired");
}
