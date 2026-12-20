import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { CHANNELS, type EnterField, parseEnter, readEnter } from "@/lib/requests/enter";
import { command } from "../types";

type Input = { name: string; phone: string; message: string; channel?: (typeof CHANNELS)[number]; email?: string; city?: string; width?: string; height?: string };

const FIX = fr("Corrigez les champs en rouge.");

/**
 * Writes down a request for a client who phones or walks in (CON-313). The database finds the client
 * by phone, or makes the card. Sizes are in centimetres, as typed ("120"). Rung "undo": the team's
 * own record, nothing reaches the client.
 */
export const enterRequest = command<Input, { number: string }>({
  name: "requests.enter",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Noter la demande d'un client qui appelle ou passe", en: "Write down a request from a client who calls or walks in" },
  input: z.object({
    name: z.string().max(120),
    phone: z.string().max(40),
    message: z.string().max(3900),
    channel: z.enum(CHANNELS).optional(),
    email: z.string().max(160).optional(),
    city: z.string().max(80).optional(),
    width: z.string().max(6).optional(),
    height: z.string().max(6).optional(),
  }),
  async run(ctx, input) {
    // the same trimming as the form, so the assistant and the screen write the same row
    const p = parseEnter(readEnter((k) => input[k as keyof Input]));
    if (!p.ok) return { ok: false, invalid: FIX, fields: p.errors };
    const { data, error } = await ctx.sb.rpc("enter_request", { p: p.row });
    if (error?.message === "blocked") return { ok: false, invalid: FIX, fields: { phone: fr("Ce client est bloqué : débloquez sa fiche pour noter une demande.") } satisfies Partial<Record<EnterField, string>> };
    if (error?.message === "phone") return { ok: false, invalid: FIX, fields: { phone: fr("Ce numéro ne semble pas complet.") } };
    if (error || !data?.[0]) return { ok: false, failed: fr("La demande n'a pas été enregistrée. Réessayez.") };
    ctx.refresh.path("/admin/requests");
    ctx.refresh.path("/admin");
    return { ok: true, value: { number: data[0].number } };
  },
});
