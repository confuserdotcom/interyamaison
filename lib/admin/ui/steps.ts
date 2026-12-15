/**
 * Where a record stands in its journey, for StatusStepper (principle 1: "next action first").
 * Pure so the mapping from a database state to a step can be tested without a browser.
 */
export function stepState<Key extends string>(
  steps: readonly Key[],
  current: string,
  opts: { lastIsDone?: boolean } = {},
): { active: number; done: boolean } {
  const i = (steps as readonly string[]).indexOf(current);
  if (i < 0) return { active: 0, done: false };
  // Astryx Stepper marks every step before `active` as complete, so pointing past the end
  // shows the whole journey finished.
  if (opts.lastIsDone && i === steps.length - 1) return { active: steps.length, done: true };
  return { active: i, done: false };
}

/**
 * The same journey in one line, for the phone: four step labels do not fit 390 px side by side,
 * so the phone reads "Étape 1 sur 4 · Confirmée", "Suite : Fabrication" and a bar instead.
 */
export function stepSummary<Key extends string>(
  steps: readonly { key: Key; label: string }[],
  current: string,
): { number: number; total: number; label: string; next: string | null; percent: number } {
  const i = Math.max(0, steps.findIndex((s) => s.key === current));
  const total = steps.length;
  return {
    number: i + 1,
    total,
    label: steps[i]?.label ?? "",
    next: steps[i + 1]?.label ?? null,
    percent: total ? Math.round(((i + 1) / total) * 100) : 0,
  };
}
