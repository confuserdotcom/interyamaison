import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { parseMeasures, parseVisit, visitRefusal } from "@/lib/visits/plan";
import { sendVisitEmail } from "@/lib/visits/send";
import { type Ctx, type Outcome, command } from "../types";

/* Measure visits and showroom appointments. */

const VISIT_GONE = fr("Ce rendez-vous n'existe plus.");

/** every page that shows this visit */
async function refreshVisit(ctx: Ctx, id: string) {
  const { data } = await ctx.sb.from("appointment_list").select("client_id, request_number").eq("id", id).maybeSingle();
  if (data?.request_number) ctx.refresh.path(`/admin/requests/${data.request_number}`);
  if (data?.client_id) ctx.refresh.path(`/admin/clients/${data.client_id}`);
  ctx.refresh.path("/admin/calendar");
  ctx.refresh.path("/admin");
}

type VisitInput = {
  id?: string; version?: number;
  /** a new booking says what and for whom */
  kind?: "measure" | "showroom"; request?: string; client?: string;
  /** the day and time in Casablanca, as the atelier says them */
  day: string; time: string; minutes: number;
  staff?: string; address?: string; city?: string; note?: string;
};

type Plan = { p: Exclude<ReturnType<typeof parseVisit>, { error: string }>["p"]; before: string | null; tells: "new" | "moved" | null };

/** the booking as it would be saved, and whether the client would hear of it */
async function planVisit(ctx: Ctx, input: VisitInput): Promise<Outcome<Plan>> {
  const r = parseVisit((k) => (input as Record<string, unknown>)[k] as string | null, !input.id);
  if ("error" in r) return { ok: false, invalid: r.error };
  let before: string | null = null;
  if (input.id) {
    const { data } = await ctx.sb.from("appointments").select("starts_at").eq("id", input.id).maybeSingle();
    if (!data) return { ok: false, conflict: VISIT_GONE };
    before = data.starts_at;
  }
  // the client hears of a new booking or a new time; a new note isn't news
  const moved = !!input.id && !!before && new Date(before).getTime() !== new Date(r.p.starts_at).getTime();
  return { ok: true, value: { p: r.p, before, tells: !input.id ? "new" : moved ? "moved" : null } };
}

/**
 * Books a measure visit or a showroom appointment, or changes one still to come. The client is
 * e-mailed a new booking or a new time, so this `sends`; the preview says whether they would be.
 */
export const saveVisit = command<VisitInput, { id: string; told: "new" | "moved" | null }>({
  name: "visits.save",
  cap: "sales.write",
  rung: "tap",
  sends: true,
  label: { fr: "Réserver ou déplacer un rendez-vous", en: "Book or move an appointment" },
  input: z.object({
    id: z.uuid().optional(), version: z.number().int().nonnegative().optional(),
    kind: z.enum(["measure", "showroom"]).optional(), request: z.uuid().optional(), client: z.uuid().optional(),
    day: z.string().max(10), time: z.string().max(5), minutes: z.number().int(),
    staff: z.string().max(36).optional(), address: z.string().max(300).optional(), city: z.string().max(80).optional(), note: z.string().max(500).optional(),
  }),
  async preview(ctx, input) {
    const v = await planVisit(ctx, input);
    return v.ok ? { ok: true, value: { startsAt: v.value.p.starts_at, minutes: v.value.p.minutes, tellsClient: v.value.tells } } : v;
  },
  async run(ctx, input) {
    const v = await planVisit(ctx, input);
    if (!v.ok) return v;
    const { data, error } = await ctx.sb.rpc("save_appointment", { p_id: (input.id ?? null) as string, p_version: input.version ?? 0, p: v.value.p as never });
    if (error || !data) return { ok: false, invalid: visitRefusal(error, error?.details) };
    const saved = data as string;
    await refreshVisit(ctx, saved);
    const tells = v.value.tells;
    if (tells) ctx.after(() => sendVisitEmail(saved, tells === "moved"));
    return { ok: true, value: { id: saved, told: tells } };
  },
});

type MeasureRow = { label: string; w: string; h: string; note: string };

/**
 * It happened (with what was seen and the sizes, in centimetres as typed), the client wasn't there,
 * or it's called off. Rung "undo": nothing reaches the client.
 */
export const stepVisit = command<{ id: string; version: number; to: "done" | "missed" | "cancelled"; report?: string; measures?: MeasureRow[] }, { id: string }>({
  name: "visits.step",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Noter qu'un rendez-vous a eu lieu, a été manqué ou annulé", en: "Mark an appointment done, missed or cancelled" },
  input: z.object({
    id: z.uuid(), version: z.number().int(), to: z.enum(["done", "missed", "cancelled"]),
    report: z.string().max(2000).optional(),
    measures: z.array(z.object({ label: z.string().max(80), w: z.string().max(20), h: z.string().max(20), note: z.string().max(300) })).max(40).optional(),
  }),
  async run(ctx, { id, version, to, report, measures: rows }) {
    let measures: unknown = null;
    if (to === "done" && rows) {
      const m = parseMeasures(rows);
      if ("error" in m) return { ok: false, invalid: m.error, fields: { measures: m.error } };
      measures = m.measures;
    }
    const { error } = await ctx.sb.rpc("appointment_step", { p_id: id, p_version: version, p_to: to, p: { report: report?.trim() ?? "", measures } as never });
    if (error) return { ok: false, invalid: visitRefusal(error, error.details) };
    await refreshVisit(ctx, id);
    return { ok: true, value: { id } };
  },
});
