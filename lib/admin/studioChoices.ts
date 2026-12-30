// The 3D studio's own materials and settings, as ready-made finishes and options (CON-170): staff pick
// "Noyer" or "Anti-buée" and get both languages, the colour and the code the studio answers to.
import { PL } from "@/components/studio/studioCopy";
import { ledIds, mountIds, toneIds } from "@/lib/mirror";
import { neonFonts, neonFx } from "@/lib/neon/fonts";
import { RGB, TUBE_IDS, tube } from "@/lib/neon/spectrum";
import type { ConfigType, T } from "@/lib/shop/catalog";
import { ART_FRAME_HEX, PAPER_HEX, WOOD_HEX, neonBackings, paperColors, woodStyles, woods } from "@/lib/shop/pieces";
import { dicts, frameIds } from "@/lib/site";
import type { ChoiceRow, GroupRow } from "./productRows";

const row = (id: string, label: T, swatch = "", studio?: string | null): ChoiceRow => ({ id, fr: label.fr, en: label.en, swatch, delta: "", ...(studio !== undefined ? { studio } : {}) });
const both = (get: (d: (typeof dicts)["fr"]["studio"], p: (typeof PL)["fr"]) => string): T => ({ fr: get(dicts.fr.studio, PL.fr), en: get(dicts.en.studio as never, PL.en as never) });

const FRAME_HEX: Record<string, string> = { brass: "#a8865a", silver: "#c3c7cb", oak: "#c9a77c", walnut: "#7a5238", black: "#2b2420" };
const TONE_HEX: Record<string, string> = { warm: "#ffd49a", neutral: "#fff0dc", cool: "#e8f1ff" };
const LED = (tone: T): T => ({ fr: `LED ${tone.fr.toLowerCase()}`, en: `${tone.en} LED` });

/** the finishes the studio can draw for this kind of piece; none when the piece is not shown in 3D */
export function finishPresets(type: string): ChoiceRow[] {
  switch (type as ConfigType) {
    case "mirror": return [
      ...frameIds.map((id) => row(id, { fr: dicts.fr.config.frames[id], en: dicts.en.config.frames[id] }, FRAME_HEX[id])),
      ...toneIds.map((id) => row(id, LED(both((s) => s.tones[id])), TONE_HEX[id])),
    ];
    case "neon": return [...TUBE_IDS.map((id) => row(id, tube(id)!.label, tube(id)!.hex)), row("rgb", RGB.label, RGB.swatch)];
    case "art": return Object.entries(ART_FRAME_HEX).filter(([id]) => id !== "none").map(([id, hex]) => row(id, both((_, p) => p.art.frames[id as "oak"]), hex));
    case "wood": return woods.map((id) => row(id, both((_, p) => p.wood.woods[id]), WOOD_HEX[id]));
    case "wallpaper": return paperColors.map((id) => row(id, both((_, p) => p.paper.colors[id]), PAPER_HEX[id]));
    default: return [];
  }
}

const WITHOUT: T = { fr: "Sans", en: "Without" };
const WITH: T = { fr: "Avec", en: "With" };
const onOff = (value: string) => [row("no", WITHOUT, "", null), row("yes", WITH, "", value)];
const group = (id: string, label: T, studio: string, values: ChoiceRow[], looks = true): GroupRow => ({ id, fr: label.fr, en: label.en, studio, looks, values });

/**
 * The options the studio can show for this kind of piece, ready to add. `studio` is the setting it
 * writes, and each value's `studio` what goes there (null: nothing, the studio's own default).
 */
export function optionPresets(type: string): GroupRow[] {
  switch (type as ConfigType) {
    case "mirror": return [
      group("antifog", { fr: "Anti-buée", en: "Anti-fog" }, "fog", onOff("1"), false),
      group("led", both((s) => s.groups.light), "l", ledIds.map((id) => row(id, both((s) => s.leds[id])))),
      group("tone", { fr: "Teinte de la lumière", en: "Light tone" }, "k", toneIds.map((id) => row(id, both((s) => s.tones[id]), TONE_HEX[id]))),
      group("bevel", both((s) => s.bevel), "b", onOff("1")),
      group("mount", both((s) => s.mount), "m", mountIds.map((id) => row(id, both((s) => s.mounts[id])))),
    ];
    case "neon": return [
      group("font", both((_, p) => p.neon.font), "font", neonFonts.map((id) => row(id, both((_, p) => p.neon.fonts[id])))),
      group("backing", both((_, p) => p.neon.backing), "backing", neonBackings.map((id) => row(id, both((_, p) => p.neon.backings[id])))),
      group("outdoor", both((_, p) => p.neon.outdoor), "out", onOff("1"), false),
      group("effect", both((_, p) => p.neon.fx), "fx", neonFx.map((id) => row(id, both((_, p) => p.neon.fxs[id]), "", id === "steady" ? null : id)), false),
    ];
    case "art": return [group("frame", both((_, p) => p.art.frame), "frame", Object.entries(ART_FRAME_HEX).map(([id, hex]) => row(id, both((_, p) => p.art.frames[id as "oak"]), id === "none" ? "" : hex)))];
    case "wood": return [
      group("style", both((_, p) => p.wood.style), "style", woodStyles.map((id) => row(id, both((_, p) => p.wood.styles[id])))),
      group("led", both((_, p) => p.wood.led), "led", onOff("1")),
    ];
    case "wallpaper": return [group("hanging", both((_, p) => p.paper.hanging), "pose", [row("yes", WITH, "", null), row("no", WITHOUT, "", "0")], false)];
    default: return [];
  }
}
