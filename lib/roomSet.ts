/**
 * Which furniture set a room downloads, if any. The sets are built and light-baked in Blender
 * (scripts/rooms/) and packed in two sizes: `<room>.glb` and `<room>-lite.glb`. Until a set has
 * landed, and for a room without one, the room drawn in code stands in, so nothing waits on it.
 * Pure, so it is tested; components/studio/materials.ts fetches what it names. The addresses come
 * from lib/roomFiles.json, so the files can live in storage instead of git (ADR 0003).
 */
import type { Quality } from "./quality";
import manifest from "./roomFiles.json";
import { DEFAULT_STYLE, type RoomId, type StyleId, styleIds } from "./rooms";

/** rooms whose set is built (public/rooms/); the rest are still drawn in code */
export const ROOM_SETS: readonly RoomId[] = ["living", "hall", "bedroom", "bath", "office", "salon", "shop"];

/**
 * Rooms built in each other style, one file per style per room (`<room>-<style>.glb`). A room
 * not built in a style yet shows its moderne set.
 */
export const STYLE_SETS: Readonly<Record<StyleId, readonly RoomId[]>> = { moderne: ROOM_SETS, riad: ["living", "bedroom", "hall", "bath", "office", "salon"], japandi: ["living", "bedroom", "hall", "bath", "office", "salon"], minimal: ["living", "bedroom", "hall", "bath", "office", "salon"] };

/** the style a room is drawn in: the one asked for once it is built there, else moderne */
export const setStyle = (room: RoomId, style: StyleId): StyleId =>
  STYLE_SETS[style].includes(room) ? style : DEFAULT_STYLE;

/** the styles a buyer can pick: moderne, and each style built in at least one room */
export const pickableStyles = (): StyleId[] => styleIds.filter((s) => s === DEFAULT_STYLE || STYLE_SETS[s].length > 0);

const stem = (room: RoomId, style: StyleId) => {
  const s = setStyle(room, style);
  return s === DEFAULT_STYLE ? room : `${room}-${s}`;
};

/**
 * Where each set file is served from (ADR 0003). Written by scripts/rooms/manifest.mjs (files in
 * public/rooms/, base "/rooms/") or publish.mjs (files in storage, named by their content hash).
 */
export type RoomFiles = { base: string; files: Record<string, { path: string; bytes: number; sha256: string }> };

/**
 * A file's address, or null when the manifest does not list it (the code room stands in).
 * `override` (NEXT_PUBLIC_ROOMS_BASE) serves the plain file names from elsewhere, e.g. "/rooms/"
 * to work offline with the files packed into public/rooms/.
 */
export function fileUrl(m: RoomFiles, file: string, override?: string): string | null {
  const e = m.files[file];
  if (!e) return null;
  return override ? `${override}${file}` : `${m.base}${e.path}`;
}

const at = (file: string) => fileUrl(manifest as RoomFiles, file, process.env.NEXT_PUBLIC_ROOMS_BASE || undefined);

export type Network = { saveData?: boolean; effectiveType?: string };

/** a connection where several megabytes would hurt: data saver on, or 2G / 3G */
export const slowNetwork = (n: Network | undefined) =>
  !!n && (n.saveData === true || /^(slow-2g|2g|3g)$/.test(n.effectiveType ?? ""));

/** a connection where even one megabyte hurts: data saver on, or 2G */
export const tightNetwork = (n: Network | undefined) =>
  !!n && (n.saveData === true || /^(slow-)?2g$/.test(n.effectiveType ?? ""));

/**
 * The set's address for a room at a quality step, or null to stay on the code room: no set
 * built yet, or a tight connection (where the lite set is offered only when asked for). On 3G the
 * lite set (about 1 MB): browsers call many ordinary lines 3G, and plain boxes there read as broken (CON-454).
 */
export function roomSetUrl(room: RoomId, q: Pick<Quality, "setLod">, net?: Network, asked = false, style: StyleId = DEFAULT_STYLE): string | null {
  if (!ROOM_SETS.includes(room)) return null;
  if (tightNetwork(net) && !asked) return null;
  const lite = q.setLod === "lite" || slowNetwork(net);
  return at(`${stem(room, style)}${lite ? "-lite" : ""}.glb`);
}

/** the room's light probe (an equirectangular HDR baked from the mirror's place), or null */
export const roomProbeUrl = (room: RoomId, style: StyleId = DEFAULT_STYLE) =>
  ROOM_SETS.includes(room) ? at(`${stem(room, style)}-probe.hdr`) : null;

/**
 * The set sizes a device goes through (CON-355). A phone or tablet opens every room on the lite set,
 * whatever its step: on a phone line the full set (about 4 MB) kept the furniture back for half a
 * minute. The full set follows (`then`) only where the step draws it (lib/quality.ts), once the
 * frame rate has held there with the lite set on screen (REFINE_AFTER_MS). A computer opens on
 * its step's set at once.
 */
export function setSteps(lod: Quality["setLod"], touch: boolean): { first: Quality["setLod"]; then: Quality["setLod"] | null } {
  return touch && lod === "full" ? { first: "lite", then: "full" } : { first: lod, then: null };
}

/** how long the lite set must have shown, on a step that draws the full one, before the full one is fetched */
export const REFINE_AFTER_MS = 4000;
