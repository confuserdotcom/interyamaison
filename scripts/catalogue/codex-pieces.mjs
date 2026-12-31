// Makes the catalogue's ambiance pictures of the new pieces with Codex (ChatGPT's image tool), in the look of the ones
// already on the site (CON-167). The drawing made by render-pieces.mjs gives the shape, two pictures of the shop give the
// style; the side, the close-up and the other colours are then made from the finished front view, so a piece stays itself.
//   node scripts/catalogue/codex-pieces.mjs <work folder> whole [slug ...]      the front views, to look at first
//   node scripts/catalogue/codex-pieces.mjs <work folder> rest [slug ...]       everything made from them
//   node scripts/catalogue/codex-pieces.mjs <work folder> save                  into public/catalog/pieces
// Needs `codex` signed in. <work folder>/shapes holds the drawings. A picture already in the folder is kept: delete it to
// make it again. Look at every picture before `save`: a generated one may add a door or bend a line.
import { execFile } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import { SETS } from "./mirror-sets.mjs";
import { BOUCLE, SHAPES } from "./mirror-shapes.mjs";

const run = promisify(execFile);
const [work, stage, ...only] = process.argv.slice(2);
if (!work || !["whole", "rest", "save"].includes(stage)) throw new Error("usage: codex-pieces.mjs <work folder> whole|rest|save [slug ...]");
const dir = resolve(work), out = join(dir, "out"), PIECES = "public/catalog/pieces";
mkdirSync(out, { recursive: true });

const LOOK = "photorealistic interior photograph, portrait 4:5, 1120 x 1400 px. Warm soft natural daylight, cream plaster walls, pale stone or light wood floor, a lived-in modern Moroccan home, natural wood grain, true materials, straight verticals, sharp focus. No text, no logo, no people, no watermark";
const STRIP = "its frame is one very thin flat strip, about 1 cm wide, hugging the edge of the glass";
const FRAMES = { silver: "brushed silver", black: "matte black" };
const WOODS = { walnut: "walnut, warm dark brown", oak: "light natural oak", black: "black-stained wood with visible grain" };
const but = (o, k) => Object.fromEntries(Object.entries(o).filter(([id]) => id !== k));
/** style: two pictures of the shop; colours: what the options change, each made from the front view */
const LIST = {
  "mur-tv-complet": { style: ["mur-tv-tasseaux", "mur-tv-niche"],
    whole: "a complete TV wall in a living room: one single panel of vertical light oak slats, 160 cm wide and 250 cm high, centred on a cream wall, with a warm LED halo all around its edge. A 55 inch black television is mounted in its middle. Above the television, one open rectangular niche 100 cm wide and 30 cm high, lit inside by a warm LED strip, with a few small ceramics. Below the television, one floating handleless oak drawer 100 cm wide and 22 cm high, a single front, with a soft warm light under it. Nothing else is fixed to the wall. In the foreground the corner of a cream sofa and a small round table",
    side: "from the left at about 35 degrees, showing how far the drawer and the panel stand off the wall and the light behind the panel", close: "close up on the lit niche and the oak slats around it", part: "all the wood: the slats, the niche and the drawer", colours: ["", but(WOODS, "oak")] },
  "entree-demi-lune-bois": { style: ["entree-demi-lune", "entree-lune"],
    whole: "a hallway wall: on the left, one panel of vertical walnut slats, 100 cm wide, floor to ceiling. Against its right edge, a half-moon mirror 120 cm high: its flat side is vertical and touches the slats exactly, as if the wood had cut a round mirror clean in two; its round side points right, on the cream wall. A warm LED glows behind the round side. The mirror has no frame. Beside it on the floor a tall cream vase with an olive branch",
    side: "from the right at about 35 degrees, showing the thickness of the slats and the light behind the mirror", close: "close up on the line where the slats meet the flat side of the mirror, near its top", part: "the slats", colours: ["", but(WOODS, "walnut")] },
  "tiroir-suspendu": { style: ["entree-demi-lune", "entree-lune"],
    whole: "one single wall-hung drawer 100 cm wide, 22 cm high and 30 cm deep, light sonoma oak, handleless with a thin groove along the top edge, one front only with no split in the middle. It floats on a plain cream wall about 60 cm from the floor, nothing under it. On top a small white handmade bowl and a textured cream vase with an olive branch",
    side: "from the left at about 35 degrees, the drawer pulled open by a third, showing its depth and the inside", close: "close up on the front corner of the drawer: the groove, the edge and the grain", part: "the whole drawer", colours: ["", { barreau: "very dark brown wood, close to wenge, with visible grain", white: "matte white", black: "matte black" }] },
  "niche-murale": { style: ["mur-tv-niche", "entree-lune"],
    whole: "one single open wall niche standing upright on a cream wall: a plain open box in light sonoma oak, 30 cm wide, 100 cm high and 30 cm deep, with two inner shelves making three equal compartments. No light inside, no door, no glass. A few small ceramics, a book and a little plant in it. Nothing else on the wall; the edge of a cream armchair below",
    side: "from the left at about 35 degrees, showing its 30 cm of depth", close: "close up on one compartment, its front edge and the corner joint", part: "the whole niche", colours: ["", { barreau: "very dark brown wood, close to wenge, with visible grain", white: "matte white", black: "matte black" }], lit: true },
  "vitre-niche": { style: ["mur-tv-niche", "entree-lune"],
    whole: "one single wall niche standing upright on a cream wall: a plain box in light sonoma oak, 30 cm wide, 100 cm high and 30 cm deep, with two inner shelves, lit inside by a soft warm LED, its whole front closed by one frameless sheet of clear glass, flush with the wood, with a soft diagonal reflection that makes the glass plain to see. Inside, a brass teapot, small ceramics and a perfume bottle. No handle, no hinge",
    side: "from the left at about 35 degrees, with the reflection of the room on the glass", close: "close up on the polished edge of the glass at a corner of the niche" },
  "miroir-duo": { style: ["miroir-organique-laiton-brass", "entree-lune"],
    whole: `two identical tall capsule mirrors (straight sides, fully rounded ends), each 40 cm wide and 120 cm high, hung side by side at the same height with 10 cm between them, above a slim walnut console in a hallway. Each is gold: ${STRIP}. On the console a bowl and a terracotta vase with an olive branch`,
    side: "from the left at about 35 degrees", close: "close up on the rounded top of one mirror and its gold strip, the second one blurred behind", part: "the thin frame of both mirrors", colours: ["", FRAMES] },
  "miroir-trio": { style: ["miroir-organique-laiton-brass", "bardage-mural"],
    whole: `three identical tall rectangular mirrors with square corners, each 30 cm wide and 120 cm high, hung in a row at the same height with equal gaps of 10 cm, above a cream sofa with terracotta cushions. Each is gold: ${STRIP}. A round walnut coffee table in front`,
    side: "from the left at about 35 degrees", close: "close up on the top corners of two neighbouring mirrors and their gold strips", part: "the thin frame of the three mirrors", colours: ["", FRAMES] },
  "miroir-vagues-jumelles": { style: ["miroir-ondule-sur-pied-brass", "miroir-organique-laiton-brass"],
    whole: `a pair of mirrors that complete each other, each about 40 cm wide and 120 cm high, exactly in the shape of the drawing: together they make one tall rounded rectangle, split from top to bottom by a single S-shaped wave. The wave of the left mirror fits the hollow of the right one, with an even gap of about 3 cm all along. The outer sides are straight with rounded corners. Both are gold: ${STRIP}. They hang on a cream wall above a low cream bench`,
    side: "from the left at about 35 degrees", close: "close up on the middle of the wave, where the two gold edges follow each other", part: "the thin frame of both mirrors", colours: ["", FRAMES] },
  "miroir-sur-support": { style: ["miroir-ondule-sur-pied-brass", "miroir-organique-laiton-brass"],
    whole: `a full-length arch mirror, 80 cm wide and 180 cm high (straight sides, half-round top), standing by itself on the floor of a bedroom, away from the wall, leaning back slightly on a simple slim metal support behind it whose two feet show at the bottom. It is gold: ${STRIP}. Beside it a Berber rug and a potted plant`,
    side: "from the side at about 50 degrees, showing the slim folding support behind that holds it up", close: "close up on the round top and its gold strip", part: "the thin frame and the support", colours: ["", FRAMES] },
};

// the pairs, trios and larger sets. They must pass for a photo of a finished job in a client's home, so the prompt asks for
// what a render lacks; the site still says "ambiance picture" under each one, because no client owns these rooms.
const REAL = "It must look like a real photograph taken with a good camera in a real, lived-in Moroccan home, never like a 3D render or an advert: a camera held at eye level, true depth, light from one window with soft uneven shadows, plaster and stone with small irregularities, fabric with real creases, a few everyday objects, a hint of lens grain. The mirrors reflect a believable version of the room in front of them, each from its own place, without the photographer";
const GLOW = "a warm white LED strip hidden behind every mirror makes an even soft halo on the wall all around each one";
for (const [slug, m] of Object.entries(SETS)) LIST[slug] = {
  style: m.style, second: m.second, set: true, lit: !m.lit, light: m.lit,
  whole: `${m.what}. ${m.lit ? `The glass has a bare polished edge, no frame; ${GLOW}` : `Each mirror is gold: ${STRIP}`}. They hang ${m.where}. Exactly ${m.paths.length} mirrors, in exactly the shapes, sizes and places of the drawing. ${REAL}`,
  side: "from the left at about 35 degrees, showing how far the mirrors stand off the wall", close: `close up on ${m.part}`,
  part: "the thin frame of every mirror", colours: ["", m.lit ? {} : FRAMES],
};
// the sets that came first get the same second room and LED view
for (const [slug, second] of [["miroir-duo", "a bathroom above a double basin"], ["miroir-trio", "a dining room above a walnut sideboard"], ["miroir-vagues-jumelles", "an entrance hall above a console"]]) Object.assign(LIST[slug], { second, set: true, lit: true });

// The owner asked for some pictures a client could have taken (2026-12-30): one snapshot per piece, in an ordinary home. It
// is still a generated picture and says so on the site; it is never presented as a client's photo.
const PHONE = "It must look like a quick snapshot taken by hand with an iPhone by an ordinary person, not by a photographer: held a little tilted and not quite centred, slightly wide lens, deep focus, plain mixed indoor light, mild noise in the shadows, highlights a little blown, nothing styled, a few everyday things left where they were. No phone, no person and no reflection of the photographer anywhere. No text except what the product itself carries, no watermark. Portrait 4:5, 1120 x 1400 px";
for (const [slug, m] of Object.entries(SHAPES)) LIST[slug] = {
  style: m.style, whole: `${m.whole}. ${REAL}`, close: `close up on ${m.close}`, phone: m.phone, light: m.light, one: !m.edged, set: m.edged, fabric: m.fabric, lit: m.fabric || m.led,
  part: m.fabric ? "the bouclé fabric of the frame" : "the thin frame of both mirrors", colours: ["", m.fabric ? BOUCLE : m.edged ? FRAMES : {}],
};

/** one picture: Codex is given the pictures in order and writes out.png in a folder of its own */
async function make(name, images, ask) {
  const file = join(out, `${name}.png`);
  if (existsSync(file)) return;
  const box = join(dir, "box", name);
  mkdirSync(box, { recursive: true });
  images.forEach((from, i) => copyFileSync(from, join(box, `image-${i + 1}${from.slice(-4)}`)));
  const refs = images.map((from, i) => `image-${i + 1}${from.slice(-4)}`).join(",");
  const words = `Use your built-in image generation tool (never code, never SVG, never a filter script) to make ONE picture and save it in the current folder as out.png. ${ask}`;
  const p = run("codex", ["exec", "--skip-git-repo-check", "-s", "workspace-write", "-C", box, "-i", refs, "--color", "never", words], { timeout: 420_000, maxBuffer: 1e8 });
  p.child.stdin.end();
  try {
    await p;
    const m = await sharp(join(box, "out.png")).metadata();
    if (Math.abs(m.height / m.width - 1.25) > 0.15) throw new Error(`${m.width} x ${m.height} is too far from 4:5`);
    copyFileSync(join(box, "out.png"), file);
    console.log("made", name);
  } catch (e) {
    const why = `${e.message}${e.stdout ?? ""}${e.stderr ?? ""}`;
    // out of ChatGPT quota: every other try would fail too, and count
    if (/usage[ _]limit|limit has been reached|out of credits/i.test(why)) { jobs.length = 0; console.log("LIMIT", name, /resets_at\D+(\d+)/.exec(why)?.[1] ?? ""); } else console.log("FAILED", name, String(e.message).slice(-300));
  }
}

const picked = Object.entries(LIST).filter(([slug]) => !only.length || only.includes(slug)), jobs = [];
const shop = (n) => join(PIECES, `${n}.jpg`), front = (slug) => join(out, `${slug}.png`);
const same = "Keep the same room, the same camera, the same framing, the same objects and the same light, to the pixel where you can. Change nothing else.";
for (const [slug, p] of picked) {
  if (stage === "whole") jobs.push([slug, [...p.style.map(shop), join(dir, "shapes", `${slug}.jpg`)], `Images 1 and 2 are pictures of our shop: match their photographic look, light, colour grading and kind of home, not their products. Image 3 is only a drawing: take from it the product's exact shape and proportions, not its flat look. Subject, seen from the front: ${p.whole}. A ${LOOK}.`]);
  if (stage !== "rest" || !existsSync(front(slug))) continue;
  const from = `Image 1 is our finished front view of a product. Make another photograph of the very same product in the very same room: same shape, size, material, colour, objects and light.`;
  if (p.phone) jobs.push([`${slug}-photo`, [front(slug)], `Image 1 is our finished front view of a product. Show the very same product (same shape, size, material, colour${p.light ? ", light and logo if it has one" : ""}) after delivery, in another place: ${p.phone}. ${PHONE}.`]);
  if (!p.phone) jobs.push([`${slug}-cote`, [front(slug)], `${from} This one is taken ${p.side}. A ${LOOK}.`]);
  jobs.push([`${slug}-detail`, [front(slug)], `${from} This one is a ${p.close}, with a shallow depth of field. A ${LOOK}.`]);
  for (const [id, words] of Object.entries(p.colours?.[1] ?? {})) jobs.push([`${slug}-${id}`, [front(slug)], `Edit image 1: change only the colour of ${p.part} to ${words}. ${same}`]);
  if (p.second) jobs.push([`${slug}-piece`, [front(slug)], `Image 1 is our finished front view of a product: a set of mirrors. Photograph the very same set (same number, same shapes, same sizes, same gaps, same edge${p.light ? ", same light behind" : ""}) hung in another home: ${p.second}. ${REAL}. A ${LOOK}.`]);
  if (p.light) jobs.push([`${slug}-neutral`, [front(slug)], `Edit image 1: change only the colour of the LED light behind the ${p.one ? "mirror" : "mirrors"}, from warm white to a clean neutral white (4000 K). ${same}`]);
  // the same piece with its LED on
  if (p.lit) jobs.push([`${slug}-led`, [front(slug)], `Edit image 1: ${p.set ? GLOW : p.one ? `a warm white LED strip hidden behind the ${p.fabric ? "padded frame" : "glass"} now makes a soft even halo on the wall all around it` : "a warm LED strip hidden along the inside of the niche is now switched on and lights every compartment with a soft even glow"}. ${same}`]);
}
if (stage === "save") {
  for (const f of readdirSync(out).filter((x) => x.endsWith(".png"))) {
    await sharp(join(out, f)).resize(1120, 1400, { fit: "cover" }).jpeg({ quality: 84, mozjpeg: true }).toFile(join(PIECES, f.replace(".png", ".jpg")));
  }
}
// four at a time
await Promise.all(Array.from({ length: 4 }, async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await make(...j); }));
