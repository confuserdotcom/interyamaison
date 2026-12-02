import { z } from "zod";
import type { CategoryId } from "@/lib/shop/catalog";

/**
 * The photo studio: from one phone photo of a new piece, a set of catalogue
 * pictures from the angles a shopper needs. A text model (lib/ai textAI) looks at
 * the photo and writes one prompt per shot; an image model (lib/ai imageAI: Gemini,
 * Higgsfield or OpenAI) makes each picture in the background, with the original photo
 * as its reference. Without keys, the templates below still give the team
 * ready-to-paste prompts.
 */

export const HOUSE_STYLE =
  "Editorial interior product photography for a premium Moroccan décor atelier. Soft natural window light from the left, gentle shadows, warm neutral palette (cream plaster, linen, sand, light oak), 50 mm lens at eye level, f/5.6, sharp focus, true-to-life colours, photorealistic, 4:5 portrait frame. No text, no watermark, no logo, no people, no hands, no extra decorative objects touching the piece.";

export const KEEP_IDENTICAL =
  "Use the attached photo as the exact reference for the product: keep its shape, proportions, materials, colours, finish, edges and every detail identical. Do not redesign, simplify, add or remove anything on the product itself; only change the camera, the light and the setting.";

export type Shot = { id: string; angle: string; purpose: string; prompt: string };

const T: Record<CategoryId, { id: string; angle: string; purpose: string; scene: string }[]> = {
  miroirs: [
    { id: "front", angle: "Face, mur nu", purpose: "Photo principale du catalogue", scene: "Straight-on front view of the mirror hung on a smooth warm-white limewash wall, centred, the whole piece visible with generous margin. The glass reflects only a soft, out-of-focus neutral room (never a camera or photographer)." },
    { id: "three-quarter", angle: "Trois-quarts", purpose: "Montrer l’épaisseur du cadre et le relief", scene: "Three-quarter view from 35 degrees to the right, showing the depth and side of the frame and how it stands off the wall, soft shadow on the wall behind." },
    { id: "detail", angle: "Gros plan", purpose: "Matière du cadre, biseau, finition", scene: "Close-up macro of one corner or edge of the frame and glass, showing the material texture, the bevel and the quality of the finish, shallow depth of field." },
    { id: "room", angle: "En situation", purpose: "Aider à imaginer chez soi", scene: "Lifestyle shot: the mirror above a light oak console in a calm Moroccan-modern hallway with a ceramic vase and a dried olive branch, the mirror stays the hero and fills about a third of the frame." },
    { id: "scale", angle: "Échelle", purpose: "Donner la taille réelle", scene: "Wider shot of the mirror on the wall with a simple armchair or console nearby for scale, eye-level camera, all of the piece visible." },
  ],
  neons: [
    { id: "lit-dark", angle: "Allumé, mur sombre", purpose: "Photo principale, effet lumineux", scene: "Front view of the LED neon sign switched on, mounted on a dark charcoal plaster wall at dusk, realistic soft glow and light spill on the wall, tube colour exactly as in the reference." },
    { id: "lit-day", angle: "Allumé, mur clair", purpose: "Rendu en journée", scene: "Front view of the same neon sign switched on in daylight on a warm off-white wall, glow subtle and believable." },
    { id: "off", angle: "Éteint", purpose: "Aspect quand il est éteint", scene: "The same sign switched off, showing the silicone tube and the clear acrylic backing with its stand-off screws, front view on a light wall." },
    { id: "detail", angle: "Gros plan tube", purpose: "Qualité du tube et du support", scene: "Macro close-up of the neon tube, its mounting clips and the edge of the acrylic backing, shallow depth of field, tube lit." },
    { id: "room", angle: "En situation", purpose: "Café, chambre ou salon", scene: "Lifestyle shot in a cosy café or bedroom corner at evening, the sign lit on the wall above a bench or bed, warm ambient light, the sign is the hero." },
  ],
  bois: [
    { id: "front", angle: "Face", purpose: "Photo principale", scene: "Straight-on view of the wood wall piece installed on a wall, filling most of the frame, even soft light." },
    { id: "raking", angle: "Lumière rasante", purpose: "Faire ressortir le relief", scene: "Three-quarter view with low raking side light that reveals the relief, the slats or the cut pattern and their shadows." },
    { id: "macro", angle: "Macro du bois", purpose: "Veinage et finition", scene: "Macro close-up of the wood grain, edges and joints, true colour of the wood." },
    { id: "room", angle: "En situation", purpose: "Salon ou chambre", scene: "Lifestyle shot of a calm living room with the wood wall behind a linen sofa, plants, warm afternoon light." },
  ],
  "papier-peint": [
    { id: "swatch", angle: "Échantillon à plat", purpose: "Le motif exact", scene: "Flat-lay of a large sheet of the wallpaper, perfectly flat and evenly lit from above, pattern fully readable, no distortion." },
    { id: "roll", angle: "Rouleau", purpose: "Le produit tel qu’il est livré", scene: "A partially unrolled roll of the wallpaper standing on a light wooden floor against a plain wall, soft daylight." },
    { id: "room", angle: "Mur posé", purpose: "Le rendu sur un mur entier", scene: "Interior shot of a whole wall covered with this wallpaper behind a simple console or bed, straight perspective, pattern scale realistic." },
  ],
  tableaux: [
    { id: "front", angle: "Face, sans reflet", purpose: "Photo principale", scene: "Straight-on view of the artwork hung on a warm white wall, no glare, colours exact, the whole frame visible with margin." },
    { id: "side", angle: "Profil", purpose: "Épaisseur du châssis et du cadre", scene: "Side three-quarter view showing the depth of the canvas stretcher or frame and how it sits on the wall." },
    { id: "texture", angle: "Gros plan matière", purpose: "Relief, dorure, coups de pinceau", scene: "Close-up with raking light showing the paint texture, relief and any gold leaf." },
    { id: "room", angle: "En situation", purpose: "Au-dessus d’un canapé", scene: "Lifestyle living room: the artwork above a cream sofa, correct scale, soft daylight." },
  ],
  "sur-mesure": [
    { id: "front", angle: "Face", purpose: "Photo principale", scene: "Straight-on view of the piece on a neutral warm-white background or wall, fully visible." },
    { id: "three-quarter", angle: "Trois-quarts", purpose: "Volume et épaisseur", scene: "Three-quarter view showing depth and construction." },
    { id: "detail", angle: "Gros plan", purpose: "Finition", scene: "Close-up of the most characteristic detail and the material." },
    { id: "room", angle: "En situation", purpose: "Usage", scene: "Lifestyle shot of the piece in use in a calm Moroccan-modern home." },
  ],
};

/** `style` is the house style from Réglages › IA (the default is HOUSE_STYLE) */
export function templateShots(category: CategoryId, product = "the product", style = HOUSE_STYLE): Shot[] {
  return T[category].map((s) => ({ id: s.id, angle: s.angle, purpose: s.purpose, prompt: shotPrompt(product, s.scene, style) }));
}

export const Plan = z.object({
  product: z.string().describe("Precise English description of the object as seen: type, shape, materials, colours, finish, notable details, approximate size."),
  category: z.enum(["miroirs", "neons", "bois", "papier-peint", "tableaux", "sur-mesure"]),
  name_fr: z.string().describe("A short evocative French product name, one or two words."),
  kind_fr: z.string().describe("French product type, e.g. « Miroir organique »."),
  description_fr: z.string().describe("Two sentences in French for the product page, factual and warm, no superlatives."),
  photo_issues: z.array(z.string()).describe("In French: problems with the source photo the team should know (blur, reflections of the photographer, cut-off edges, colour cast)."),
  shots: z.array(z.object({
    id: z.string(), angle: z.string().describe("Short French label of the shot"), purpose: z.string().describe("Short French reason for this shot"),
    scene: z.string().describe("English description of camera angle, setting and light for this shot, specific to this object."),
  })).describe("4 to 5 shots: main front shot first, then angles that answer what a buyer of THIS object needs to see before paying."),
});
export type Plan = z.infer<typeof Plan>;

export const planPrompt = (style = HOUSE_STYLE) => `You are the art director of Interya, a décor atelier in Oujda, Morocco. The team took this phone photo of a new piece for the online catalogue.
1. Describe the object precisely so an image model can reproduce it exactly (shape, proportions, materials, colours, finish, details).
2. Plan the catalogue shots a buyer needs before paying for THIS object (4 to 5): first a clean front "hero" shot, then the angles that show depth, material and real use. Use these as a starting point and adapt to the object:
${Object.entries(T).map(([c, list]) => `- ${c}: ${list.map((s) => s.id).join(", ")}`).join("\n")}
3. Point out any problem with the source photo.
Keep scenes in the house style: ${style}`;
export const PLAN_PROMPT = planPrompt();

export const shotPrompt = (product: string, scene: string, style = HOUSE_STYLE) => `${KEEP_IDENTICAL} Product: ${product}. Shot: ${scene} ${style}`;
