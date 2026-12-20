import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import type { MirrorSpec } from "@/lib/mirror";
import { quoteLines } from "@/lib/quotes/fromDesign";
import { designLine } from "@/lib/quotes/lines";
import { designRows } from "@/lib/requests/design";
import { sentDesign } from "@/lib/requests/sentDesign";
import { type Measure, measureLines } from "@/lib/visits/plan";
import { command } from "../types";

type Input = { requestId?: string; clientId?: string };

/**
 * A new draft quote, from a request (what the client designed becomes its lines; with no design, the
 * sizes taken at the last measure visit) or from a client's card (empty). Rung "undo": a draft is
 * the team's own until it is sent.
 */
export const createQuote = command<Input, { number: string }>({
  name: "quotes.create",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Faire un devis depuis une demande ou une fiche client", en: "Start a quote from a request or a client's card" },
  input: z.object({ requestId: z.uuid().optional(), clientId: z.uuid().optional() })
    .refine((i) => i.requestId || i.clientId, { message: "requestId or clientId" }),
  async run(ctx, { requestId, clientId }) {
    let lines: unknown[] = [];
    if (requestId) {
      const { data: r } = await ctx.sb.from("requests").select("number, design, design_id, design_version").eq("id", requestId).maybeSingle();
      if (!r) return { ok: false, conflict: fr("Cette demande n'existe plus.") };
      const d = r.design as { v: number; spec?: MirrorSpec } | null;
      // what the client designed, each piece on its line; a request from before CON-21 holds one mirror
      const wall = await sentDesign(ctx.sb, r);
      if (wall) lines = quoteLines(wall);
      else if (d?.spec) lines = [designLine(designRows(d.spec), d, d.spec.qty)];
      else {
        // no design: the sizes taken on the wall at the last measure visit, each with its price to set
        const { data: v } = await ctx.sb.from("appointments").select("measures").eq("request_id", requestId).eq("kind", "measure").eq("status", "done")
          .not("measures", "is", null).order("done_at", { ascending: false }).limit(1).maybeSingle();
        if (Array.isArray(v?.measures)) lines = measureLines(v.measures as Measure[]);
      }
    }
    const { data: number, error } = await ctx.sb.rpc("create_quote", {
      p_client: clientId ?? null as unknown as string,
      p_request: requestId ?? null as unknown as string,
      p_lines: lines as never,
    });
    if (error || !number) return { ok: false, failed: fr("Le devis n'a pas été créé. Réessayez.") };
    ctx.refresh.path("/admin/quotes");
    return { ok: true, value: { number } };
  },
});
