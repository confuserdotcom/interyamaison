// The photo jobs: one per seed product (kept in sync with SEED_PRODUCTS by lib/ai/shotPlan.test.ts).
// `ref` is the reference photo the packshot is made from; finishes become extra packshots.
const frames = [
  { id: "brass", desc: "a brushed brass frame" },
  { id: "oak", desc: "a light oak wood frame" },
  { id: "walnut", desc: "a dark walnut wood frame" },
  { id: "black", desc: "a matt black metal frame" },
];
const neon = [
  { id: "warm", desc: "the neon tube glowing warm white (2700 K)" },
  { id: "pink", desc: "the neon tube glowing pink" },
  { id: "blue", desc: "the neon tube glowing ice blue" },
];

/** @type {import("../../lib/ai/shotPlan.ts").PhotoJob[]} */
export const JOBS = [
  { slug: "miroir-organique-laiton", category: "miroirs", ref: "photos/organique-laiton.jpg", finishes: frames,
    product: "an organic pebble-shaped wall mirror, about 60 x 80 cm, 5 mm bevelled glass, thin brushed brass frame" },
  { slug: "miroir-rond-led", category: "miroirs", ref: "photos/bain-rond-led.jpg",
    product: "a round frameless bathroom mirror, about 80 cm diameter, with a warm white LED halo glowing behind the glass on the wall" },
  { slug: "miroir-capsule-led", category: "miroirs", ref: "photos/bain-capsule-led.jpg",
    product: "a tall capsule-shaped frameless mirror with rounded ends, about 50 x 100 cm, warm white LED backlight glowing behind it" },
  { slug: "miroir-ondule-sur-pied", category: "miroirs", ref: "photos/ondule-sur-pied.jpg", finishes: frames,
    product: "a tall free-standing floor mirror with softly wavy edges, about 60 x 170 cm" },
  { slug: "neon-salam", category: "neons", ref: "catalog/pieces/neon-salam-pink.jpg", finishes: neon,
    product: "a flexible LED neon sign reading the single word 'Salam' in flowing handwritten script, on a clear acrylic backing cut to its shape, about 80 cm wide" },
  { slug: "neon-logo", category: "neons", ref: "catalog/pieces/neon-logo-warm.jpg", finishes: neon,
    product: "a custom LED neon sign of a simple café logo (a coffee cup line drawing), on clear acrylic cut to shape, about 60 cm wide" },
  { slug: "tasseaux-chene", category: "bois", ref: "catalog/pieces/tasseaux-chene-oak.jpg",
    product: "an acoustic wall panel of vertical oak-veneer slats on black acoustic felt, about 60 x 240 cm" },
  { slug: "claustra-moucharabieh", category: "bois", ref: "catalog/pieces/claustra-moucharabieh-oak.jpg",
    product: "a CNC-cut wooden screen with a traditional Moroccan mashrabiya star lattice pattern, natural wood, about 100 x 200 cm" },
  { slug: "papier-peint-arches", category: "papier-peint", ref: "catalog/pieces/papier-peint-arches-terracotta.jpg",
    product: "a wallpaper with a soft repeating pattern of terracotta arches on a warm cream ground" },
  { slug: "papier-peint-zellige", category: "papier-peint", ref: "catalog/pieces/papier-peint-zellige-green.jpg",
    product: "a wallpaper with a geometric Moroccan zellige star pattern in sand and deep green" },
  { slug: "tableau-pivoine", category: "tableaux", ref: "photos/tableau-pivoine.jpg",
    product: "a hand-painted textured relief painting of a white peony with gold leaf highlights, in a slim frame, about 60 x 80 cm" },
  { slug: "tableau-arbre-or", category: "tableaux", ref: "photos/tableau-arbre.jpg",
    product: "a painting of a tree with golden leaves in a slim frame, about 60 x 80 cm" },
  { slug: "tableau-medina", category: "tableaux", ref: "photos/tableau-medina.jpg",
    product: "a warm-coloured painting of a crowd in front of a Moroccan medina gate, framed, about 60 x 80 cm" },
  { slug: "tableau-votre-photo", category: "tableaux", ref: "photos/tableau-plume-bleue.jpg",
    product: "a stretched canvas print of a blue and gold abstract image in a thin gold frame, about 60 x 80 cm" },
  { slug: "coin-priere-cnc", category: "sur-mesure", ref: "photos/cnc-coin-priere.jpg",
    product: "a wall-mounted wooden prayer-corner organiser, CNC-cut with pierced Moroccan patterns, a shelf and a hanging rail" },
];
