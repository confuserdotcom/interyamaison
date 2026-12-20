import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { invalidField } from "../said";
import { command } from "../types";

const STATUS = { approve: "approved", hide: "hidden", reopen: "new" } as const;
type Act = keyof typeof STATUS | "reply";

/**
 * A client's review published, hidden or put back to read, or answered (empty takes the answer
 * away). `version` is the one the person read. Rung "tap": the public site follows at once.
 */
export const decideReview = command<{ id: string; version: number; act: Act; reply?: string }, { act: Act; replied: boolean }>({
  name: "reviews.decide",
  cap: "catalogue.write",
  rung: "tap",
  label: { fr: "Publier, masquer ou répondre à un avis client", en: "Publish, hide or answer a client review" },
  input: z.object({ id: z.uuid(), version: z.number().int(), act: z.enum(["approve", "hide", "reopen", "reply"]), reply: z.string().optional() }),
  async run(ctx, { id, version, act, reply }) {
    let patch: { status?: string; reply?: string | null };
    if (act === "reply") {
      const text = (reply ?? "").trim();
      if (text.length > 1500) return invalidField("reply", fr("La réponse dépasse 1 500 caractères."));
      patch = { reply: text || null };
    } else patch = { status: STATUS[act] };
    const { data, error } = await ctx.sb.from("reviews").update(patch).eq("id", id).eq("version", version).select("id");
    if (error) return { ok: false, failed: fr("L'enregistrement a échoué. Réessayez.") };
    if (!data?.length) return { ok: false, conflict: fr("Cet avis vient de changer ailleurs. Rechargez la page.") };
    ctx.refresh.tag("reviews");
    ctx.refresh.path("/admin/reviews");
    ctx.refresh.path("/admin");
    return { ok: true, value: { act, replied: !!patch.reply } };
  },
});
