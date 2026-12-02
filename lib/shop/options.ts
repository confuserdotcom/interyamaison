import { type MirrorSpec, ledIds, studioFrameIds, studioShapeIds } from "../mirror";
import { glassIds } from "../site";

/**
 * Configurator choices the atelier can switch off without a redeploy (a
 * frame out of stock, a light it can't fit this month). Stored in the shop
 * settings as the ids that are OFF, so a choice added later starts on.
 */
export const OPTION_GROUPS = { shape: studioShapeIds, frame: studioFrameIds, glass: glassIds, led: ledIds } as const;
export type OptionGroup = keyof typeof OPTION_GROUPS;
export const optionGroups = Object.keys(OPTION_GROUPS) as OptionGroup[];
export type OptionsOff = { [G in OptionGroup]: (typeof OPTION_GROUPS)[G][number][] };

export const NO_OPTIONS_OFF: OptionsOff = { shape: [], frame: [], glass: [], led: [] };

/** known ids only, no repeats; a group with everything off is taken as all on (a studio with no shape can't work) */
export function cleanOff(raw: unknown): OptionsOff {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out = { ...NO_OPTIONS_OFF } as Record<OptionGroup, string[]>;
  for (const g of optionGroups) {
    const all: readonly string[] = OPTION_GROUPS[g];
    const list = Array.isArray(src[g]) ? [...new Set((src[g] as unknown[]).filter((x): x is string => typeof x === "string" && all.includes(x)))] : [];
    out[g] = list.length >= all.length ? [] : list;
  }
  return out as OptionsOff;
}

/** the choices still on, in their usual order */
export function allowed<G extends OptionGroup>(g: G, off: OptionsOff): (typeof OPTION_GROUPS)[G][number][] {
  const gone: readonly string[] = off[g];
  return (OPTION_GROUPS[g] as readonly (typeof OPTION_GROUPS)[G][number][]).filter((id) => !gone.includes(id));
}

/**
 * What to change in a configuration (from a shared link, a product page or
 * the defaults) so it only uses choices that are on. Empty when nothing is off.
 */
export function offPatch(spec: Pick<MirrorSpec, OptionGroup>, off: OptionsOff): Partial<MirrorSpec> {
  const patch: Partial<MirrorSpec> = {};
  for (const g of optionGroups) {
    const gone: readonly string[] = off[g];
    if (!gone.includes(spec[g])) continue;
    const first = allowed(g, off)[0];
    if (first) Object.assign(patch, { [g]: first });
  }
  if (patch.shape) patch.custom = null;
  return patch;
}
