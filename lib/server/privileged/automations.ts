import "server-only";
import { supabaseService } from "@/lib/supabase/service";

/*
 * The hourly messages: what is due, the ledger that sends each one once, and the switches.
 *
 * The gate: run by the cron after its secret was checked, by the WhatsApp webhook after Meta's
 * signature, after a saved public request (its auto-reply), and by the settings page behind
 * requireCan("automations"). The database functions are closed to everyone but the service role,
 * so nobody can mark a message as sent by hand.
 */

const must = <T>(r: { data: T; error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};

export async function automationsDue(now: Date): Promise<object> {
  const db = supabaseService(), p_now = now.toISOString();
  const [base, reminders] = await Promise.all([db.rpc("automation_due", { p_now }), db.rpc("client_reminders", { p_now })]);
  return { ...(must(base) as object), ...(must(reminders) as object) };
}

/** takes the subjects for this run; returns only those no other run holds */
export async function claimAutomation(key: string, subjects: string[]): Promise<string[]> {
  return (must(await supabaseService().rpc("automation_claim", { p_key: key, p_subjects: subjects })) ?? []) as string[];
}

/** marks them sent, or gives them back for the next run when `ok` is false */
export async function finishAutomation(key: string, subjects: string[], ok: boolean, detail?: Record<string, unknown>): Promise<void> {
  must(await supabaseService().rpc("automation_done", { p_key: key, p_subjects: subjects, p_ok: ok, p_detail: (detail ?? null) as never }));
}

/** the switch in Réglages, Automatisations; null when it cannot be read */
export async function automationEnabled(id: "auto_reply" | "wa_templates"): Promise<boolean | null> {
  const { data } = await supabaseService().from("automations").select("enabled").eq("id", id).maybeSingle();
  return data?.enabled ?? null;
}

/** the private link's token for a quote's thread, or null */
export async function linkTokenOfQuote(quoteId: string): Promise<string | null> {
  const l = must(await supabaseService().rpc("link_of_quote", { p_quote: quoteId })) as { token?: string } | null;
  return l?.token ?? null;
}

/** the request a quote answers, and the quote's number */
export async function requestOfQuote(quoteId: string): Promise<{ request_id: string | null; number: string } | null> {
  return must(await supabaseService().from("quotes").select("request_id, number").eq("id", quoteId).maybeSingle());
}
