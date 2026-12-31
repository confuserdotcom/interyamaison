// The mirrors the owner asked for on 2026-12-30 (CON-167): bouclé frames, salon mirrors with a logo, and cut shapes. Each
// outline is to scale, in centimetres, for codex-pieces.mjs. The outlines are ours: the pictures the owner sent showed the
// kind of piece, and none of them is copied. The bear shapes are plain bears on purpose, never a character someone owns.
//   node scripts/catalogue/mirror-shapes.mjs <folder>      writes the drawings, 1120 x 1400
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const n = (v) => Math.round(v * 100) / 100;
const line = (pts) => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;
const box = (x, y, w, h, r) => `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
const oval = (cx, cy, rx, ry = rx) => `M${cx - rx} ${cy}A${rx} ${ry} 0 0 1 ${cx + rx} ${cy}A${rx} ${ry} 0 0 1 ${cx - rx} ${cy}Z`;
/** an upright capsule whose edge goes in and out `waves` times, `amp` cm each way */
const ripple = (cx, y, w, h, amp, waves) => {
  const r = w / 2, side = h - w, total = 2 * side + 2 * Math.PI * r;
  return line(Array.from({ length: 240 }, (_, i) => {
    let s = (i / 240) * total;
    const k = amp * Math.cos((i / 240) * Math.PI * 2 * waves);
    if (s < side) return [cx + r + k, y + r + s];
    if ((s -= side) < Math.PI * r) { const a = s / r; return [cx + (r + k) * Math.cos(a), y + h - r + (r + k) * Math.sin(a)]; }
    if ((s -= Math.PI * r) < side) return [cx - r - k, y + h - r - s];
    const a = Math.PI + (s - side) / r; return [cx + (r + k) * Math.cos(a), y + r + (r + k) * Math.sin(a)];
  }));
};

export const BOUCLE = { rose: "powder pink", black: "black", brown: "warm chocolate brown", white: "pure bright white" };
const FABRIC = "the wide soft frame is padded and covered in off-white bouclé fabric with small tight wool loops, about 10 cm wide and 6 cm thick";
const LEANS = "It is a full-length mirror that stands on the floor and leans slightly against the wall";
const LOGO = "A simple invented salon logo, a small line-drawn comb and scissors with the single word SALON under it, is etched in frosted white in the top of the glass and glows softly";
const HALO = "a warm white LED strip hidden behind the glass makes an even soft halo on the wall all around it";
const BARE = "The glass has a bare polished edge, no frame";
/** paths: the glass; frame: the fabric round it, drawn first. phone: where the snapshot is taken. colours: what the options change. light: sold lit; led: its light is an extra */
export const SHAPES = {
  "miroir-boucle-vague": { style: ["miroir-ondule-sur-pied-brass", "bardage-mural"], frame: [ripple(100, 34, 74, 184, 4, 14)], paths: [ripple(100, 46, 50, 160, 3.4, 14)],
    whole: `a tall mirror about 80 cm wide and 190 cm high with a rounded top and bottom: ${FABRIC}, and both its outer and inner edges go in and out in soft regular waves all the way round. ${LEANS} of a bright bedroom, beside a linen armchair`,
    phone: "a teenager's or young woman's bedroom with an unmade bed edge, a rug and a chair with a cardigan", close: "one wave of the frame, showing the loops of the bouclé against the glass", fabric: true },
  "miroir-boucle-galet": { style: ["miroir-organique-laiton-brass", "bardage-mural"], frame: [oval(100, 124, 40, 92)], paths: [oval(100, 124, 29, 80)],
    whole: `a tall egg-soft oval mirror about 80 cm wide and 180 cm high, slightly fuller at the bottom: ${FABRIC}. ${LEANS} of a calm living room, beside a cream sofa`,
    phone: "a small flat's living room with a sofa, a tea glass on a low table and a floor lamp", close: "the rounded top of the frame, showing the loops of the bouclé against the glass", fabric: true },
  "miroir-boucle-rectangle": { style: ["miroir-ondule-sur-pied-brass", "miroir-organique-laiton-brass"], frame: [box(60, 36, 80, 184, 16)], paths: ["M82 52C100 46 124 52 127 74C130 96 120 112 122 134C124 156 130 172 126 190C122 206 96 208 82 204C70 200 76 176 78 156C80 136 70 122 72 100C73 82 66 58 82 52Z"],
    whole: `a tall mirror about 80 cm wide and 180 cm high: the outside is a rectangle with well-rounded corners, the glass inside is a free flowing shape, narrower in places, so the padded frame is wider here and thinner there. ${FABRIC.replace("about 10 cm wide", "7 to 20 cm wide")}. ${LEANS} of a dressing room, beside a low upholstered stool`,
    phone: "a hallway with shoes by the door and a coat on a hook", close: "the place where the frame is widest, showing the loops of the bouclé against the curve of the glass", fabric: true },
  "miroir-logo-capsule": { style: ["miroir-salon-logo", "miroir-capsule-led"], light: true, paths: [box(65, 30, 70, 160, 35)],
    whole: `an upright capsule mirror 70 cm wide and 160 cm high on the wall of a small modern hair salon, in front of a black styling chair and a slim shelf with combs and bottles. ${BARE}; ${HALO}. A thin frosted band follows the edge of the glass a few centimetres inside it and glows white. ${LOGO}`,
    phone: "a real neighbourhood hair salon in use: chair, trolley, hairdryer on its hook, towels", close: "the etched logo and the glowing frosted band at the top of the glass" },
  "miroir-logo-rectangle": { style: ["miroir-salon-logo", "miroir-rectangle-led"], light: true, paths: [box(55, 28, 90, 180, 8)],
    whole: `a large upright rectangular mirror 90 cm wide and 180 cm high with softly rounded corners on the wall of a beauty salon with sand-coloured walls, beside a velvet chair and a small counter. ${BARE}; ${HALO}. ${LOGO}`,
    phone: "a real small beauty salon in use: a make-up table, a ring of brushes, a chair, a cardboard box in a corner", close: "the etched logo in the top of the glass" },
  "miroir-visage-led": { style: ["miroir-goutte-led", "miroir-nuage-led"], light: true, paths: ["M136 25C98 20 72 44 72 78C72 90 68 97 60 110C57 115 60 118 67 119C65 123 63 127 66 130C69 131 69 133 66 135C65 139 69 142 72 143C69 150 72 160 86 161C97 161 102 166 102 176V188H131A5 5 0 0 0 136 183Z"],
    whole: `a wall mirror cut in the shape of a person's face in profile, 75 cm wide and 160 cm high, exactly as in the drawing: the straight side is on the right, the forehead, nose, lips and chin look to the left. ${BARE}; ${HALO}. It hangs on a clay-coloured wall beside a small walnut side table with dried flowers`,
    phone: "a hair salon's waiting corner with a chair and a water bottle", close: "the nose and lips of the profile and the halo behind them" },
  "miroir-ourson-led": { style: ["miroir-nuage-led", "miroir-capsule-led"], light: true, paths: [oval(74, 48, 14), oval(126, 48, 14), oval(100, 70, 38, 34), oval(100, 130, 40, 46), oval(62, 118, 13, 20), oval(138, 118, 13, 20), oval(78, 176, 19, 20), oval(122, 176, 19, 20)],
    whole: `a wall mirror cut in the simple outline of a standing teddy bear seen from the front, 90 cm wide and 160 cm high, one single piece of glass exactly as in the drawing: two small round ears, a round head, a round belly, short arms and two feet. No face is drawn on it. ${BARE}; ${HALO}. It hangs in a child's bedroom beside a small wooden bed`,
    phone: "a child's real bedroom with toys on the floor and a duvet not quite straight", close: "one ear and the halo behind it" },
  "miroir-panda-led": { style: ["miroir-nuage-led", "miroir-rond-led-warm"], light: true, paths: [oval(67, 70, 13), oval(133, 70, 13), oval(100, 102, 50, 40)],
    whole: `a wall mirror cut in the simple outline of a panda's head, 100 cm wide and 95 cm high, one single piece of glass exactly as in the drawing: a head clearly wider than it is high, like a cushion, and two very small half-round ears that only just rise above it, each about a fifth of the head's width. The ears must stay as small and as low as in the drawing: a real panda, never a cartoon mouse. No face is drawn on it. ${BARE}; ${HALO}. It hangs above a white basin on a wooden vanity in a family bathroom`,
    phone: "a real family bathroom with toothbrushes in a glass, a towel and a child's step stool", close: "one ear and the halo behind it on the tiles" },
  "miroir-sonboula": { led: true, style: ["miroir-ondule-sur-pied-brass", "miroir-organique-laiton-brass"], paths: ["M95 28C110 24 128 40 134 62C138 84 128 100 132 122C138 150 134 178 122 196C108 204 84 204 72 198C60 186 74 164 68 142C62 122 56 108 66 88C76 70 74 36 95 28Z"],
    whole: `a tall free-form mirror 80 cm wide and 180 cm high, exactly the shape of the drawing, long soft curves that never repeat, like an ear of wheat in the wind. ${BARE}. It stands on the floor and leans against a lime-washed wall, beside an olive tree in a terracotta pot`,
    phone: "the entrance of a family home with a console, keys in a bowl and a pair of slippers", close: "the polished edge of the glass along one curve" },
  "miroir-grande-arche": { led: true, style: ["entree-lune", "miroir-sur-support"], paths: ["M55 215V80A45 45 0 0 1 145 80V215Z"],
    whole: `a very large arch mirror 90 cm wide and 180 cm high (flat bottom, straight sides, half-round top). ${BARE}. It stands on the floor and leans against a white panelled wall in a living room, with two pale poufs in front`,
    phone: "a real living room with a Moroccan sedari sofa, a tray of tea and a television remote", close: "the polished edge of the round top" },
  "miroir-duo-facettes": { style: ["miroir-organique-laiton-brass", "mur-tv-tasseaux"], edged: true, led: true, paths: ["M36 78L76 48L96 66L88 118L54 128Z", "M112 42L142 34L175 66L160 126L122 140L102 120Z"],
    whole: "a pair of angular mirrors like two cut stones, side by side and nearly touching: a five-sided one about 60 x 80 cm on the left and a six-sided one about 75 x 105 cm on the right, all sides straight, corners barely softened, exactly as in the drawing. Each is gold: its frame is one very thin flat strip, about 1 cm wide, hugging the edge of the glass. They hang above a cognac leather sofa",
    phone: "a real living room with a creased sofa, a blanket and a charging cable", close: "the place where the two mirrors come close" },
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2];
  if (!out) throw new Error("usage: mirror-shapes.mjs <folder>");
  mkdirSync(out, { recursive: true });
  for (const [slug, s] of Object.entries(SHAPES)) {
    const edge = s.light ? "#ffcf80" : "#a8865a", each = (list, a) => list.map((d) => `<path d="${d}" ${a}/>`).join("");
    // the outline first and the glass over it, so shapes that overlap read as one piece
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="1400" viewBox="0 0 200 250"><rect width="200" height="250" fill="#e6dccb"/><rect y="220" width="200" height="30" fill="#cdbfa9"/>${each(s.frame ?? [], 'fill="#f7f3ea" stroke="#b9ae9c" stroke-width="1"')}${each(s.paths, `stroke="${edge}" stroke-width="3" fill="none"`)}${each(s.paths, 'fill="#aebabd"')}</svg>`;
    await sharp(Buffer.from(svg)).jpeg({ quality: 92 }).toFile(join(out, `${slug}.jpg`));
  }
}
