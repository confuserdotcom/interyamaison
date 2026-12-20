import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { command } from "../types";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const FIX = fr("Corrigez les champs en rouge.");

export type ClientCard = { name: string; email: string; city: string; kind: "private" | "pro"; lang: "fr" | "en"; notes: string };
type Input = { id: string; version: number } & ClientCard;

/**
 * A client's card: name, e-mail, city, kind, language, notes. `version` is the one the person read:
 * if someone saved since, nothing is written and the conflict names them. A card always keeps a way
 * to reach the client, so an e-mail cannot be emptied on a card without a phone.
 */
export const saveClient = command<Input, { version: number }>({
  name: "clients.save",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Modifier la fiche d'un client", en: "Edit a client's card" },
  input: z.object({
    id: z.uuid(),
    version: z.number().int(),
    name: z.string().max(120),
    email: z.string().max(160),
    city: z.string().max(80),
    kind: z.enum(["private", "pro"]),
    lang: z.enum(["fr", "en"]),
    notes: z.string().max(4000),
  }),
  async run(ctx, { id, version, ...raw }) {
    const v: ClientCard = { ...raw, name: raw.name.trim(), email: raw.email.trim().toLowerCase(), city: raw.city.trim(), notes: raw.notes.trim() };
    const fields: Record<string, string> = {};
    if (!v.name) fields.name = fr("Indiquez un nom.");
    if (v.email && !EMAIL.test(v.email)) fields.email = fr("Cette adresse ne semble pas complète.");
    if (Object.keys(fields).length) return { ok: false, invalid: FIX, fields };

    const { data: cur } = await ctx.sb.from("clients").select("phone, email").eq("id", id).maybeSingle();
    if (!cur) return { ok: false, conflict: fr("Fiche inconnue.") };
    if (!cur.phone && !v.email) return { ok: false, invalid: FIX, fields: { email: fr("Ce client n'a pas de téléphone : gardez son e-mail.") } };
    const { data, error } = await ctx.sb.from("clients")
      .update({ ...v, email: v.email || null, city: v.city || null, notes: v.notes || null })
      .eq("id", id).eq("version", version).select("version, updated_by").maybeSingle();
    if (error) return { ok: false, failed: fr("La fiche n'a pas été enregistrée. Réessayez.") };
    if (!data) {
      const { data: now } = await ctx.sb.from("clients").select("updated_by").eq("id", id).maybeSingle();
      const { data: p } = now?.updated_by ? await ctx.sb.from("profiles").select("full_name").eq("id", now.updated_by).maybeSingle() : { data: null };
      return p?.full_name
        ? { ok: false, conflict: fr("{who} a modifié cette fiche entre-temps. Rechargez la page pour voir ses changements ; vos saisies sont gardées ici."), vars: { who: p.full_name } }
        : { ok: false, conflict: fr("Quelqu'un a modifié cette fiche entre-temps. Rechargez la page pour voir ses changements ; vos saisies sont gardées ici.") };
    }
    ctx.refresh.path(`/admin/clients/${id}`);
    ctx.refresh.path("/admin/clients");
    return { ok: true, value: { version: data.version } };
  },
});

/** a blocked client's next requests go straight to "Indésirables" */
export const setClientBlocked = command<{ id: string; blocked: boolean }, { id: string; blocked: boolean }>({
  name: "clients.set_blocked",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Bloquer un client ou le débloquer", en: "Block or unblock a client" },
  input: z.object({ id: z.uuid(), blocked: z.boolean() }),
  async run(ctx, { id, blocked }) {
    const { data, error } = await ctx.sb.from("clients").update({ blocked }).eq("id", id).select("id");
    if (error || !data?.length) return { ok: false, failed: fr("Le changement n'a pas été enregistré. Réessayez.") };
    ctx.refresh.path(`/admin/clients/${id}`);
    return { ok: true, value: { id, blocked } };
  },
});
