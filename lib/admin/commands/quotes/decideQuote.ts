import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { reserveByNumber } from "@/lib/server/privileged/stock";
import { sendStageUpdate } from "@/lib/track/send";
import { command } from "../types";
import { QUOTE_GONE, loadQuote, quoteRefused, refreshQuote } from "./shared";

const ref = z.object({ id: z.uuid(), version: z.number().int().nonnegative() });

/**
 * The client said yes: the quote becomes an order, the client is told it is confirmed, and the stock
 * it needs is reserved. Rung "tap", and it `sends` (the confirmation message).
 */
export const acceptQuote = command<{ id: string; version: number }, { order: string }>({
  name: "quotes.accept",
  cap: "sales.write",
  rung: "tap",
  sends: true,
  label: { fr: "Le client accepte un devis : créer la commande", en: "The client accepts a quote: create the order" },
  input: ref,
  async preview(ctx, { id }) {
    const q = await loadQuote(ctx, id);
    if (!q) return { ok: false, conflict: QUOTE_GONE };
    if (q.status !== "sent") return { ok: false, invalid: fr("Ce devis n'est pas en attente de réponse du client.") };
    // what the tap does: an order from this quote, and the client's "confirmed" message
    return { ok: true, value: { quote: q.number, makes: "order", tells: "confirmed" } };
  },
  async run(ctx, { id, version }) {
    const q = await loadQuote(ctx, id);
    if (!q) return { ok: false, conflict: QUOTE_GONE };
    const { data: number, error } = await ctx.sb.rpc("accept_quote", { p_id: q.id, p_version: version });
    if (error) return quoteRefused(ctx, error, q.id);
    if (!number) return { ok: false, failed: fr("La commande n'a pas été créée. Réessayez.") };
    refreshQuote(ctx, q);
    ctx.refresh.path("/admin/orders");
    ctx.after(() => sendStageUpdate(number, "confirmed"));
    ctx.after(() => reserveByNumber(number));
    return { ok: true, value: { order: number } };
  },
});

/** the client said no; the reason stays in the history. Rung "undo": nothing reaches the client */
export const declineQuote = command<{ id: string; reason: string }, { number: string }>({
  name: "quotes.decline",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Classer un devis refusé par le client", en: "Mark a quote declined by the client" },
  input: z.object({ id: z.uuid(), reason: z.string().max(500) }),
  async run(ctx, { id, reason }) {
    const q = await loadQuote(ctx, id);
    if (!q) return { ok: false, conflict: QUOTE_GONE };
    const { error } = await ctx.sb.rpc("decline_quote", { p_id: q.id, p_reason: reason.trim() });
    if (error) return quoteRefused(ctx, error, q.id);
    refreshQuote(ctx, q);
    return { ok: true, value: { number: q.number } };
  },
});

/** a new version of a sent or declined quote, as a draft to change */
export const reviseQuote = command<{ id: string }, { number: string }>({
  name: "quotes.revise",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Faire une nouvelle version d'un devis", en: "Make a new version of a quote" },
  input: z.object({ id: z.uuid() }),
  async run(ctx, { id }) {
    const q = await loadQuote(ctx, id);
    if (!q) return { ok: false, conflict: QUOTE_GONE };
    const { data: number, error } = await ctx.sb.rpc("revise_quote", { p_id: q.id });
    if (error) return quoteRefused(ctx, error, q.id);
    if (!number) return { ok: false, failed: fr("La nouvelle version n'a pas été créée. Réessayez.") };
    refreshQuote(ctx, q);
    return { ok: true, value: { number } };
  },
});
