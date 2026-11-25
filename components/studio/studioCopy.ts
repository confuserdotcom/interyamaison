export const KINDS = ["mirror", "neon", "art", "wood", "wallpaper"] as const;
export type Kind = (typeof KINDS)[number];
export const kindOf = (q: URLSearchParams): Kind => (KINDS.includes(q.get("type") as Kind) ? (q.get("type") as Kind) : "mirror");

/** the panel's words for the pieces other than the mirror */
export const PL = {
  fr: {
    neon: { text: "Votre texte", textHelp: "Un mot, un prénom, une phrase (Entrée pour une 2e ligne).", font: "Écriture", fonts: { script: "Manuscrite", sans: "Moderne", serif: "Classique", arabic: "Arabe" }, color: "Couleur", colors: { warm: "Blanc chaud", white: "Blanc froid", pink: "Rose", red: "Rouge", blue: "Bleu", green: "Vert", purple: "Violet", rgb: "Multicolore" }, width: "Largeur", backing: "Support", backings: { clear: "Acrylique transparent", black: "Acrylique noir", cut: "Découpé à la forme" }, outdoor: "Usage extérieur (étanche)", drawing: "Votre dessin, tracé en néon" },
    art: { size: "Format", frame: "Cadre", frames: { none: "Sans cadre", black: "Noir", oak: "Chêne", brass: "Doré", white: "Blanc" }, art: "Œuvre", own: "Votre image" },
    wood: { style: "Style", styles: { slats: "Tasseaux", screen: "Claustra moucharabieh", panel: "Panneau plein" }, wood: "Bois", woods: { oak: "Chêne", walnut: "Noyer", black: "Noir", white: "Blanc" }, led: "Ruban LED en haut" },
    paper: { pattern: "Motif", patterns: { arches: "Arches", zellige: "Zellige", stripes: "Rayures", palms: "Palmes", plain: "Uni", custom: "Votre image" }, color: "Couleur", colors: { terracotta: "Terre cuite", sage: "Sauge", sand: "Sable", green: "Vert", blue: "Bleu de Fès", blush: "Rose poudré" }, area: "Surface du mur", hanging: "Pose par l’atelier" },
    groups: { piece: "La pièce", look: "Finition", size: "Taille" },
    advanced: "Pièce et mur",
  },
  en: {
    neon: { text: "Your text", textHelp: "A word, a name, a phrase (Enter for a second line).", font: "Lettering", fonts: { script: "Handwritten", sans: "Modern", serif: "Classic", arabic: "Arabic" }, color: "Colour", colors: { warm: "Warm white", white: "Cool white", pink: "Pink", red: "Red", blue: "Blue", green: "Green", purple: "Purple", rgb: "Multicolour" }, width: "Width", backing: "Backing", backings: { clear: "Clear acrylic", black: "Black acrylic", cut: "Cut to shape" }, outdoor: "Outdoor use (waterproof)", drawing: "Your drawing, traced in neon" },
    art: { size: "Size", frame: "Frame", frames: { none: "No frame", black: "Black", oak: "Oak", brass: "Gold", white: "White" }, art: "Artwork", own: "Your image" },
    wood: { style: "Style", styles: { slats: "Slats", screen: "Mashrabiya screen", panel: "Solid panel" }, wood: "Wood", woods: { oak: "Oak", walnut: "Walnut", black: "Black", white: "White" }, led: "LED strip on top" },
    paper: { pattern: "Pattern", patterns: { arches: "Arches", zellige: "Zellige", stripes: "Stripes", palms: "Palms", plain: "Plain", custom: "Your image" }, color: "Colour", colors: { terracotta: "Terracotta", sage: "Sage", sand: "Sand", green: "Green", blue: "Fez blue", blush: "Blush" }, area: "Wall area", hanging: "Hung by the atelier" },
    groups: { piece: "The piece", look: "Finish", size: "Size" },
    advanced: "Room and wall",
  },
};
export type PanelCopy = (typeof PL)["fr"];
