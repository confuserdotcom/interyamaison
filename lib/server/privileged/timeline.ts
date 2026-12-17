import "server-only";
import type { Database } from "@/lib/db/types";
import { supabaseService } from "@/lib/supabase/service";

/*
 * What the system itself writes in the history of a request or an order: an automatic e-mail, a
 * WhatsApp message.
 *
 * The gate: these run after the response, in the cron or in a webhook, where nobody may be signed
 * in. Only the functions that send a message call them, with the id of the row the message was
 * about. A note typed by the team is written with the person's own client instead.
 * Both return the database's error, for a caller that must not count a lost note as done.
 */

type Tables = Database["public"]["Tables"];

export async function noteOnRequest(row: Tables["request_events"]["Insert"]): Promise<{ message: string } | null> {
  const { error } = await supabaseService().from("request_events").insert(row);
  return error;
}

export async function noteOnOrder(row: Tables["order_events"]["Insert"]): Promise<{ message: string } | null> {
  const { error } = await supabaseService().from("order_events").insert(row);
  return error;
}
