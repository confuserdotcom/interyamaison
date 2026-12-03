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
