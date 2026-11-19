"use server";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { cmiConfig } from "@/lib/payments/cmi";
import { supabasePublic } from "@/lib/supabase/public";
import { reserveByNumber } from "@/lib/stock/reserve";
import { sendAcceptedNotice, sendStageEmail } from "@/lib/track/send";
import { TRACK_WORDS, trackLang } from "@/lib/track/words";

export type TrackState = { seq: number; error?: string };

const TOKEN = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const say = (f: FormData, code: string) => {
  const w = TRACK_WORDS[trackLang(f.get("lang"))].errors;
  return w[code] ?? w.other;
};

/** the client says yes on their link: the quote becomes an order */
export async function acceptOnLink(prev: TrackState, f: FormData): Promise<TrackState> {
  const seq = prev.seq + 1;
  const token = String(f.get("token") ?? ""), quote = String(f.get("quote") ?? "");
  if (!TOKEN.test(token) || !UUID.test(quote)) return { seq, error: say(f, "other") };
  const sb = supabasePublic();
  if (!sb) return { seq, error: say(f, "other") };
  const { data: order, error } = await sb.rpc("client_accept", { p_token: token, p_quote: quote });
  if (error || !order) return { seq, error: say(f, error?.message ?? "other") };
  // what the atelier's notice says comes from the database, never from the form
  const { data: v } = await sb.rpc("client_view", { p_token: token });
  const view = v as { name?: string; quote?: { number?: string } } | null;
  // the mails go after the answer, so the client never waits on them
  after(async () => {
    await sendAcceptedNotice({ quote: view?.quote?.number ?? "", order, client: view?.name || "Le client" });
    await sendStageEmail(order, "confirmed");
    await reserveByNumber(order);
  });
  redirect(`/suivi/${token}?ok=accepte`);
}

/** the client's card payment: a CMI link for what is due, then CMI's page */
export async function payOnLink(prev: TrackState, f: FormData): Promise<TrackState> {
  const seq = prev.seq + 1;
  const token = String(f.get("token") ?? "");
  if (!TOKEN.test(token)) return { seq, error: say(f, "other") };
  if (!cmiConfig()) return { seq, error: say(f, "off") };
  const sb = supabasePublic();
  if (!sb) return { seq, error: say(f, "other") };
  const { data: pay, error } = await sb.rpc("client_pay", { p_token: token });
  if (error || !pay) return { seq, error: say(f, error?.message ?? "other") };
  redirect(`/payer/${pay}`);
}
