import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { invalidField } from "../said";
import { syncReviewPhoto } from "@/lib/server/privileged/reviewPhotos";
import { command } from "../types";

const STATUS = { approve: "approved", hide: "hidden", reopen: "new" } as const;
type Act = keyof typeof STATUS | "reply" | "edit";

/**
 * A client's review published, hidden or put back to read, answered (empty takes the answer
 * away), or its words corrected (a typo; the database keeps the client's own, CON-387).
 * `version` is the one the person read. Rung "tap": the public site follows at once.
 */
export const decideReview = command<{ id: string; version: number; act: Act; reply?: string; text?: string }, { act: Act; replied: boolean }>({
  name: "reviews.decide",
  cap: "catalogue.write",
  rung: "tap",
  label: { fr: "Publier, masquer, corriger ou répondre à un avis client", en: "Publish, hide, correct or answer a client review" },
  input: z.object({ id: z.uuid(), version: z.number().int(), act: z.enum(["approve", "hide", "reopen", "reply", "edit"]), reply: z.string().optional(), text: z.string().optional() }),
  async run(ctx, { id, version, act, reply, text: words }) {
    let patch: { status?: string; reply?: string | null; text?: string };
    if (act === "edit") {
      const text = (words ?? "").trim();
      if (!text) return invalidField("text", fr("L'avis ne peut pas être vide. Pour le retirer du site, masquez-le."));
      if (text.length > 1500) return invalidField("text", fr("L'avis dépasse 1 500 caractères."));
      patch = { text };
    } else if (act === "reply") {
      const text = (reply ?? "").trim();
      if (text.length > 1500) return invalidField("reply", fr("La réponse dépasse 1 500 caractères."));
      patch = { reply: text || null };
    } else patch = { status: STATUS[act] };
    const { data, error } = await ctx.sb.from("reviews").update(patch).eq("id", id).eq("version", version).select("id");
    if (error) return { ok: false, failed: fr("L'enregistrement a échoué. Réessayez.") };
    if (!data?.length) return { ok: false, conflict: fr("Cet avis vient de changer ailleurs. Rechargez la page.") };
    // the photo's public copy follows: made once published, removed once not (ADR 0035)
    const photo = await syncReviewPhoto(id);
    ctx.refresh.tag("reviews");
    ctx.refresh.path("/admin/reviews");
    ctx.refresh.path("/admin");
    if (!photo) return { ok: false, failed: fr("L'avis est enregistré, mais sa photo n'a pas suivi. Réessayez.") };
    return { ok: true, value: { act, replied: !!patch.reply } };
  },
});
