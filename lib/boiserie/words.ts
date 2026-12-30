// Every word of the made-to-measure wood, apart from its rules: the shop pages load the rules, only the
// tools that let someone choose load the words.
import type { Locale } from "@/lib/site";
import { F, woods, type Wall, type Wood, type Work } from "./options";
import type { Key } from "./rules";

const names = <K extends string>(o: Record<K, readonly [string, string]>, i: 0 | 1) => Object.fromEntries(Object.entries<readonly [string, string]>(o).map(([k, v]) => [k, v[i]])) as Record<K, string>;
const W = {
  works: { entree: ["Entrée", "Entrance"], mur: ["Habillage mural", "Wall cladding"], tv: ["Meuble TV", "TV wall"], lit: ["Tête de lit", "Headboard"], niche: ["Niche", "Niche"], biblio: ["Bibliothèque", "Bookcase"], bureau: ["Bureau", "Desk"], commode: ["Commode", "Chest of drawers"], dressing: ["Dressing, placard", "Wardrobe"], vasque: ["Meuble de salle de bain", "Bathroom unit"], cuisine: ["Cuisine", "Kitchen"], separation: ["Séparation", "Room divider"] },
  rooms: { salon: ["Salon", "Living room"], entree: ["Entrée, couloir", "Hallway"], chambre: ["Chambre", "Bedroom"], bureau: ["Bureau", "Office"], enfant: ["Chambre d’enfant", "Child’s room"], bain: ["Salle de bain", "Bathroom"], cuisine: ["Cuisine", "Kitchen"] },
  panels: { slats: ["Tasseaux", "Slats"], flute: ["Cannelé", "Fluted"], geo: ["Panneaux géométriques", "Geometric panels"], frames: ["Moulures", "Mouldings"], smooth: ["Aplat lisse", "Smooth"], clad: ["Bardage", "Boarding"], dado: ["Soubassement", "Half-height panels"], screen: ["Claustra", "Cut screen"], textile: ["Plaquage textile", "Upholstered"] },
  materials: { veneer: ["Placage bois naturel", "Natural wood veneer"], solid: ["Bois massif", "Solid wood"], melamine: ["MDF mélaminé", "Melamine MDF"], laminate: ["Stratifié décor", "Decor laminate"], lacquer: ["MDF laqué", "Lacquered MDF"], fabric: ["Tissu", "Fabric"] },
  cores: { standard: ["MDF standard", "Standard MDF"], hydro: ["MDF hydrofuge", "Moisture-resistant MDF"] },
  storage: { niches: ["Niches ouvertes", "Open niches"], shelves: ["Étagères", "Shelves"], doors: ["Portes battantes", "Hinged doors"], slides: ["Portes coulissantes", "Sliding doors"], glass: ["Portes vitrées", "Glass doors"], mirrored: ["Portes miroir", "Mirror doors"], drawers: ["Tiroirs", "Drawers"], rail: ["Penderie", "Hanging rail"], soft: ["Fermeture amortie", "Soft close"] },
  openings: { groove: ["Sans poignée, à gorge", "Handleless groove"], push: ["Push", "Push to open"], handle: ["Poignée en applique", "Surface handle"], grip: ["Prise de main", "Cut-out grip"] },
  lights: { top: ["En haut", "Along the top"], niches: ["Dans les niches", "In the niches"], under: ["Sous le meuble", "Under the unit"], around: ["Autour du miroir", "Around the mirror"], edge: ["Derrière le bardage", "Behind the panel"], slats: ["Entre les tasseaux", "Between the slats"], tv: ["Derrière la télé", "Behind the TV"], floor: ["Au ras du sol", "Along the floor"] },
  mirrors: { round: ["Rond", "Round"], arch: ["Arche", "Arch"], capsule: ["Capsule", "Capsule"], organic: ["Organique", "Organic"], halfmoon: ["Demi-lune", "Half-moon"], rect: ["Rectangle", "Rectangle"], drop: ["Goutte", "Drop"], cloud: ["Nuage", "Cloud"], none: ["Sans miroir", "No mirror"] },
  families: { walnuts: ["Noyers", "Walnuts"], oaks: ["Chênes", "Oaks"], greys: ["Bois grisés", "Greyed woods"], lights: ["Unis clairs", "Light plains"], deeps: ["Unis soutenus", "Deep plains"], marbles: ["Marbres", "Marbles"], fabrics: ["Tissus", "Fabrics"] },
} as const;
const unit = { entree: ["Console suspendue", "Floating console"], tv: ["Meuble bas suspendu", "Floating low unit"], lit: ["Chevets suspendus", "Floating bedside units"] } as const;

const build = (i: 0 | 1) => ({
  works: names(W.works, i), rooms: names(W.rooms, i), panels: names(W.panels, i), materials: names(W.materials, i), cores: names(W.cores, i),
  storage: names(W.storage, i), openings: names(W.openings, i), lights: names(W.lights, i), mirrors: names(W.mirrors, i), families: names(W.families, i),
  woods: Object.fromEntries(woods.map((id) => [id, F[id][1 + i]])) as Record<Wood, string>,
  unit: names(unit, i) as Partial<Record<Work, string>>,
});
const words = { fr: build(0), en: build(1) };
export const wallWords = (lang: Locale) => words[lang];

/** why not, in the visitor's words */
const WHY = {
  textileWork: ["Le plaquage textile va sur un mur ou une tête de lit.", "Upholstery goes on a wall or a headboard."],
  textileWet: ["Pas de tissu dans une pièce d’eau.", "No fabric in a wet room."],
  screenWork: ["Un claustra laisse passer la lumière : il ne ferme pas un meuble.", "A cut screen lets light through: it cannot close a unit."],
  divider: ["Une séparation laisse passer le jour : tasseaux, claustra ou casiers lisses.", "A divider lets daylight through: slats, cut screen or plain boxes."],
  wallOnly: ["Ce style habille un mur, pas un meuble.", "This style dresses a wall, not a unit."],
  fabric: ["Le tissu va avec le plaquage textile.", "Fabric goes with the upholstered style."],
  onlyFabric: ["Le plaquage textile se fait en tissu.", "The upholstered style is made in fabric."],
  solidWet: ["Le bois massif travaille avec l’humidité.", "Solid wood moves with humidity."],
  marble: ["Un décor marbre se pose sur un panneau lisse.", "A marble decor needs a smooth panel."],
  hydro: ["Pièce d’eau : MDF hydrofuge.", "Wet room: moisture-resistant MDF."],
  slides: ["Portes coulissantes : à partir de 140 cm de large.", "Sliding doors: from 140 cm wide."],
  place: ["Cet ouvrage n’en a pas la place.", "This piece has no room for it."],
  unit: ["Ajoutez d’abord le meuble.", "Add the unit first."],
  soft: ["La fermeture amortie va avec des portes ou des tiroirs.", "Soft close goes with doors or drawers."],
  room: ["Cette pièce ne convient pas à cet ouvrage.", "This room does not suit this piece."],
  light: ["Rien à éclairer à cet endroit.", "Nothing to light there."],
} as const;
export type Why = keyof typeof WHY;
export const whyWords = (why: Why, lang: Locale) => WHY[why][lang === "fr" ? 0 : 1];

/** "Finition : Chêne naturel", one line per change, for the visitor */
export function movedWords(w: Wall, moved: Key[], lang: Locale): string {
  const t = wallWords(lang), fr = lang === "fr";
  const said: Partial<Record<Key, string>> = {
    room: t.rooms[w.room], panel: t.panels[w.panel], material: t.materials[w.material], wood: t.woods[w.wood], core: t.cores[w.core], opening: t.openings[w.opening],
    storage: w.storage.length ? w.storage.map((s) => t.storage[s]).join(", ") : fr ? "aucun" : "none",
  };
  const list = moved.flatMap((k) => (said[k] ? [said[k]] : []));
  return list.length ? `${fr ? "Ajusté : " : "Adjusted: "}${list.join(" · ")}` : "";
}
