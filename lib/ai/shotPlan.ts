/**
 * The catalogue shot system (decision 11A): which pictures every product gets, and the
 * prompt for each. Pure, no imports, so `scripts/photos/generate.mjs` can load it with
 * Node's own type stripping, and vitest can test it.
 *
 * Order matters: the packshot is made first from the product's reference photo, then every
 * other shot is made with that packshot as its reference, so the object stays identical.
 */

export type ShotId = "packshot" | "angle" | "macro" | "room" | "profile" | "scale";
export type Category = "miroirs" | "neons" | "bois" | "papier-peint" | "tableaux" | "sur-mesure";
export type PhotoJob = {
  slug: string;
  category: Category;
  /** what the object is, in English, for the image model */
  product: string;
  /** a local file under public/, the reference for the packshot */
  ref: string;
  finishes?: { id: string; desc: string }[];
};
export type ShotSpec = { shot: ShotId; finish?: string; required: boolean; aspect: "4:5" | "16:9"; minWidth: number; prompt: string };

export const REQUIRED: ShotId[] = ["packshot", "angle", "macro", "room"];
export const OPTIONAL: ShotId[] = ["profile", "scale"];

/** One light, one grade, one lens family for every picture on the site. */
export const RECIPE =
  "Professional catalogue photograph for Interya, a handmade Moroccan décor atelier. One soft key light from the left, warm 3500 K, gentle soft shadow, subtle fill from the right. Calm, premium, true-to-life colours, natural materials (tadelakt plaster, cedar, linen, brass). Photorealistic, sharp focus on the product. No text, no watermark, no logo, no people, no hands.";

export const KEEP =
  "Use the attached image as the exact reference for the product: keep its outline, proportions, materials, colours, finish, edges and every detail identical. Do not redesign, simplify, add or remove anything on the product; change only the camera, light and setting. Any letters or script on the product must stay exactly as in the reference.";

const LENS: Record<ShotId, string> = {
  packshot: "85 mm lens, straight-on at the centre of the product, f/8",
  angle: "85 mm lens, three-quarter view from 30 degrees to the right, f/8",
  profile: "100 mm lens, side profile at 80 degrees showing the thickness and how it stands off the wall, f/8",
  macro: "100 mm macro lens, very close, shallow depth of field, f/4",
  room: "35 mm lens at eye level, f/5.6",
  scale: "35 mm lens at eye level, wide enough to see the whole wall, f/5.6",
};

const SCENE: Record<Category, Record<ShotId, string>> = {
  miroirs: {
    packshot: "The mirror alone on a seamless warm cream backdrop (#efe9df), centred, generous margin all around. The glass reflects only a soft out-of-focus cream studio.",
    angle: "The mirror hung on a warm limewash wall, showing the depth of the frame and its soft shadow on the wall.",
    profile: "The mirror hung on a warm limewash wall seen almost from the side, frame thickness and wall gap visible.",
    macro: "Close-up of the edge: frame material, the bevel of the glass and the quality of the joint.",
    room: "A calm Moroccan-modern hallway: the mirror above a light oak console with a ceramic vase and a dried olive branch; the mirror fills about a third of the frame.",
    scale: "The mirror on a plaster wall next to a lounge chair, so its real size reads at a glance.",
  },
  neons: {
    packshot: "The LED neon sign switched on, on a seamless dark warm-grey backdrop, centred, realistic glow and soft light spill, clear acrylic backing visible.",
    angle: "The same sign switched on, three-quarter view on a dark tadelakt wall, showing the acrylic backing and its stand-off screws.",
    profile: "The sign seen from the side, showing the silicone tube depth and the acrylic backing off the wall.",
    macro: "Macro of the lit silicone tube and a mounting clip on the acrylic edge.",
    room: "A cosy café corner at dusk, the sign lit above a cedar bench with cushions, warm ambient light; the sign is the hero.",
    scale: "The lit sign above a sofa in a living room at evening, so its size reads against the furniture.",
  },
  bois: {
    packshot: "The wood piece alone, front view on a seamless warm cream backdrop (#efe9df), even light that shows the grain.",
    angle: "The piece installed on a wall, three-quarter view with low raking light from the left that shows the relief and shadows.",
    profile: "The piece seen from the side, thickness and fixing visible.",
    macro: "Macro of the wood grain, the cut edges and a joint, true wood colour.",
    room: "A calm living room with the piece on the wall behind a linen sofa, plants, warm afternoon light.",
    scale: "Wider view of the wall with the piece and a sofa, the whole installation visible.",
  },
  "papier-peint": {
    packshot: "A large flat sheet of the wallpaper, perfectly flat, evenly lit from above, pattern fully readable and undistorted.",
    angle: "A partially unrolled roll of the wallpaper standing on a light oak floor against a plain plaster wall.",
    profile: "The edge of the hung paper at a corner of the wall, showing the paper thickness and the matched seam.",
    macro: "Macro of the paper texture and the printed pattern edge.",
    room: "A whole wall covered with the wallpaper behind a simple console or bed, straight perspective, pattern at a realistic scale.",
    scale: "A wide room view with the papered wall and furniture for scale.",
  },
  tableaux: {
    packshot: "The artwork alone, straight-on on a seamless warm cream backdrop (#efe9df), no glare, colours exact.",
    angle: "The artwork hung on a warm white wall, three-quarter view showing the depth of the frame.",
    profile: "Side view showing the depth of the stretcher or frame.",
    macro: "Close-up with raking light on the paint texture, relief and gold leaf.",
    room: "A living room: the artwork above a cream sofa, correct scale, soft daylight.",
    scale: "The artwork on a wall next to a console and a lamp so its size reads.",
  },
  "sur-mesure": {
    packshot: "The piece alone, front view on a seamless warm cream backdrop (#efe9df).",
    angle: "Three-quarter view of the piece installed on a wall, showing depth and construction.",
    profile: "Side view showing thickness and fixing.",
    macro: "Close-up of the most characteristic cut detail and the material.",
    room: "The piece in use in a calm Moroccan-modern home.",
    scale: "Wider view with furniture so the size reads.",
  },
};

/** the smallest width each shot may have; a render batch must deliver at least twice this (ADR 0013) */
export const MIN: Record<ShotId, number> = { packshot: 1000, angle: 1000, profile: 900, macro: 900, room: 1000, scale: 1000 };

export function shotPrompt(job: PhotoJob, shot: ShotId, finish?: { id: string; desc: string }): string {
  const variant = finish ? ` Finish for this picture: ${finish.desc}; everything else identical to the reference.` : "";
  return `${KEEP} Product: ${job.product}.${variant} Shot: ${SCENE[job.category][shot]} Camera: ${LENS[shot]}. ${RECIPE}`;
}

/** Every picture for one product, packshot first, then the finish packshots, then the other shots. */
export function plan(job: PhotoJob, { optional = true }: { optional?: boolean } = {}): ShotSpec[] {
  const spec = (shot: ShotId, finish?: { id: string; desc: string }): ShotSpec => ({
    shot, finish: finish?.id, required: REQUIRED.includes(shot) && !finish, aspect: shot === "room" || shot === "scale" ? "16:9" : "4:5",
    minWidth: MIN[shot], prompt: shotPrompt(job, shot, finish),
  });
  const out: ShotSpec[] = [spec("packshot")];
  if (optional) for (const f of job.finishes ?? []) out.push(spec("packshot", f));
  for (const s of REQUIRED.slice(1)) out.push(spec(s));
  if (optional) for (const s of OPTIONAL) out.push(spec(s));
  return out;
}

/** The Storage path of one picture: `<slug>/<shot>[-<finish>].<ext>` (eng D8). */
export const storagePath = (slug: string, shot: ShotId, finish: string | undefined, ext: string) =>
  `${slug}/${shot}${finish ? `-${finish}` : ""}.${ext}`;

/** The home hero still (decision 8A): light in the right 40%, calm left for the words. */
export const HERO_PROMPT =
  "Wide 16:9 interior photograph, Moroccan-modern living room at dusk, warm and calm. On the RIGHT 40% of the frame: a handmade organic-shaped mirror with a thin brushed-brass frame, softly backlit with warm white LED, hung on a warm tadelakt plaster wall; below and beside it a small warm-white LED neon line glowing. The LEFT 60% of the frame is calm and darker: plain plaster wall in shadow, a low cedar bench, nothing busy, room for text. Single soft key light from the right (the mirror's glow), deep warm shadows, cinematic but true-to-life, 35 mm lens at eye level, f/4. No text, no logo, no people, no hands.";
