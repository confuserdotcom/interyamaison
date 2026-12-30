import { type MirrorSpec, ledIds, studioFrameIds, studioShapeIds } from "../mirror";
import { type WallOff, materials, openings, panels, storages, woods, works } from "../boiserie";
import { glassIds } from "../site";

/** the 3D studio's mirror choices */
const MIRROR_GROUPS = { shape: studioShapeIds, frame: studioFrameIds, glass: glassIds, led: ledIds } as const;
/** the wood section's choices (lib/boiserie/options.ts, CON-451) */
const WALL_GROUPS = { wallWork: works, wallPanel: panels, wallMaterial: materials, wallWood: woods, wallStorage: storages, wallOpening: openings } as const;

/**
 * Configurator choices the atelier can switch off without a redeploy (a
 * frame out of stock, a light it can't fit this month). Stored in the shop
 * settings as the ids that are OFF, so a choice added later starts on.
 */
export const OPTION_GROUPS = { ...MIRROR_GROUPS, ...WALL_GROUPS } as const;
export type OptionGroup = keyof typeof OPTION_GROUPS;
type MirrorGroup = keyof typeof MIRROR_GROUPS;
const mirrorGroups = Object.keys(MIRROR_GROUPS) as MirrorGroup[];
export const optionGroups = Object.keys(OPTION_GROUPS) as OptionGroup[];
export type OptionsOff = { [G in OptionGroup]: (typeof OPTION_GROUPS)[G][number][] };

export const NO_OPTIONS_OFF: OptionsOff = { shape: [], frame: [], glass: [], led: [], wallWork: [], wallPanel: [], wallMaterial: [], wallWood: [], wallStorage: [], wallOpening: [] };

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

/** no longer made: never offered, still read in the links and designs that have them */
const RETIRED: Partial<Record<OptionGroup, readonly string[]>> = { frame: ["oak", "walnut"] };

/** the choices still on, in their usual order */
export function allowed<G extends OptionGroup>(g: G, off: OptionsOff): (typeof OPTION_GROUPS)[G][number][] {
  const gone: readonly string[] = off[g];
  return (OPTION_GROUPS[g] as readonly (typeof OPTION_GROUPS)[G][number][]).filter((id) => !gone.includes(id) && !RETIRED[g]?.includes(id));
}

/**
 * What to change in a configuration (from a shared link, a product page or
 * the defaults) so it only uses choices that are on. Empty when nothing is off.
 */
export function offPatch(spec: Pick<MirrorSpec, MirrorGroup>, off: OptionsOff): Partial<MirrorSpec> {
  const patch: Partial<MirrorSpec> = {};
  for (const g of mirrorGroups) {
    const gone: readonly string[] = off[g];
    if (!gone.includes(spec[g])) continue;
    const first = allowed(g, off)[0];
    if (first) Object.assign(patch, { [g]: first });
  }
  if (patch.shape) patch.custom = null;
  return patch;
}

/** what the wood section must not offer */
export const wallOff = (off: OptionsOff): WallOff => ({ work: off.wallWork, panel: off.wallPanel, material: off.wallMaterial, wood: off.wallWood, storage: off.wallStorage, opening: off.wallOpening });
