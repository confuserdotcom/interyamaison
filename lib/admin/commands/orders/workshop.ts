import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { STEPS, type Step, parseSteps } from "@/lib/production/steps";
import { sendStageUpdate } from "@/lib/track/send";
import { refusedBy } from "../said";
import { type Ctx, command } from "../types";

/* The workshop's own actions on an order's mirrors: steps ticked, steps chosen, photos shown. */

function refreshWork(ctx: Ctx, number: string) {
  ctx.refresh.path(`/admin/orders/${number}`);
  ctx.refresh.path("/admin/orders");
  ctx.refresh.path("/admin/production");
  ctx.refresh.path("/admin");
}

const STEP_GONE = fr("Cette étape n'existe plus.");

/**
 * A workshop step ticked or unticked. When the last step of a stage is ticked the order moves on by
 * itself and the client is e-mailed the new stage, so this `sends`; the preview says which step
 * and order, and that the order may move.
 */
export const tickStep = command<{ step: string; done: boolean }, { number: string; moved: string | null }>({
  name: "orders.tick_step",
  cap: "production.work",
  rung: "tap",
  sends: true,
  label: { fr: "Cocher ou décocher une étape d'atelier", en: "Tick or untick a workshop step" },
  input: z.object({ step: z.uuid(), done: z.boolean() }),
  async preview(ctx, { step, done }) {
    const { data: s } = await ctx.sb.from("production_steps").select("step, done_at, orders(number, status)").eq("id", step).maybeSingle();
    if (!s?.orders) return { ok: false, conflict: STEP_GONE };
    return { ok: true, value: { order: s.orders.number, step: s.step, done, already: !!s.done_at === done, orderMayMove: done, tellsClientIfMoved: true } };
  },
  async run(ctx, { step, done }) {
    const { data, error } = await ctx.sb.rpc("tick_step", { p_step: step, p_done: done });
    if (error || !data) return refusedBy(error);
    const r = data as { number: string; from: string; to: string };
    refreshWork(ctx, r.number);
    if (r.from === r.to) return { ok: true, value: { number: r.number, moved: null } };
    ctx.after(() => sendStageUpdate(r.number, r.to));
    return { ok: true, value: { number: r.number, moved: r.to } };
  },
});

/** which steps one mirror goes through: added ones appear, untouched ones not wanted go. Rung "undo" */
export const setItemSteps = command<{ item: string; number: string; steps: Step[] }, { number: string }>({
  name: "orders.set_item_steps",
  cap: "production.work",
  rung: "undo",
  label: { fr: "Choisir les étapes d'atelier d'un miroir", en: "Choose a mirror's workshop steps" },
  input: z.object({ item: z.uuid(), number: z.string().regex(/^C-\d{4}-\d{4,}$/), steps: z.array(z.enum(STEPS)).max(STEPS.length) }),
  async run(ctx, { item, number, steps }) {
    const list = parseSteps(steps);
    if (!list) return refusedBy({ message: "no_steps" });
    const { error } = await ctx.sb.rpc("set_item_steps", { p_item: item, p_steps: list });
    if (error) return refusedBy(error);
    refreshWork(ctx, number);
    return { ok: true, value: { number } };
  },
});

/** a photo of the work hidden from the client's link, or shown again. Rung "undo" */
export const showOrderPhoto = command<{ photo: string; shown: boolean; number?: string }, { photo: string }>({
  name: "orders.show_photo",
  cap: "production.work",
  rung: "undo",
  label: { fr: "Montrer ou cacher une photo au client", en: "Show or hide a photo from the client" },
  input: z.object({ photo: z.uuid(), shown: z.boolean(), number: z.string().regex(/^C-\d{4}-\d{4,}$/).optional() }),
  async run(ctx, { photo, shown, number }) {
    const { error } = await ctx.sb.rpc("show_order_photo", { p_photo: photo, p_shown: shown });
    if (error) return refusedBy(error);
    if (number) ctx.refresh.path(`/admin/orders/${number}`);
    return { ok: true, value: { photo } };
  },
});
