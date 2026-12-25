import type { RoomSlug } from "./roomPages";

/**
 * Two kinds of pictures, never mixed up (CON-458).
 * PHOTOS: the atelier's own, taken from its public Facebook page (facebook.com/interya.ma), all real
 * installations or the showroom (confirmed by the client on 2026-11-18). Their place is "Nos réalisations"
 * and, for the showroom, its own page.
 * AMBIANCE: made pictures that show what the atelier can do. Their words say so, and so does the footer.
 */
export type Photo = { src: string; w: number; h: number; alt: { fr: string; en: string } };

const p = (name: string, w: number, h: number, fr: string, en: string): Photo => ({ src: `/photos/${name}.jpg`, w, h, alt: { fr, en } });

export const PHOTOS = {
  // home hero, full bleed; light on the right 40% (decision 8A). Stand-in until the Gemini hero still is approved.
  hero: p("bain-organique-led", 1600, 1600, "Miroir organique rétroéclairé, lumière chaude sur un mur en marbre", "Backlit organic mirror, warm light on a marble wall"),
  bathRound: p("bain-rond-led", 1600, 1600, "Miroir rond rétroéclairé au-dessus d’une vasque en pierre", "Round backlit mirror above a stone basin"),
  bathCapsule: p("bain-capsule-led", 1600, 1600, "Miroir capsule rétroéclairé dans une salle de bain beige", "Backlit capsule mirror in a beige bathroom"),
  bathPebble: p("bain-galet-led", 1600, 1600, "Miroir galet à lumière chaude au-dessus d’un plan double", "Pebble mirror with warm light above a double vanity"),
  bathOrganic: p("bain-organique-led", 1600, 1600, "Miroir organique rétroéclairé sur un mur en marbre gris", "Backlit organic mirror on a grey marble wall"),
  bathOrganicUnit: p("bain-organique-meuble", 1600, 1600, "Miroir organique lumineux au-dessus d’un meuble vasque blanc", "Glowing organic mirror above a white vanity unit"),
  bathDouble: p("bain-organique-double", 1600, 1600, "Miroir organique au-dessus d’un plan à deux vasques", "Organic mirror above a two-basin vanity"),
  organicBrass: p("organique-laiton", 1600, 1600, "Miroir organique au fin cadre laiton", "Organic mirror with a thin brass frame"),
  wavyStanding: p("ondule-sur-pied", 1600, 1600, "Grand miroir ondulé posé contre le mur d’une chambre", "Tall wavy mirror leaning on a bedroom wall"),
  artPeony: p("tableau-pivoine", 1200, 1600, "Tableau en relief : une pivoine blanche et or", "Textured painting of a white and gold peony"),
  artTree: p("tableau-arbre", 1200, 1600, "Tableau : un arbre aux feuilles dorées", "Painting of a tree with golden leaves"),
  artBoat: p("tableau-voilier", 1200, 1600, "Tableau : un voilier au coucher du soleil", "Painting of a sailing boat at sunset"),
  artBlue: p("tableau-plume-bleue", 1200, 1600, "Tableau abstrait bleu et or, cadre doré", "Blue and gold abstract painting in a gold frame"),
  artMedina: p("tableau-medina", 1200, 1600, "Tableau : la foule devant une porte de médina", "Painting of a crowd at a medina gate"),
  artGoldFlowers: p("tableau-fleurs-or", 1200, 1600, "Tableau de fleurs blanches et or dans son cadre doré", "White and gold flower painting in its gold frame"),
  showroom: p("showroom-arche", 1200, 1600, "Le showroom à Oujda : une grande arche, des miroirs et des tableaux aux murs", "The showroom in Oujda: a large arch, mirrors and paintings on the walls"),
  // the hands on the home page (CON-457): made pictures, not photographs of the atelier's team, and said so in their words
  handsLight: p("mains-led", 1120, 1400, "Image d’ambiance : des mains posent un ruban LED au dos d’un miroir rond", "Ambiance picture: hands fitting an LED strip to the back of a round mirror"),
  handsWood: p("mains-bois", 1120, 1400, "Image d’ambiance : des mains poncent une latte de chêne", "Ambiance picture: hands sanding an oak slat"),
  showroomLadder: p("showroom-echelle", 1200, 1600, "Une échelle déco en bambou dans le showroom", "A bamboo decorative ladder in the showroom"),
  prayerCorner: p("cnc-coin-priere", 1279, 1600, "Organiseur de coin prière en bois découpé à la CNC, motifs ajourés", "CNC-cut wooden prayer-corner organiser with fretwork patterns"),
} satisfies Record<string, Photo>;

/** what the atelier really made and hung: the page "Nos réalisations" */
export const REAL_WORK: Photo[] = [
  PHOTOS.bathRound, PHOTOS.artPeony, PHOTOS.organicBrass, PHOTOS.showroom, PHOTOS.bathCapsule, PHOTOS.artGoldFlowers, PHOTOS.wavyStanding,
  PHOTOS.bathPebble, PHOTOS.artTree, PHOTOS.bathOrganicUnit, PHOTOS.prayerCorner, PHOTOS.artMedina, PHOTOS.bathOrganic, PHOTOS.artBoat, PHOTOS.bathDouble, PHOTOS.artBlue,
];

const a = (name: string, w: number, h: number, fr: string, en: string): Photo => ({ src: `/photos/${name}.jpg`, w, h, alt: { fr: `Image d’ambiance : ${fr}`, en: `Ambiance picture: ${en}` } });
const piece = (name: string, fr: string, en: string): Photo => ({ src: `/catalog/pieces/${name}.jpg`, w: 1120, h: 1400, alt: { fr: `Image d’ambiance : ${fr}`, en: `Ambiance picture: ${en}` } });

export const AMBIANCE = {
  bench: a("atelier-etabli", 1920, 1280, "l’établi, un miroir rond à cadre laiton, des lames de chêne et un ruban LED", "the workbench, a round brass mirror, oak slats and an LED strip"),
  drawing: a("atelier-dessin", 1120, 1400, "des mains dessinent une arche sur un plan", "hands drawing an arch on a plan"),
  cnc: a("atelier-cnc", 1120, 1400, "une fraise découpe un motif d’étoile dans une planche de noyer", "a router cutting a star pattern in a walnut board"),
  corner: a("atelier-angle", 1120, 1400, "des mains serrent l’angle d’un cadre en noyer", "hands clamping the corner of a walnut frame"),
  hanging: a("atelier-pose", 1120, 1400, "des mains posent un miroir rond éclairé, un niveau sur le dessus", "hands hanging a round lit mirror, a level on top"),
  lobby: a("pro-hotel", 1920, 1280, "un hall d’hôtel, mur en lames de noyer et grande arche éclairée", "a hotel lobby, walnut slat wall and large lit arch mirror"),
  hotelBath: a("pro-bain", 1120, 1400, "une salle de bain d’hôtel, miroir galet éclairé au-dessus de deux vasques", "a hotel bathroom, lit pebble mirror above two basins"),
  cafe: a("pro-cafe", 1120, 1400, "un café, mur en lames de chêne et tasse dessinée au néon", "a cafe, oak slat wall and a neon cup"),
  office: a("pro-bureau", 1120, 1400, "une salle de réunion au mur habillé de noyer", "a meeting room with a walnut wall"),
  plans: a("pro-plans", 1120, 1400, "des plans et des échantillons de bois, de laiton et de verre sur une table", "plans and samples of wood, brass and glass on a table"),
  samples: a("echantillons", 1120, 1400, "une main compare des teintes de bois, un angle de cadre laiton à côté", "a hand comparing wood finishes beside a brass frame corner"),
  crate: a("livraison-caisse", 1920, 1280, "un miroir arche calé dans sa caisse en bois, dans une entrée", "an arch mirror held in its wooden crate, in a hallway"),
  wiping: a("entretien-chiffon", 1920, 1280, "une main essuie un miroir rond avec un chiffon doux", "a hand wiping a round mirror with a soft cloth"),
  clinic: a("pro-clinique", 1920, 1280, "l’accueil clair d’un cabinet, mur en lames de chêne et miroir rond éclairé", "a bright clinic reception, oak slat wall and round lit mirror"),
  fretwork: a("sur-mesure-panneau", 1920, 1280, "un panneau de noyer découpé d’étoiles, debout sur l’établi à contre-jour", "a walnut panel cut with stars, standing on the bench against the light"),
  care: piece("miroir-capsule-led", "un miroir capsule éclairé au-dessus d’une vasque", "a lit capsule mirror above a basin"),
  bright: piece("miroir-rond-led-neutral", "un miroir rond à lumière blanche neutre", "a round mirror with neutral white light"),
  waiting: piece("tableau-arbre-or", "un tableau d’arbre aux feuilles dorées sur un mur calme", "a painting of a tree with golden leaves on a calm wall"),
  salon: piece("miroir-salon-logo", "deux miroirs en arche éclairés dans un salon de coiffure", "two lit arch mirrors in a hair salon"),
} satisfies Record<string, Photo>;


/** pictures of each room: the first three open its page, the first is its card, the fourth its journal articles' */
export const roomPhotos: Record<RoomSlug, Photo[]> = {
  "salle-de-bain": [
    piece("miroir-rectangle-led", "miroir rectangulaire éclairé au-dessus d’une vasque", "lit rectangular mirror above a basin"),
    piece("miroir-goutte-led", "miroir en forme de goutte, lumière chaude", "drop-shaped mirror, warm light"),
    piece("miroir-nuage-led", "miroir nuage au-dessus d’une double vasque", "cloud mirror above a double basin"),
    piece("miroir-nuage-led-soir", "le miroir nuage le soir, seul allumé", "the cloud mirror in the evening, the only light on"),
    piece("miroir-goutte-led-cote", "le miroir goutte vu de côté, décollé du mur", "the drop mirror from the side, held off the wall"),
    piece("miroir-rectangle-led-detail2", "le bas du miroir et sa lumière sur les zelliges", "the foot of the mirror and its light on the tiles"),
    piece("miroir-goutte-led-soir", "le miroir goutte le soir", "the drop mirror in the evening"),
  ],
  entree: [
    piece("entree-demi-lune", "entrée en noyer, miroir demi-lune et console suspendue", "walnut hallway set, half-moon mirror and floating console"),
    piece("entree-lune", "entrée en chêne, miroir rond éclairé et console", "oak hallway set, round lit mirror and console"),
    piece("miroir-organique-laiton-brass", "miroir organique à cadre laiton au-dessus d’une console", "organic brass mirror above a console"),
    piece("entree-lune-soir", "l’entrée en chêne le soir", "the oak hallway in the evening"),
    piece("entree-demi-lune-cote", "l’entrée en noyer vue de côté", "the walnut hallway from the side"),
    piece("entree-lune-detail2", "la console en chêne, de près", "the oak console, up close"),
    piece("entree-demi-lune-soir", "l’entrée en noyer le soir", "the walnut hallway in the evening"),
  ],
  salon: [
    piece("mur-tv-tasseaux", "mur TV en lames de chêne et effet marbre", "TV wall in oak slats and marble look"),
    piece("tableau-pivoine", "tableau de pivoine blanche et or au-dessus d’un canapé", "white and gold peony painting above a sofa"),
    piece("bardage-mural", "mur entier en bardage ton noyer", "whole wall in walnut-tone cladding"),
    piece("separation-niches", "séparation en lames de chêne avec niches", "oak slat divider with niches"),
    piece("mur-tv-niche", "mur TV en noyer avec niches éclairées", "walnut TV wall with lit niches"),
    piece("bardage-mural-soir", "le salon en bardage le soir", "the clad living room in the evening"),
    piece("separation-niches-soir", "la séparation le soir", "the divider in the evening"),
  ],
  chambre: [
    piece("miroir-ondule-sur-pied-brass", "grand miroir ondulé posé contre le mur d’une chambre", "tall wavy mirror leaning in a bedroom"),
    piece("miroir-hollywood", "miroir à ampoules sur une coiffeuse", "bulb mirror on a dressing table"),
    piece("papier-peint-arches-terracotta", "papier peint à arches dans une chambre", "arch wallpaper in a bedroom"),
    piece("miroir-hollywood-soir", "le miroir à ampoules le soir", "the bulb mirror in the evening"),
    piece("miroir-ondule-sur-pied-walnut", "miroir ondulé, cadre noyer", "wavy mirror, walnut frame"),
    piece("miroir-hollywood-detail2", "le cadre blanc et ses ampoules, de près", "the white frame and its bulbs, up close"),
    piece("papier-peint-arches-sage", "papier peint à arches vert sauge", "sage arch wallpaper"),
  ],
  bureau: [
    AMBIANCE.office,
    piece("tableau-medina", "tableau de médina au mur", "medina painting on the wall"),
    piece("tasseaux-chene-oak", "mur en lames de chêne", "oak slat wall"),
    piece("tasseaux-chene-black", "mur en lames noires", "black slat wall"),
    piece("tableau-arbre-or", "tableau d’un arbre aux feuilles dorées", "painting of a tree with golden leaves"),
    piece("miroir-organique-laiton-black", "miroir organique, cadre noir", "organic mirror, black frame"),
  ],
  "salon-de-coiffure": [
    AMBIANCE.salon,
    piece("miroir-salon-logo-detail", "un emblème gravé et éclairé dans le verre", "an etched, lit emblem in the glass"),
    piece("miroir-salon-logo-cote", "les postes de coiffage vus de côté", "the styling stations from the side"),
    piece("miroir-salon-logo-soir", "le salon le soir, éclairé par ses miroirs", "the salon in the evening, lit by its mirrors"),
    piece("miroir-salon-logo-detail2", "la tablette d’un poste, de près", "a station’s shelf, up close"),
    piece("neon-logo-warm", "un néon au mur, lumière chaude", "a neon on the wall, warm light"),
  ],
  commerces: [
    AMBIANCE.cafe, AMBIANCE.hotelBath,
    piece("claustra-moucharabieh-oak", "claustra ajouré en chêne", "pierced oak screen"),
    piece("neon-logo-warm", "un néon au mur, lumière chaude", "a neon on the wall, warm light"),
    AMBIANCE.office,
    piece("claustra-moucharabieh-black", "claustra ajouré noir", "pierced black screen"),
  ],
};
