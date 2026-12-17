export const KINDS = ["mirror", "neon", "art", "wood", "wallpaper"] as const;
export type Kind = (typeof KINDS)[number];
export const kindOf = (q: URLSearchParams): Kind => (KINDS.includes(q.get("type") as Kind) ? (q.get("type") as Kind) : "mirror");

/** the panel's words for the pieces other than the mirror */
export const PL = {
  fr: {
    neon: { text: "Votre texte", textHelp: "Un mot, un prénom, une phrase (Entrée pour aller à la ligne).", font: "Écriture", fonts: { script: "Manuscrite", signature: "Signature", loop: "Bouclée", romance: "Romantique", retro: "Rétro", natural: "Naturelle", sans: "Moderne", serif: "Art déco", arabic: "Arabe", ruqaa: "Arabe calligraphié" }, fx: "Effet", fxs: { steady: "Fixe", pulse: "Pulsation", glitter: "Scintillant", flicker: "Allumage", fade: "Fondu", write: "Écriture" }, color: "Couleur", width: "Largeur", backing: "Support", backings: { clear: "Acrylique transparent", black: "Acrylique noir", cut: "Découpé à la forme" }, outdoor: "Usage extérieur (étanche)", off: "Voir le néon éteint", facade: "Voir sur une façade", two: "Une autre couleur pour la ligne suivante", icon: "Forme", icons: { none: "Aucune", heart: "Cœur", moon: "Lune", star: "Étoile", bolt: "Éclair", crescent: "Croissant et étoile" }, iconAts: { end: "Après les mots", start: "Avant les mots" }, color2: "Couleur de la ligne suivante", drawing: "Votre dessin, tracé en néon" },
    art: { size: "Format", frame: "Cadre", frames: { none: "Sans cadre", black: "Noir", oak: "Chêne", brass: "Doré", white: "Blanc" }, art: "Œuvre", own: "Votre image" },
    wood: { style: "Style", styles: { slats: "Tasseaux", screen: "Claustra moucharabieh", panel: "Panneau plein" }, wood: "Bois", woods: { oak: "Chêne", walnut: "Noyer", black: "Noir", white: "Blanc" }, led: "Ruban LED en haut" },
    paper: { pattern: "Motif", patterns: { arches: "Arches", zellige: "Zellige", stripes: "Rayures", palms: "Palmes", plain: "Uni", custom: "Votre image" }, color: "Couleur", colors: { terracotta: "Terre cuite", sage: "Sauge", sand: "Sable", green: "Vert", blue: "Bleu de Fès", blush: "Rose poudré" }, area: "Surface du mur", hanging: "Pose par l’atelier" },
    groups: { piece: "La pièce", look: "Finition", size: "Taille" },
    advanced: "Pièce et mur",
    tabs: { label: "Étapes", piece: "Modèle", position: "Position", wall: "Mur", view: "Vue" },
    sheet: { more: "Agrandir le panneau", less: "Réduire le panneau" },
    cam: { legend: "Point de vue", views: { front: "De face", left: "Trois-quarts gauche", right: "Trois-quarts droite", fit: "Cadrer la pièce", reset: "Vue de départ" } },
    many: {
      title: "Sur ce mur", inHand: "en cours de réglage",
      remove: (name: string) => `Retirer du mur : ${name}`,
      add: "Ajouter une pièce", which: "Quelle pièce ajouter ?", cancel: "Annuler",
      full: "Quatre pièces au plus sur un mur.",
      noRoom: "Plus de place libre sur ce mur pour cette pièce : déplacez ou réduisez une autre pièce d’abord.",
      hint: "Touchez une pièce dans la vue ou dans la liste pour la régler et la déplacer.",
      total: (n: number) => `Les ${n} pièces du mur`, each: "Chaque pièce", order: "Commander ces pièces", quote: "Demander un devis pour ces pièces",
    },
    pos: {
      align: "Aligner", modes: { left: "À gauche", centre: "Au centre", right: "À droite", top: "En haut", middle: "À mi-hauteur", bottom: "En bas", furniture: "Sur le meuble", eye: "À hauteur des yeux" },
      x: "Depuis le centre", y: "Depuis le sol", snap: "Aimanter aux repères", keys: "Dans la vue 3D : flèches pour 1 cm, Maj + flèches pour 10 cm.",
      floor: "sol", ceiling: "plafond", furniture: "meuble", undo: "Annuler", redo: "Rétablir", reset: "Remettre en place", retry: "Relancer la vue 3D", tilt: "Inclinaison",
      paint: { custom: "Autre teinte", hex: "Code couleur" },
      flooring: { title: "Sol", floors: { herringbone: "Chêne en point de Hongrie", oak: "Chêne, lames larges", terrazzo: "Terrazzo", travertine: "Travertin", zellige: "Zellige", concrete: "Béton ciré" } },
      decor: { title: "Décor", levels: { bare: "Pièce vide", styled: "Meublée", lived: "Habitée" } },
      style: { title: "Style", styles: { moderne: "Moderne", riad: "Riad", japandi: "Japandi", minimal: "Minimal" } },
      size: { title: "Taille de votre mur", width: "Largeur du mur", height: "Hauteur du mur", note: "Tapez les mesures de votre mur : la pièce, ses limites et la pièce de mobilier s’y adaptent." },
      arr: "Disposition", gap: "Écart", arrs: { row: "En ligne", column: "En colonne", grid: "En grille", gallery: "En quinconce" },
      view: "Vue 3D du mur. Flèches pour déplacer la pièce.",
      say: (x: number, y: number) => `${y} cm du sol, ${x === 0 ? "centré" : `${Math.abs(x)} cm ${x < 0 ? "à gauche" : "à droite"} du centre`}`,
    },
  },
  en: {
    neon: { text: "Your text", textHelp: "A word, a name, a phrase (Enter starts a new line).", font: "Lettering", fonts: { script: "Handwritten", signature: "Signature", loop: "Loopy", romance: "Romantic", retro: "Retro", natural: "Natural", sans: "Modern", serif: "Art deco", arabic: "Arabic", ruqaa: "Arabic calligraphy" }, fx: "Effect", fxs: { steady: "Steady", pulse: "Pulse", glitter: "Glitter", flicker: "Flicker on", fade: "Fade", write: "Write-on" }, color: "Colour", width: "Width", backing: "Backing", backings: { clear: "Clear acrylic", black: "Black acrylic", cut: "Cut to shape" }, outdoor: "Outdoor use (waterproof)", off: "See it switched off", facade: "See it on a shop front", two: "Another colour for the next line", icon: "Shape", icons: { none: "None", heart: "Heart", moon: "Moon", star: "Star", bolt: "Lightning", crescent: "Crescent and star" }, iconAts: { end: "After the words", start: "Before the words" }, color2: "Colour of the next line", drawing: "Your drawing, traced in neon" },
    art: { size: "Size", frame: "Frame", frames: { none: "No frame", black: "Black", oak: "Oak", brass: "Gold", white: "White" }, art: "Artwork", own: "Your image" },
    wood: { style: "Style", styles: { slats: "Slats", screen: "Mashrabiya screen", panel: "Solid panel" }, wood: "Wood", woods: { oak: "Oak", walnut: "Walnut", black: "Black", white: "White" }, led: "LED strip on top" },
    paper: { pattern: "Pattern", patterns: { arches: "Arches", zellige: "Zellige", stripes: "Stripes", palms: "Palms", plain: "Plain", custom: "Your image" }, color: "Colour", colors: { terracotta: "Terracotta", sage: "Sage", sand: "Sand", green: "Green", blue: "Fez blue", blush: "Blush" }, area: "Wall area", hanging: "Hung by the atelier" },
    groups: { piece: "The piece", look: "Finish", size: "Size" },
    advanced: "Room and wall",
    tabs: { label: "Steps", piece: "Model", position: "Position", wall: "Wall", view: "View" },
    sheet: { more: "Open the panel further", less: "Make the panel smaller" },
    cam: { legend: "Viewpoint", views: { front: "Straight on", left: "Three-quarter left", right: "Three-quarter right", fit: "Fit the piece", reset: "Starting view" } },
    many: {
      title: "On this wall", inHand: "being set",
      remove: (name: string) => `Take off the wall: ${name}`,
      add: "Add a piece", which: "Which piece to add?", cancel: "Cancel",
      full: "Four pieces at most on one wall.",
      noRoom: "No free space left on this wall for that piece: move or shrink another piece first.",
      hint: "Tap a piece in the view or in the list to set it and move it.",
      total: (n: number) => `All ${n} pieces on the wall`, each: "Each piece", order: "Order these pieces", quote: "Request a quote for these pieces",
    },
    pos: {
      align: "Align", modes: { left: "Left", centre: "Centre", right: "Right", top: "Top", middle: "Half height", bottom: "Bottom", furniture: "Over the furniture", eye: "At eye level" },
      x: "From the centre", y: "From the floor", snap: "Snap to guides", keys: "In the 3D view: arrows for 1 cm, Shift + arrows for 10 cm.",
      floor: "floor", ceiling: "ceiling", furniture: "furniture", undo: "Undo", redo: "Redo", reset: "Put it back", retry: "Restart the 3D view", tilt: "Tilt",
      paint: { custom: "Other colour", hex: "Colour code" },
      flooring: { title: "Floor", floors: { herringbone: "Oak herringbone", oak: "Wide oak planks", terrazzo: "Terrazzo", travertine: "Travertine", zellige: "Zellige", concrete: "Polished concrete" } },
      decor: { title: "Décor", levels: { bare: "Empty room", styled: "Furnished", lived: "Lived-in" } },
      style: { title: "Style", styles: { moderne: "Modern", riad: "Riad", japandi: "Japandi", minimal: "Minimal" } },
      size: { title: "Your wall’s size", width: "Wall width", height: "Wall height", note: "Type in your wall’s measurements: the piece, its limits and the furniture follow." },
      arr: "Layout", gap: "Gap", arrs: { row: "In a row", column: "In a column", grid: "In a grid", gallery: "Staggered" },
      view: "3D view of the wall. Arrows move the piece.",
      say: (x: number, y: number) => `${y} cm from the floor, ${x === 0 ? "centred" : `${Math.abs(x)} cm ${x < 0 ? "left" : "right"} of centre`}`,
    },
  },
};
export type PanelCopy = (typeof PL)["fr"];
