import { z } from "zod";
import { toQuery, fromQuery } from "@/lib/mirror";
import { pieceFromQuery, pieceToQuery } from "@/lib/shop/pieces";
import { neonFonts } from "@/lib/neon/fonts";
import { shapeIds } from "@/lib/site";

/** what the photo reader returns: the kind of piece and the settings to rebuild it in the studio */
export const Reading = z.object({
  type: z.enum(["mirror", "neon", "art", "wood", "wallpaper", "other"]),
  confidence: z.number().describe("0 to 1: how sure you are that this is that type of piece and that the settings are right"),
  summary_fr: z.string().describe("One sentence in French describing the piece as a décor shop would."),
  summary_en: z.string().describe("The same sentence in English."),
  mirror: z.object({
    shape: z.enum(shapeIds),
    width_cm: z.number(), height_cm: z.number(),
    frame: z.enum(["brass", "oak", "walnut", "black", "none"]),
    glass: z.enum(["clear", "bronze", "smoked"]),
    led: z.enum(["none", "back", "front"]),
  }).nullable().describe("Only when type is mirror."),
  neon: z.object({
    text: z.string().describe("The words of the sign, max 24 characters, with a line break (\\n) wherever the sign starts a new line; empty if it is a drawing or logo with no words."),
    font: z.enum(neonFonts),
    color: z.enum(["warm", "white", "pink", "red", "blue", "green", "purple", "rgb"]),
    width_cm: z.number(),
    is_drawing: z.boolean().describe("True when the neon is a drawing or logo rather than lettering."),
  }).nullable().describe("Only when type is neon, or when the image is a drawing or logo that would make a good neon."),
  art: z.object({ width_cm: z.number(), height_cm: z.number(), frame: z.enum(["none", "black", "oak", "brass", "white"]) }).nullable().describe("Only when type is art (a painting, a print, a photo or a drawing to frame)."),
  wood: z.object({ style: z.enum(["slats", "screen", "panel"]), wood: z.enum(["oak", "walnut", "black", "white"]), width_cm: z.number(), height_cm: z.number() }).nullable().describe("Only when type is wood."),
  wallpaper: z.object({ pattern: z.enum(["arches", "zellige", "stripes", "palms", "plain", "custom"]), color: z.enum(["terracotta", "sage", "sand", "green", "blue", "blush"]) }).nullable().describe("Only when type is wallpaper."),
});
export type Reading = z.infer<typeof Reading>;

export const VISION_PROMPT = `You are the eye of Interya, a décor atelier in Oujda (Morocco) that makes mirrors, LED neon signs, wood wall panels and screens, wallpaper, and paintings or canvas prints.

A customer sent this image (often a Pinterest screenshot, a photo taken at someone's home, a drawing or a logo) because they want the atelier to make something like it. Decide which ONE kind of piece they most likely want made, then fill in the settings that would rebuild it as closely as possible with the atelier's options.

- Estimate real sizes from the room around it (doors are about 200 cm tall, a basin about 60 cm wide, a sofa about 220 cm). Mirrors: width 30-140, height 30-200. Neon: 30-200 wide. Round mirrors: equal width and height.
- If the image is a drawing, a child's drawing, a logo or lettering, it can become a neon (fill neon) or be printed as art (fill art); pick the one that fits best as type and fill both.
- Neon lettering: copy the words line by line as the sign shows them, with a line break between lines (for example "Hello\\nGorgeous" for "Hello" above "Gorgeous").
- If you see several items, focus on the main wall piece.
- confidence below 0.5 when the image is unclear, not a wall piece, or something the atelier does not make (then type "other").
- Leave every block that does not apply as null.`;

/** the studio link that rebuilds what was read; image is the customer's picture, for art and traced neon */
export function studioQuery(r: Reading, image?: string): string | null {
  const q = new URLSearchParams();
  switch (r.type) {
    case "mirror": {
      if (!r.mirror) return null;
      const m = r.mirror;
      q.set("s", m.shape); q.set("w", String(m.width_cm)); q.set("h", String(m.height_cm)); q.set("f", m.frame); q.set("g", m.glass); q.set("l", m.led);
      return toQuery(fromQuery(q));
    }
    case "neon": {
      if (!r.neon) return null;
      // a model sometimes writes the line break out as the two characters \ and n (CON-325)
      q.set("text", r.neon.text.replace(/\\n/g, "\n") || "♥"); q.set("font", r.neon.font); q.set("color", r.neon.color); q.set("w", String(r.neon.width_cm));
      if (r.neon.is_drawing && image) q.set("img", image);
      return pieceToQuery(pieceFromQuery("neon", q));
    }
    case "art": {
      const a = r.art ?? { width_cm: 60, height_cm: 80, frame: "black" as const };
      q.set("w", String(a.width_cm)); q.set("h", String(a.height_cm)); q.set("frame", a.frame);
      if (image) q.set("img", image);
      return pieceToQuery(pieceFromQuery("art", q));
    }
    case "wood": {
      if (!r.wood) return null;
      q.set("style", r.wood.style); q.set("wood", r.wood.wood); q.set("w", String(r.wood.width_cm)); q.set("h", String(r.wood.height_cm));
      return pieceToQuery(pieceFromQuery("wood", q));
    }
    case "wallpaper": {
      if (!r.wallpaper) return null;
      q.set("pattern", r.wallpaper.pattern); q.set("color", r.wallpaper.color);
      if (r.wallpaper.pattern === "custom" && image) q.set("img", image);
      return pieceToQuery(pieceFromQuery("wallpaper", q));
    }
    default:
      return null;
  }
}
