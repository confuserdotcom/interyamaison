"use server";
import { fr } from "@/lib/admin/i18n/core";
import { getPrompt } from "@/lib/ai/getPrompt";
import { AIError, textAI } from "@/lib/ai/index";
import { allow } from "@/lib/ai/limit";
import { type ReplyContext, replyAsk, replyFacts, tidyDraft } from "@/lib/ai/reply";
import { requireCan } from "@/lib/auth/session";
import { getBusiness } from "@/lib/businessFacts";
import type { MirrorSpec } from "@/lib/mirror";
import { designRows } from "@/lib/requests/design";
import { sentDesign } from "@/lib/requests/sentDesign";
import { itemName, itemRows } from "@/lib/design/words";
import { SOURCE, type Source, briefRows } from "@/lib/requests/labels";
import { fill } from "@/lib/requests/templates";
import { supabaseServer } from "@/lib/supabase/server";

export type Draft = { text: string; ai: boolean; note?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A first version of the reply, for the team to read and change before sending. With a text
 * key, the AI writes it from the request and the history; without one (or if it fails), the
 * ready-written greeting is returned, so the button always gives something useful.
 */
export async function draftReply(id: string): Promise<Draft | { error: string }> {
  const me = await requireCan("sales.write");
  if (typeof id !== "string" || !UUID.test(id)) return { error: fr("Demande inconnue.") };
  const sb = await supabaseServer();
  const [{ data: r }, { data: events }, b] = await Promise.all([
    sb.from("requests").select("number, lang, source, topic, message, brief, design, design_id, design_version, city, clients(name, city)").eq("id", id).maybeSingle(),
    sb.from("request_events").select("kind, body").eq("request_id", id).in("kind", ["whatsapp_in", "whatsapp", "email", "note", "call"]).order("at").limit(30),
    getBusiness(),
  ]);
  if (!r || !r.clients) return { error: fr("Cette demande n'existe plus.") };
  const lang = r.lang === "en" ? "en" : "fr";
  const template: Draft = { text: fill("whatsapp", lang, { name: r.clients.name, number: r.number, atelier: b.name }), ai: false };

  const ai = textAI();
  if (!ai) return template;
  if (!allow(`draft:${me.id}`, 60)) return { ...template, note: fr("Trop de brouillons cette heure-ci : voici le message type.") };

  const design = r.design as { spec?: MirrorSpec } | null;
  let details: [string, string][] = briefRows(r.brief as Parameters<typeof briefRows>[0]);
  try {
    const wall = await sentDesign(sb, r);
    if (wall) details = [...details, ...wall.items.flatMap((i): [string, string][] => [[lang === "fr" ? "Pièce" : "Piece", itemName(i, lang)], ...itemRows(wall, i, lang)])];
    else if (design?.spec) details = [...details, ...designRows(design.spec, lang)];
  } catch { /* an old design shape: the message alone is enough */ }
  const ctx: ReplyContext = {
    atelier: b.name, city: b.city, hours: b.hours.fr?.join(" ; ") || "aux heures d’ouverture", phone: b.phones[0] ?? null, lang,
    client: { name: r.clients.name, city: r.city ?? r.clients.city },
    source: SOURCE[r.source as Source] ?? r.source, topic: r.topic, message: r.message, details,
    history: (events ?? []).filter((e) => e.body?.trim()).map((e) => ({ who: e.kind === "whatsapp_in" ? "client" as const : "atelier" as const, text: e.body! })),
  };
  try {
    const system = `${await getPrompt("reply")}\n\nInformations sur l'atelier (les seules que tu peux citer) :\n${replyFacts(ctx)}`;
    const text = tidyDraft(await ai.write({ system, prompt: replyAsk(ctx), maxTokens: 1200 }));
    return text ? { text, ai: true } : { ...template, note: fr("L’IA n’a rien proposé : voici le message type.") };
  } catch (e) {
    console.error("[draft reply]", e instanceof AIError ? `${e.service}: ${e.message}` : e);
    return { ...template, note: fr("L’IA ne répond pas : voici le message type.") };
  }
}
