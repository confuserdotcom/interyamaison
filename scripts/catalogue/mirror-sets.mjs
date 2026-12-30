// The pairs, trios and larger sets of mirrors (CON-167): the outline of each mirror to scale, in centimetres, and the room
// it is pictured in. codex-pieces.mjs draws the outlines and gives them to Codex with two pictures of the shop, so the
// shapes are the atelier's and not the machine's. The designs are ours: no picture or name comes from another shop.
//   node scripts/catalogue/mirror-sets.mjs <folder>      writes the drawings, 1120 x 1400
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const n = (v) => Math.round(v * 100) / 100;
const box = (x, y, w, h, r) => `M${n(x + r)} ${n(y)}H${n(x + w - r)}A${r} ${r} 0 0 1 ${n(x + w)} ${n(y + r)}V${n(y + h - r)}A${r} ${r} 0 0 1 ${n(x + w - r)} ${n(y + h)}H${n(x + r)}A${r} ${r} 0 0 1 ${n(x)} ${n(y + h - r)}V${n(y + r)}A${r} ${r} 0 0 1 ${n(x + r)} ${n(y)}Z`;
const oval = (cx, cy, rx, ry = rx) => `M${n(cx - rx)} ${cy}A${rx} ${ry} 0 0 1 ${n(cx + rx)} ${cy}A${rx} ${ry} 0 0 1 ${n(cx - rx)} ${cy}Z`;
const arch = (x, y, w, h) => `M${x} ${y + h}V${y + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2}V${y + h}Z`;
/** a soft closed curve through points given round a centre: [angle in degrees, distance in cm] */
const pebble = (cx, cy, pts) => {
  const p = pts.map(([a, d]) => [cx + d * Math.cos((a * Math.PI) / 180), cy + d * Math.sin((a * Math.PI) / 180)]), at = (i) => p[(i + p.length) % p.length];
  return `M${n(p[0][0])} ${n(p[0][1])}${p.map((q, i) => { const a = at(i - 1), b = at(i + 1), c = at(i + 2); return `C${n(q[0] + (b[0] - a[0]) / 6)} ${n(q[1] + (b[1] - a[1]) / 6)} ${n(b[0] - (c[0] - q[0]) / 6)} ${n(b[1] - (c[1] - q[1]) / 6)} ${n(b[0])} ${n(b[1])}`; }).join("")}Z`;
};
/** a vertical wave at x, top to bottom or back up */
const wave = (x, y, h, sway, up) => {
  const pts = Array.from({ length: 41 }, (_, i) => [x + sway * Math.sin((i / 40) * Math.PI * 2), y + (h * i) / 40]);
  return (up ? pts.reverse() : pts).map(([a, b]) => `L${n(a)} ${n(b)}`).join("");
};
/** a tall rounded panel cut into three by two waves that follow each other */
const tide = () => {
  const x = 45, y = 30, w = 110, h = 120, c = 10, g = 1.5, a = x + w / 3, b = x + (2 * w) / 3, s = 7;
  return [
    `M${a - g} ${y}${wave(a - g, y, h, s)}L${x + c} ${y + h}A${c} ${c} 0 0 1 ${x} ${y + h - c}V${y + c}A${c} ${c} 0 0 1 ${x + c} ${y}Z`,
    `M${a + g} ${y}L${b - g} ${y}${wave(b - g, y, h, s)}L${a + g} ${y + h}${wave(a + g, y, h, s, true)}Z`,
    `M${b + g} ${y}L${x + w - c} ${y}A${c} ${c} 0 0 1 ${x + w} ${y + c}V${y + h - c}A${c} ${c} 0 0 1 ${x + w - c} ${y + h}L${b + g} ${y + h}${wave(b + g, y, h, s, true)}Z`,
  ];
};
/** a round mirror with a round bite, and the smaller round mirror that sits in the bite */
const eclipse = () => {
  const [X, Y, R, x, y, r, g] = [88, 85, 45, 128, 112, 25, 3], q = r + g, d = Math.hypot(x - X, y - Y), a = (R * R - q * q + d * d) / (2 * d), k = Math.sqrt(R * R - a * a);
  const mx = X + (a * (x - X)) / d, my = Y + (a * (y - Y)) / d, ox = (k * (y - Y)) / d, oy = (k * (x - X)) / d;
  return [`M${n(mx + ox)} ${n(my - oy)}A${R} ${R} 0 1 0 ${n(mx - ox)} ${n(my + oy)}A${q} ${q} 0 0 1 ${n(mx + ox)} ${n(my - oy)}Z`, oval(x, y, r)];
};
/** a circle cut into four equal quarters, 3 cm apart */
const quarters = () => [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([sx, sy]) => { const x = 100 + 1.5 * sx, y = 92 + 1.5 * sy, r = 58; return `M${x} ${y}V${y + r * sy}A${r} ${r} 0 0 ${sx * sy < 0 ? 1 : 0} ${x + r * sx} ${y}Z`; });

/** a pebble as an egg-shaped oval, half its width and height in cm, leaning by some degrees; `egg` makes one end fuller */
const stone = (cx, cy, rx, ry, lean, egg = 0.16) => pebble(cx, cy, Array.from({ length: 12 }, (_, i) => {
  const t = (i / 12) * Math.PI * 2, x = rx * Math.cos(t) * (1 + egg * Math.sin(t)) + rx * 0.1 * Math.cos(2 * t), y = ry * Math.sin(t);
  return [(Math.atan2(y, x) * 180) / Math.PI + lean, Math.hypot(x, y)];
}));

const BASINS = "above a long pale stone vanity with two round basins and brass wall taps, in a calm bathroom";
/** 1 cm is 5.6 px: the drawing shows 200 x 250 cm of wall. lit: sold with its light, without a strip round it */
export const SETS = {
  "miroir-duo-arches": { lit: true, style: ["miroir-capsule-led", "miroir-nuage-led"], paths: [arch(33, 40, 60, 100), arch(107, 40, 60, 100)],
    what: "two identical arch mirrors (flat bottom, straight sides, half-round top), each 60 cm wide and 100 cm high, side by side", where: BASINS, second: "a hotel powder room with deep green zellige tiles", part: "the round top of one arch" },
  "miroir-duo-ovales": { lit: true, style: ["miroir-rectangle-led", "miroir-nuage-led"], paths: [oval(64, 86, 25, 40), oval(136, 86, 25, 40)],
    what: "two identical upright oval mirrors, each 50 cm wide and 80 cm high, side by side", where: BASINS, second: "a small guest bathroom with sand tadelakt walls and a wooden vanity", part: "the curve of one oval" },
  "miroir-duo-rectangles": { lit: true, style: ["miroir-rectangle-led", "miroir-goutte-led"], paths: [box(34, 42, 60, 90, 6), box(106, 42, 60, 90, 6)],
    what: "two identical upright rectangular mirrors with softly rounded corners, each 60 cm wide and 90 cm high, side by side", where: BASINS, second: "a master bathroom with a walnut double vanity and travertine walls", part: "one rounded corner" },
  "miroir-duo-galets": { lit: true, style: ["miroir-goutte-led", "miroir-nuage-led"], paths: [stone(68, 84, 30, 45, 8), stone(135, 97, 24, 33, -14, -0.16)],
    what: "two pebble-shaped mirrors with soft irregular curves, a large one about 60 cm wide and 90 cm high on the left and a smaller one about 50 cm wide and 65 cm high on the right, a little lower", where: "above a pale stone basin on a wooden shelf, in a calm bathroom", second: "an entrance hall with a walnut console", part: "the gap between the two pebbles" },
  "miroir-trio-ronds": { lit: true, style: ["miroir-rond-led-warm", "bardage-mural"], paths: [oval(62, 72, 40), oval(135, 104, 28), oval(166, 154, 18)],
    what: "three round mirrors of 80, 56 and 36 cm, falling in a diagonal line from the large one at the top left to the small one at the bottom right", where: "on a cream wall beside a low cream armchair and a tall vase", second: "a bedroom, above a low walnut chest of drawers", part: "the two smaller circles" },
  "miroir-duo-eclipse": { style: ["miroir-organique-laiton-brass", "entree-lune"], paths: eclipse(),
    what: "a pair that fit each other: a large round mirror of 90 cm with a round bite cut out of its lower right side, and a small full round mirror of 50 cm sitting in that bite, with an even gap of 3 cm between them", where: "above a slim walnut console in a hallway", second: "a living room, above a cream sofa", part: "the gap where the small circle sits in the large one" },
  "miroir-duo-demi-lunes": { style: ["miroir-organique-laiton-brass", "entree-demi-lune"], paths: ["M98.5 30A50 50 0 0 0 98.5 130Z", "M101.5 60A50 50 0 0 1 101.5 160Z"],
    what: "two half-moon mirrors, each 50 cm wide and 100 cm high, flat side against flat side with a 3 cm vertical gap, the right one slid 30 cm lower than the left one, like a circle cut in two and shifted", where: "above a low bench in an entrance", second: "a bedroom, beside the bed", part: "the vertical gap where the two flat sides meet" },
  "miroir-trio-arches": { style: ["miroir-organique-laiton-brass", "bardage-mural"], paths: [arch(26, 52, 40, 120), arch(75, 22, 50, 150), arch(134, 52, 40, 120)],
    what: "three arch mirrors with flat bottoms on the same line: the middle one 50 cm wide and 150 cm high, the two at its sides 40 cm wide and 120 cm high, like a Moorish triptych", where: "above a low walnut sideboard in a living room", second: "a riad dining room behind a wooden table", part: "the round tops of two neighbouring arches" },
  "miroir-trio-galets": { style: ["miroir-organique-laiton-brass", "mur-tv-tasseaux"], paths: [stone(47, 82, 27, 42, 10), stone(104, 96, 21, 32, -12, -0.16), stone(156, 78, 25, 33, 24)],
    what: "three pebble-shaped mirrors with soft irregular curves, each one different, about 55 x 85 cm, 42 x 65 cm and 50 x 65 cm, hung close together like stepping stones", where: "above a cream sofa with terracotta cushions", second: "a wide hallway above a slim console", part: "the place where two pebbles come close" },
  "miroir-trio-vagues": { style: ["miroir-ondule-sur-pied-brass", "miroir-organique-laiton-brass"], paths: tide(),
    what: "one rounded rectangle 110 cm wide and 120 cm high cut from top to bottom into three mirrors by two parallel S-shaped waves, with even gaps of 3 cm, so the three mirrors follow each other", where: "above a low walnut sideboard in a living room", second: "a bedroom, above the headboard", part: "one of the two waves, where two mirrors follow each other" },
  "miroir-trio-capsules": { style: ["miroir-organique-laiton-brass", "entree-lune"], paths: [box(43, 24, 30, 120, 15), box(85, 44, 30, 120, 15), box(127, 64, 30, 120, 15)],
    what: "three identical slim capsule mirrors (straight sides, fully rounded ends), each 30 cm wide and 120 cm high, side by side, each one hung 20 cm lower than the one on its left, like steps", where: "on a cream wall in a bright entrance, a tall vase on the floor beside them", second: "a staircase wall following the steps", part: "the rounded tops of two neighbouring capsules" },
  "miroir-quatuor-rosace": { style: ["miroir-organique-laiton-brass", "bardage-mural"], paths: quarters(),
    what: "a circle of 120 cm cut into four equal quarter-circle mirrors, with an even cross-shaped gap of 3 cm between them", where: "above a cream sofa with terracotta cushions", second: "a dining room above a walnut sideboard", part: "the centre, where the four corners meet" },
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2];
  if (!out) throw new Error("usage: mirror-sets.mjs <folder>");
  mkdirSync(out, { recursive: true });
  for (const [slug, s] of Object.entries(SETS)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="1400" viewBox="0 0 200 250"><rect width="200" height="250" fill="#e6dccb"/><rect y="225" width="200" height="25" fill="#cdbfa9"/>${s.paths.map((d) => `<path d="${d}" fill="#aebabd" stroke="${s.lit ? "#ffcf80" : "#a8865a"}" stroke-width="${s.lit ? 2 : 1}"/>`).join("")}</svg>`;
    await sharp(Buffer.from(svg)).jpeg({ quality: 92 }).toFile(join(out, `${slug}.jpg`));
  }
}
