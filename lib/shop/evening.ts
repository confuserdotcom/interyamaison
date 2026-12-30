import PIECES from "./eveningPieces.json";

/** the pictures whose lamps were read by scripts/photos/evening.mjs: 1 with lamps, 0 without */
const read = PIECES as Record<string, number>;
const nameOf = (src: string) => /^\/catalog\/pieces\/([a-z0-9-]+)\.jpg$/.exec(src)?.[1] ?? "";
/** the mask that keeps a picture's own lamps lit in dark mode */
export const lampsOf = (src: string) => (read[nameOf(src)] ? `/lighting/pieces/${nameOf(src)}.webp` : undefined);

/** Only these catalogue shoots have masks aligned to the front view.
 * Preserve the complete finish suffix when choosing the underlying photo. */
const scene = /^\/catalog\/pieces\/(miroir-(?:hollywood|rectangle-led|goutte-led|salon-logo|nuage-led)|entree-(?:demi-)?lune|mur-tv-(?:niche|tasseaux)|bardage-mural|separation-(?:ajouree|niches))((?:-(?:oak|black|grey|walnut|dark|plain|white|neutral|warm))*)-soir\.jpg$/;

export function eveningPhoto(src: string) {
  const match = scene.exec(src);
  if (!match) return null;
  return {
    src: src.replace("-soir.jpg", ".jpg"),
    mask: match[1].replace(/^miroir-/, ""),
    neutral: match[2].endsWith("-neutral"),
  };
}

/** Cards without an evening gallery shot. Each light is placed for this exact crop. */
const cardScenes: Record<string, string> = {
  "miroir-organique-laiton-brass": "sable",
  "miroir-rond-led-warm": "lune",
  "miroir-capsule-led": "capsule",
  "miroir-ondule-sur-pied-brass": "vague",
  "neon-salam-warm": "salam",
  "neon-logo-warm": "cafe",
  "tasseaux-chene-oak": "atlas",
  "claustra-moucharabieh-oak": "claustra",
  "papier-peint-arches-terracotta": "arches",
  "papier-peint-zellige-green": "zellige",
  "tableau-pivoine": "pivoine",
  "tableau-arbre-or": "arbre",
  "tableau-medina": "bab",
  "tableau-votre-photo": "canvas",
  "coin-priere-cnc-oak": "priere",
};

export function cardLighting(src: string) {
  const file = /^\/catalog\/pieces\/([a-z0-9-]+)\.jpg$/.exec(src);
  return file ? cardScenes[file[1]] ?? (file[1] in read ? "piece" : undefined) : undefined;
}

// Alternate finishes share the framing of the original shoot. Side and detail
// shots use their own light positions, never a mask traced on the front view.
const finishes = /(?:-(?:black|oak|walnut|dark|grey|white|warm|neutral|brass|silver|green|terracotta|plain|pink|blue|rgb|sand|sage))+$/;
const fronts = new Map(Object.entries(cardScenes).map(([file, mask]) => [file.replace(finishes, ""), mask]));

const workshopPhotos = new Map([
  ["bain-capsule-led", "bath-cote"],
  ["ondule-sur-pied", "vague-cote"],
  ["tableau-pivoine", "pivoine-detail"],
  ["tableau-arbre", "arbre-detail"],
  ["tableau-medina", "bab-detail"],
  ["tableau-plume-bleue", "canvas-detail"],
  ["cnc-coin-priere", "priere-detail"],
]);

export function galleryLighting(src: string) {
  if (nameOf(src) in read) return "piece";
  const workshop = /^\/photos\/([a-z-]+)\.jpg$/.exec(src);
  if (workshop) return workshopPhotos.get(workshop[1]);
  const shot = /-(cote|detail2?)\.jpg$/.exec(src);
  const front = shot ? src.replace(shot[0], ".jpg") : src;
  const file = /^\/catalog\/pieces\/([a-z0-9-]+)\.jpg$/.exec(front);
  if (!file) return undefined;
  const mask = eveningPhoto(front.replace(".jpg", "-soir.jpg"))?.mask ??
    fronts.get(file[1].replace(finishes, ""));
  return mask && shot ? mask + "-" + shot[1] : mask;
}

/** The front photo already shows both exposures. Keep independent room shots. */
export function distinctViews<T extends { src: string }>(images: T[]) {
  return images.filter(image => {
    const pair = eveningPhoto(image.src);
    return !pair || !images.some(other => other.src === pair.src);
  });
}
