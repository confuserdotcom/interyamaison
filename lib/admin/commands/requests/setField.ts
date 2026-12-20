import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { STATUS, type Status } from "@/lib/requests/labels";
import { command } from "../types";
import { GONE, loadRequest, refreshRequest } from "./shared";

type Input = { id: string; status?: Status; assignedTo?: string | null };

/**
 * A request's status or the person in charge (spec D7, CON-183). One of the two per call; `assignedTo:
 * null` leaves it to nobody. The database logs who changed what in the history (the requests trigger).
 */
export const setRequestField = command<Input, { number: string }>({
  name: "requests.set_field",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Changer le statut d'une demande ou la personne qui s'en occupe", en: "Change a request's status or who handles it" },
  input: z.object({
    id: z.uuid(),
    status: z.enum(Object.keys(STATUS) as [Status, ...Status[]]).optional(),
    assignedTo: z.uuid().nullable().optional(),
  }).refine((i) => (i.status === undefined) !== (i.assignedTo === undefined), { message: "status or assignedTo, one of the two" }),
  async run(ctx, { id, status, assignedTo }) {
    const r = await loadRequest(ctx, id);
    if (!r) return { ok: false, conflict: GONE };
    const patch = status !== undefined ? { status } : { assigned_to: assignedTo ?? null };
    const { data, error } = await ctx.sb.from("requests").update(patch).eq("id", r.id).select("id");
    if (error || !data?.length) return { ok: false, failed: fr("Le changement n'a pas été enregistré. Réessayez.") };
    refreshRequest(ctx, r.number);
    return { ok: true, value: { number: r.number } };
  },
});
