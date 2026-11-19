import type { OrderStatus } from "@/lib/quotes/labels";

/** the workshop steps, in the order a mirror goes through them (same as the database enum) */
export const STEPS = ["cut", "frame", "glass", "led", "antifog", "check", "pack"] as const;
export type Step = (typeof STEPS)[number];
export const isStep = (x: unknown): x is Step => typeof x === "string" && (STEPS as readonly string[]).includes(x);

/** the team's words */
export const STEP_LABEL: Record<Step, string> = {
  cut: "Découpe", frame: "Cadre", glass: "Verre", led: "LED", antifog: "Anti-buée", check: "Contrôle", pack: "Emballage",
};

export type StepRow = { step: Step; done_at: string | null };

/** how far an item, or a whole order, has got */
export function progress(steps: readonly { done_at: string | null }[]) {
  const total = steps.length, done = steps.filter((s) => s.done_at).length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0, finished: total > 0 && done === total };
}

/** the board's columns, left to right */
export const BOARD = [
  { status: "confirmed", label: "À lancer", next: "in_production", move: "Lancer" },
  { status: "in_production", label: "En fabrication", next: "ready", move: "Marquer prête" },
  { status: "ready", label: "Prêtes", next: null, move: null },
  { status: "on_hold", label: "En pause", next: null, move: null },
] as const satisfies readonly { status: OrderStatus; label: string; next: OrderStatus | null; move: string | null }[];

/** late: a promised date gone by while the mirror is still in the workshop */
export const isLate = (due: string | null, today: string, status: string) =>
  !!due && due < today && (status === "confirmed" || status === "in_production" || status === "on_hold");

/** the steps chosen in the team's form, in workshop order, or null if none is valid */
export function parseSteps(values: unknown[]): Step[] | null {
  const set = new Set(values.filter(isStep));
  const out = STEPS.filter((s) => set.has(s));
  return out.length ? out : null;
}
