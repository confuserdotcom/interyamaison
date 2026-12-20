import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { OUTCOME, type Outcome as CallOutcome } from "@/lib/requests/labels";
import { command } from "../types";
import { GONE, loadRequest, refreshRequest } from "./shared";

/**
 * What the team writes on a request's history: a reply sent from their own phone or mailbox, a
 * call, a note. Rung "undo" (D1): it is the team's own record, nothing reaches the client.
 */

/** WhatsApp and e-mail written in the staff's own app: the tap is the reply, logged here */
export const logReply = command<{ id: string; kind: "whatsapp" | "email" }, { number: string }>({
  name: "requests.log_reply",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Noter une réponse envoyée depuis son téléphone", en: "Log a reply sent from one's own phone" },
  input: z.object({ id: z.uuid(), kind: z.enum(["whatsapp", "email"]) }),
  async run(ctx, { id, kind }) {
    const r = await loadRequest(ctx, id);
    if (!r) return { ok: false, conflict: GONE };
    const { error } = await ctx.sb.from("request_events").insert({ request_id: r.id, kind });
    if (error) return { ok: false, failed: fr("La réponse n'a pas été notée. Réessayez.") };
    refreshRequest(ctx, r.number);
    return { ok: true, value: { number: r.number } };
  },
});

const OUTCOMES = Object.keys(OUTCOME) as [CallOutcome, ...CallOutcome[]];

/** a phone call and how it went; "call back" needs a time in the future (UTC, ISO) */
export const logCall = command<{ id: string; outcome: CallOutcome; note?: string; remindAt?: string }, { number: string }>({
  name: "requests.log_call",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Noter un appel", en: "Log a call" },
  input: z.object({
    id: z.uuid(),
    outcome: z.enum(OUTCOMES),
    note: z.string().max(4000).optional(),
    remindAt: z.iso.datetime({ offset: true }).optional(),
  }),
  async run(ctx, { id, outcome, note, remindAt }) {
    let remind: string | null = null;
    if (outcome === "call_back") {
      if (!remindAt) return { ok: false, invalid: fr("Indiquez quand rappeler."), fields: { remind_at: fr("Indiquez quand rappeler.") } };
      const at = new Date(remindAt);
      if (at.getTime() < Date.now() - 60_000) return { ok: false, invalid: fr("Le rappel doit être dans le futur."), fields: { remind_at: fr("Le rappel doit être dans le futur.") } };
      remind = at.toISOString();
    }
    const r = await loadRequest(ctx, id);
    if (!r) return { ok: false, conflict: GONE };
    const { error } = await ctx.sb.from("request_events").insert({
      request_id: r.id, kind: "call", outcome, body: note?.trim() || null, remind_at: remind,
    });
    if (error) return { ok: false, failed: fr("L'appel n'a pas été noté. Réessayez.") };
    refreshRequest(ctx, r.number);
    return { ok: true, value: { number: r.number } };
  },
});

export const addNote = command<{ id: string; body: string }, { number: string }>({
  name: "requests.add_note",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Ajouter une note à une demande", en: "Add a note to a request" },
  input: z.object({ id: z.uuid(), body: z.string().max(4000) }),
  async run(ctx, { id, body }) {
    const text = body.trim();
    if (!text) return { ok: false, invalid: fr("La note est vide."), fields: { body: fr("La note est vide.") } };
    const r = await loadRequest(ctx, id);
    if (!r) return { ok: false, conflict: GONE };
    const { error } = await ctx.sb.from("request_events").insert({ request_id: r.id, kind: "note", body: text });
    if (error) return { ok: false, failed: fr("La note n'a pas été ajoutée. Réessayez.") };
    refreshRequest(ctx, r.number);
    return { ok: true, value: { number: r.number } };
  },
});
