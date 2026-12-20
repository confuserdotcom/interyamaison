import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { command } from "../types";

/** a lead from the site's forms, marked handled or back to waiting (the inbox's "Traité" button) */
export const markLead = command<{ id: string; handled: boolean }, { id: string; handled: boolean }>({
  name: "leads.mark_handled",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Marquer un contact comme traité ou non", en: "Mark a lead handled or not" },
  input: z.object({ id: z.uuid(), handled: z.boolean() }),
  async run(ctx, { id, handled }) {
    const { data, error } = await ctx.sb.from("leads").update({ handled }).eq("id", id).select("id");
    if (error) return { ok: false, failed: fr("Le changement n'a pas été enregistré. Réessayez.") };
    if (!data?.length) return { ok: false, conflict: fr("Ce contact n'existe plus.") };
    ctx.refresh.path("/admin/requests");
    ctx.refresh.path("/admin");
    return { ok: true, value: { id, handled } };
  },
});
