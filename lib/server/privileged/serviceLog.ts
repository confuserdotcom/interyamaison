import "server-only";
import type { Database } from "@/lib/db/types";
import { supabaseService } from "@/lib/supabase/service";

/*
 * The log of what went to and came from outside services (integration_events), shown in
 * Réglages, Services externes.
 *
 * The gate: nobody signed in may write this table (managers read it, the database revokes the
 * rest), so a team member cannot fake an entry and the service-role client is the only writer.
 * Write only: nothing here reads the log back. `detail` never carries a key or a password.
 */

type Row = Database["public"]["Tables"]["integration_events"]["Insert"];

export async function logService(row: Pick<Row, "service" | "direction" | "kind" | "ok" | "external_id" | "detail">): Promise<void> {
  await supabaseService().from("integration_events").insert(row);
}

/** an e-mail the site sent, or failed to send */
export const logEmail = (row: { kind: string; ok: boolean; external_id?: string; detail?: Record<string, string> }) =>
  logService({ service: "email", direction: "out", ...row });

/** Meta says what became of a WhatsApp message we sent; only the signed webhook calls this */
export async function setWhatsAppStatus(externalId: string, ok: boolean, detail: Record<string, string>): Promise<void> {
  await supabaseService().from("integration_events").update({ ok, detail }).eq("service", "whatsapp").eq("external_id", externalId);
}
