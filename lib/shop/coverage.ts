import { MIN, REQUIRED, type ShotId } from "@/lib/ai/shotPlan";
import type { Img, Product, ProposedImg } from "./catalog";
import { imgShows } from "./images";
import { type Configuration, allConfigurations, ruleErrors } from "./rules";

/**
 * Which pictures a product still needs (ADR 0013, docs/catalogue/ARCHITECTURE.md §2, CON-166).
 * For each shot of the shot plan, the configurations no picture covers yet. It is the opposite
 * of a render batch: `npm run catalogue:worklist` writes these as a worklist, a pipeline or a
 * photographer makes the pictures, and they come back through `import-batch.mjs`.
 *
 * - Only what a picture can show counts: size, finish, and each option group unless it says
 *   `looks: false` (an anti-fog film does not show).
 * - A configuration no allowed way of buying reaches (ADR 0014) is not asked for.
 * - A picture covers a configuration when every value it shows is the one chosen (ADR 0013's
 *   matching rule), so a packshot showing only the finish covers every size.
 *
 * The admin's product page asks a simpler question, in lib/admin/photoCoverage.ts: which looks
 * have a picture of their own, whatever its shot, as the client's gallery sees it.
 */

/** past this many missing pictures, the list stops and says how many more there are */
export const COVERAGE_CAP = 200;

/** one picture still to make: which product, which shot, and what it must show */
export type Need = { slug: string; shot: ShotId; shows: Record<string, string> };

type Covered = Pick<Product, "slug" | "variants" | "finishes" | "options" | "rules" | "images"> & { proposed?: ProposedImg[] };

/** the keys a picture of this product can show, in the product's order */
export function lookingKeys(p: Pick<Product, "finishes" | "options">): string[] {
  return ["size", ...(p.finishes?.length ? ["finish"] : []), ...(p.options ?? []).filter((g) => g.looks !== false).map((g) => g.id)];
}

const valueAt = (c: Configuration, k: string) => (k === "size" ? c.size : k === "finish" ? c.finish : c.choices[k]);

/** a picture covers what it shows when each of its values is the configuration's */
const covers = (img: Pick<Img, "shows" | "finish">, shows: Record<string, string>) =>
  Object.entries(imgShows(img)).every(([k, v]) => shows[k] === v);

/**
 * The pictures still missing, at most `cap`, and how many there are in all. `configurations`
 * is how many looking configurations the product has; null when it has too many to count
 * (the same limit as the rules' check, ADR 0014), and then nothing is listed.
 */
export function coverage(
  p: Covered,
  shots: readonly ShotId[] = REQUIRED,
  { cap = COVERAGE_CAP, proposed = true }: { cap?: number; proposed?: boolean } = {},
): { needs: Need[]; total: number; configurations: number | null } {
  const all = allConfigurations(p);
  if (!all) return { needs: [], total: 0, configurations: null };
  const keys = lookingKeys(p);
  // what each allowed configuration looks like; two that differ only by an invisible choice are one
  const looks = new Map<string, Record<string, string>>();
  for (const c of all) {
    if (ruleErrors(p, c).length) continue;
    const shows = Object.fromEntries(keys.map((k) => [k, valueAt(c, k) ?? ""]).filter(([, v]) => v));
    looks.set(JSON.stringify(shows), shows);
  }
  const pictures: Pick<Img, "shot" | "shows" | "finish">[] = [...p.images, ...(proposed ? p.proposed ?? [] : [])];
  const needs: Need[] = [];
  let total = 0;
  for (const shot of shots)
    for (const shows of looks.values()) {
      if (pictures.some((im) => im.shot === shot && covers(im, shows))) continue;
      total++;
      if (needs.length < cap) needs.push({ slug: p.slug, shot, shows });
    }
  return { needs, total, configurations: looks.size };
}

const WIDE: readonly ShotId[] = ["room", "scale"];

/**
 * One worklist line: the need, with the smallest picture a batch accepts (twice the shot plan's
 * minimum width, at the shot's ratio). Shaped like a batch.json item without `file` and
 * `sha256`, which the pipeline adds (docs/catalogue/RENDERS.md).
 */
export function worklistItem(n: Need) {
  const wide = WIDE.includes(n.shot);
  const w = 2 * MIN[n.shot];
  return { ...n, source: "render" as const, minWidth: w, ratio: wide ? ("16:9" as const) : ("4:5" as const), w, h: Math.round(wide ? (w * 9) / 16 : (w * 5) / 4) };
}
