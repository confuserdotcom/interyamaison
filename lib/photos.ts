import type { RoomSlug } from "./roomPages";

/**
 * The atelier's own pictures, taken from its public Facebook page
 * (facebook.com/interya.ma). All are real installations or the showroom
 * (confirmed by the client on 2026-11-18).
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

const P = PHOTOS;

/** pictures shown on each room page; an empty list hides the strip */
export const roomPhotos: Record<RoomSlug, Photo[]> = {
  "salle-de-bain": [P.bathRound, P.bathOrganic, P.bathCapsule, P.bathPebble],
  entree: [P.organicBrass, P.wavyStanding, P.showroom],
  salon: [P.artPeony, P.artTree, P.artBoat, P.artBlue],
  chambre: [P.wavyStanding, P.artGoldFlowers, P.organicBrass],
  bureau: [P.organicBrass, P.artMedina, P.artTree],
  "salon-de-coiffure": [P.bathCapsule, P.bathOrganicUnit, P.bathRound],
  commerces: [P.showroom, P.bathOrganic, P.artBlue, P.prayerCorner],
};
