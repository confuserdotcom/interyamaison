import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { stockRefusal } from "@/lib/stock/form";
import { command } from "../types";
import { refreshStock } from "./materials";
import { refusedIn } from "./shared";

export type SupplierInput = { id?: string; version?: number; name: string; phone: string; email: string; lead: string; note: string; active: boolean };

/**
 * A supplier added or changed; `active: false` archives. As for a material, a change writes every
 * field, so every field is required. Rung "undo".
 */
export const saveSupplier = command<SupplierInput, { created: boolean }>({
  name: "stock.save_supplier",
  cap: "purchasing.write",
  rung: "undo",
  label: { fr: "Ajouter ou modifier un fournisseur", en: "Add or change a supplier" },
  input: z.object({
    id: z.uuid().optional(), version: z.number().int().nonnegative().optional(), name: z.string().max(500), phone: z.string().max(500),
    email: z.string().max(500), lead: z.string().max(40), note: z.string().max(5000), active: z.boolean(),
  }).refine((i) => !i.id || i.version !== undefined, { path: ["version"] }),
  async run(ctx, i) {
    const name = i.name.trim(), phone = i.phone.trim(), email = i.email.trim(), lead = i.lead.trim(), note = i.note.trim();
    if (!name) return { ok: false, invalid: fr("Donnez le nom du fournisseur.") };
    if (name.length > 120 || phone.length > 40 || email.length > 200 || note.length > 500) return { ok: false, invalid: fr("Un champ est trop long.") };
    if (lead && !/^\d{1,3}$/.test(lead)) return refusedIn(stockRefusal, { message: "bad_supplier" });
    const { error } = await ctx.sb.rpc("save_supplier", {
      p_id: (i.id ?? null) as string, p_version: i.version ?? 0, p: { name, phone, email, lead_days: lead, note, active: i.active } as never,
    });
    if (error) return refusedIn(stockRefusal, error);
    refreshStock(ctx);
    return { ok: true, value: { created: !i.id } };
  },
});
