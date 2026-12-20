import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { CASE_KIND, CASE_STATUS, type CaseKind, type CaseStatus } from "@/lib/aftersales/labels";
import type { TablesInsert } from "@/lib/db/types";
import { parseMAD } from "@/lib/money";
import { invalidField, refusedBy } from "../said";
import { command } from "../types";

/* After-sales cases (SAV) on delivered orders. Rung "undo": the team's own record. */

const KINDS = Object.keys(CASE_KIND) as [CaseKind, ...CaseKind[]];
const STATUSES = Object.keys(CASE_STATUS) as [CaseStatus, ...CaseStatus[]];

function caseRefused(e: { message?: string; code?: string; details?: string } | null) {
  switch (e?.message) {
    case "not_delivered": return { ok: false as const, invalid: fr("Cette commande n'a pas encore été livrée : un dossier SAV s'ouvre après la livraison.") };
    case "too_many": return { ok: false as const, invalid: fr("12 photos au plus par dossier.") };
    case "locked": return { ok: false as const, invalid: fr("Ce dossier ne peut pas changer de commande.") };
  }
  return refusedBy(e);
}

/** opens a case on a delivered order; the number, delivery day and warranty come from the database */
export const openCase = command<{ order: string; kind: CaseKind; description: string }, { number: string }>({
  name: "aftersales.open",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Ouvrir un dossier SAV sur une commande livrée", en: "Open an after-sales case on a delivered order" },
  input: z.object({ order: z.uuid(), kind: z.enum(KINDS), description: z.string().max(2000) }),
  async run(ctx, { order, kind, description }) {
    const text = description.trim();
    if (!text) return invalidField("description", fr("Décrivez le problème en quelques mots."));
    // number, delivery day and warranty are set by the trigger (and the grant refuses them from here)
    const row = { order_id: order, kind, description: text } as TablesInsert<"aftersales_cases">;
    const { data, error } = await ctx.sb.from("aftersales_cases").insert(row).select("number").single();
    if (error || !data) return caseRefused(error);
    ctx.refresh.path("/admin/sav");
    return { ok: true, value: { number: data.number } };
  },
});

/**
 * A case's status, kind, description, what was done and what it cost (as typed, "350,50"). The
 * version stops two people overwriting each other. "Réglé" needs what was done.
 */
export const saveCase = command<
  { id: string; version: number; status: CaseStatus; kind: CaseKind; description: string; resolution: string; cost: string },
  { number: string; status: CaseStatus }
>({
  name: "aftersales.save",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Mettre à jour un dossier SAV", en: "Update an after-sales case" },
  input: z.object({
    id: z.uuid(), version: z.number().int().nonnegative(), status: z.enum(STATUSES), kind: z.enum(KINDS),
    description: z.string().max(2000), resolution: z.string().max(2000), cost: z.string().max(20),
  }),
  async run(ctx, { id, version, status, kind, description, resolution, cost: typed }) {
    const d = description.trim(), r = resolution.trim(), raw = typed.trim();
    const cost = raw ? parseMAD(raw) : 0;
    if (!d) return invalidField("description", fr("La description ne peut pas être vide."));
    if (cost === null || cost < 0) return invalidField("cost", fr("Le coût n'est pas un montant valable (ex. 350 ou 350,50)."));
    if (status === "resolved" && !r) return invalidField("resolution", fr("Écrivez ce qui a été fait avant de marquer le dossier comme réglé."));
    const { data, error } = await ctx.sb.from("aftersales_cases")
      .update({ status, kind, description: d, resolution: r || null, cost_c: cost })
      .eq("id", id).eq("version", version).select("number");
    if (error) return caseRefused(error);
    if (!data?.length) return { ok: false, conflict: fr("Quelqu'un vient de modifier cette fiche. Rechargez la page, puis refaites votre changement.") };
    ctx.refresh.path(`/admin/sav/${data[0].number}`);
    ctx.refresh.path("/admin/sav");
    return { ok: true, value: { number: data[0].number, status } };
  },
});
