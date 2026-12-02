import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { type PromptId, effective } from "./prompts";

/** the manager's text from Réglages › IA, or the built-in default; a database hiccup never blocks the AI */
export async function getPrompt(id: PromptId): Promise<string> {
  try {
    const sb = await supabaseServer();
    const { data } = await sb.from("ai_prompts").select("body").eq("id", id).maybeSingle();
    return effective(id, data?.body);
  } catch {
    return effective(id, null);
  }
}
