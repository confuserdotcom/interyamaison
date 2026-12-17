import { type Locale, locales } from "./locales";
import type { Seen } from "./visibility";

export { type Locale, locales };

/** the address printed on the atelier's own flyers and Facebook page */
/** the public address of the site; set NEXT_PUBLIC_SITE_URL once the real domain is chosen */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://interyamaison.vercel.app").replace(/\/$/, "");

export const CONTACT_EMAIL = "contact.interya@gmail.com";

export const shapeIds = ["arch", "round", "rect", "oval", "capsule", "organic", "wavy", "sun"] as const;
export type ShapeId = (typeof shapeIds)[number];
export const frameIds = ["brass", "oak", "walnut", "black"] as const;
export type FrameId = (typeof frameIds)[number];
export const glassIds = ["clear", "bronze", "smoked"] as const;
export type GlassId = (typeof glassIds)[number];

const fr = {
  meta: {
    title: "Interya — miroirs et tableaux sur mesure à Oujda",
    description:
      "Atelier de décoration à Oujda : miroirs, supports et tableaux prêts à poser ou sur mesure. Composez votre pièce et prenez rendez-vous au showroom.",
  },
  nav: { ways: "Commander", custom: "Sur mesure", rooms: "Inspirations", book: "Prendre rendez-vous", skip: "Aller au contenu", design3d: "Créer en 3D", main: "Principal", hello: "Bonjour Interya !" },
  hero: {
    h1: ["Le miroir que ", "votre mur", " attendait."],
    sub: "Atelier de décoration à Oujda. Miroirs, supports et tableaux : choisissez une pièce prête à poser, ou composez la vôtre.",
    primary: "Composer mon miroir",
    secondary: "Visiter le showroom",
    pause: "Mettre l’animation en pause",
    play: "Relancer l’animation",
    alt: "Dessin d’un miroir dont la forme change",
  },
  journey: {
    h2: "De l’atelier à votre mur",
    steps: [
      { t: "Le croquis", d: "On part de votre mur : ses mesures, sa lumière, ce que vous voulez y voir." },
      { t: "La coupe", d: "Le verre est coupé à la forme et aux dimensions choisies." },
      { t: "Le cadre", d: "Laiton brossé, chêne clair, noyer ou métal noir mat, monté à la main." },
      { t: "La pose", d: "On livre, on fixe, on règle la hauteur. Il ne vous reste qu’à regarder." },
    ],
    alt: "Un croquis devient une plaque de verre, puis un miroir encadré, puis un miroir posé au-dessus d’une console",
  },
  ways: {
    h2: "Trois façons de commander",
    items: [
      { t: "Prêt à poser", d: "Des miroirs, des supports et des tableaux disponibles au showroom, livrés et posés chez vous.", a: "Voir les inspirations", href: "#pieces" },
      { t: "Sur mesure", d: "Votre forme, vos dimensions, votre cadre. Vous voyez la pièce avant qu’on la fabrique.", a: "Composer une pièce", href: "#sur-mesure" },
      { t: "Professionnels", d: "Hôtels, cafés, salons, architectes : séries, formats spéciaux et pose sur chantier.", a: "Demander un devis", href: "#rendez-vous" },
    ],
  },
  config: {
    h2: "Composez votre miroir",
    sub: "Changez la forme, le cadre et le verre. Le dessin suit.",
    shape: "Forme",
    frame: "Cadre",
    glass: "Verre",
    options: "Options",
    shapes: { arch: "Arche", round: "Ronde", rect: "Rectangle", oval: "Ovale", capsule: "Capsule", organic: "Organique", wavy: "Ondulée", sun: "Soleil" },
    frames: { brass: "Laiton brossé", oak: "Chêne clair", walnut: "Noyer", black: "Noir mat" },
    glasses: { clear: "Clair", bronze: "Bronze", smoked: "Fumé" },
    led: "Éclairage LED",
    fog: "Anti-buée",
    summary: (s: string, f: string, g: string, led: boolean, fog: boolean) =>
      `Miroir ${s.toLowerCase()}, cadre ${f.toLowerCase()}, verre ${g.toLowerCase()}${led ? ", éclairage LED" : ""}${fog ? ", anti-buée" : ""}.`,
    cta: "Demander un devis pour cette pièce",
    subject: "Devis miroir sur mesure",
    alt: "Aperçu dessiné du miroir composé",
    open3d: "Voir ce miroir en 3D",
  },
  studio: {
    title: "Configurateur 3D — Interya",
    description: "Composez votre miroir en 3D et placez-le dans une salle de bain, un salon, un bureau ou un salon de coiffure. Forme, dimensions, cadre, verre, LED.",
    h1: "Votre miroir, à vos mesures",
    groups: { place: "Le lieu", shape: "Forme et taille", finish: "Cadre et verre", light: "Éclairage", position: "Emplacement", people: "Moi devant" },
    room: "Pièce",
    rooms: { living: "Salon", hall: "Entrée", bath: "Salle de bain", bedroom: "Chambre", office: "Bureau", salon: "Salon de coiffure", shop: "Boutique" },
    wall: "Couleur du mur",
    custom: {
      name: "Votre dessin",
      legend: "Votre propre forme",
      intro: "Importez le contour en fichier SVG ou DXF. Le fichier reste sur votre appareil.",
      file: "Importer un SVG ou un DXF",
      ready: (w: number, h: number) => `Votre forme est prête : ${w} × ${h} cm.`,
      widened: {
        size: (w: number) => `Mise à ${w} cm de large pour rester dans les tailles possibles.`,
      },
      preview: "Aperçu de la forme",
      previewHint: "En clair, le contour lu dans le fichier ; en foncé, la forme qui sera découpée.",
      atSize: (w: number, h: number) => `${w} × ${h} cm.`,
      several: (n: number) => `Le fichier contient ${n} formes séparées : choisissez celle du miroir.`,
      shapeN: (i: number) => `Forme ${i}`,
      gaps: (n: number) => (n === 1 ? "Un petit écart dans le contour a été refermé." : `${n} petits écarts dans le contour ont été refermés.`),
      specks: (n: number) => (n === 1 ? "Un point isolé a été ignoré." : `${n} points isolés ont été ignorés.`),
      smoothed: (n: number) => (n === 1 ? "Un creux trop serré pour la fraise a été adouci : il est marqué en couleur." : `${n} creux trop serrés pour la fraise ont été adoucis : ils sont marqués en couleur.`),
      use: "Utiliser cette forme",
      problems: {
        empty: "Aucun contour trouvé.",
        unreadable: "Ce fichier n’est ni un SVG ni un DXF lisible.",
        big: "Ce fichier est trop lourd : 2 Mo au plus.",
        open: "Le contour n’est pas fermé, et l’écart est trop grand pour être refermé tout seul.",
        pieces: (n: number) => `Le dessin a ${n} morceaux séparés : un miroir se découpe d’une seule pièce.`,
        crossing: "Le contour se croise lui-même : un miroir ne peut pas être découpé ainsi.",
        radius: "Certains creux sont trop serrés pour la fraise et ne peuvent pas être adoucis.",
        size: "Ces proportions ne tiennent dans aucune taille possible sur ce mur.",
      },
    },
    wallSize: "Votre mur",
    wallW: "Largeur",
    wallH: "Hauteur sous plafond",
    wallNote: (w: [string, string], h: [string, string]) => `Tapez vos mesures : de ${w[0]} à ${w[1]} de large, de ${h[0]} à ${h[1]} de haut.`,
    walls: { cream: "Blanc cassé", linen: "Lin", sage: "Sauge", clay: "Terre cuite", mist: "Bleu brume", charcoal: "Anthracite" },
    dimensions: "Dimensions",
    width: "Largeur",
    height: "Hauteur",
    diameterLabel: "Diamètre",
    rotate: "Échanger largeur et hauteur",
    qty: "Nombre de miroirs",
    qtyLabel: "Quantité",
    noFrame: "Sans cadre",
    thickness: "Largeur du cadre",
    thicknesses: { thin: "Fin", regular: "Classique", wide: "Large" },
    // a frame with its own outline (CON-71)
    outline: "Forme du cadre",
    outlines: { follow: "Suit le miroir", rect: "Rectangle", square: "Carré", rounded: "Coins arrondis", round: "Rond", oval: "Ovale", arch: "Arche", hex: "Hexagone", oct: "Octogone", sun: "Soleil", organic: "Organique" },
    outlineHint: "Le cadre devient un panneau plein de cette forme, le miroir posé dedans.",
    panelMargin: "Panneau",
    panelOf: (cm: number) => `panneau de ${cm} cm`,
    glassSize: "Miroir",
    // frame extras (CON-84)
    fill: "Entre le miroir et le cadre",
    fills: { panel: "Panneau plein", open: "Ouvert, sur entretoises" },
    openOf: (cm: number, n: number) => `cadre ouvert à ${cm} cm, ${n} entretoises`,
    raised: "Verre surélevé",
    double: "Double filet",
    lineHint: "Un second filet fin court à l'intérieur du cadre.",
    ledsPanel: { none: "Sans", back: "Derrière le cadre", front: "Autour du miroir" },
    bevel: "Bord biseauté",
    leds: { none: "Sans", back: "Rétroéclairé", front: "En façade" },
    tone: "Teinte de la lumière",
    tones: { warm: "Chaude", neutral: "Neutre", cool: "Froide" },
    mount: "Pose",
    mounts: { wall: "Accroché au mur", floor: "Posé au sol", counter: "Posé sur le comptoir" },
    where: "Position sur le mur",
    posX: "Gauche, droite",
    posY: "Depuis le sol",
    steam: "Simuler la buée",
    evening: "Voir le soir",
    light: "Lumière",
    moments: { morning: "Matin", noon: "Midi", golden: "Fin d’après-midi", evening: "Soir", night: "Nuit" },
    backToRoom: "Retour à la pièce",
    download: "Télécharger l’image",
    exporting: "Préparation…",
    imageOnly: "Image seule",
    downloadNote: "En haute définition, avec la fiche et le lien de ce miroir.",
    exportFailed: "L’image n’a pas pu être préparée sur cet appareil. Réessayez, ou envoyez-nous le lien.",
    people: {
      person: (n: number) => `Personne ${n}`,
      height: "Taille",
      presets: { child: "Enfant", adult: "Adulte", tall: "Grand" },
      add: "Ajouter une personne",
      remove: "Retirer",
      front: "Devant le miroir",
      show: "Les voir dans la pièce",
      eye: "Voir avec ses yeux",
      stand: (d: string) => `Debout à ${d} du mur, face au milieu du miroir.`,
      seen: (m: string, s: Seen) => {
        const from = { head: "de la tête", eyes: "des yeux", chin: "du menton", shoulders: "des épaules", chest: "de la poitrine", waist: "de la taille", hips: "des hanches", knees: "des genoux", feet: "des pieds" };
        const to = { head: "à la tête", eyes: "aux yeux", chin: "au menton", shoulders: "aux épaules", chest: "à la poitrine", waist: "à la taille", hips: "aux hanches", knees: "aux genoux", feet: "aux pieds" };
        switch (s.kind) {
          case "none": return `À ${m}, vous ne vous voyez pas dans ce miroir.`;
          case "whole": return `À ${m}, vous vous voyez en entier, de la tête aux pieds.`;
          case "top": return `À ${m}, vous ne voyez que le haut de votre tête.`;
          case "span": return `À ${m}, vous vous voyez ${from[s.from]} ${to[s.to]}.`;
          case "noFace": return `À ${m}, votre visage reste hors du miroir : vous voyez ${from[s.from]} ${to[s.to]}.`;
        }
      },
    },
    dims: "Cotes",
    area: "Surface de verre",
    weight: "Poids estimé",
    weightEach: "Poids par miroir",
    weightAll: "Poids total",
    weightNote: "Estimation pour un verre de 5 mm, à confirmer à l’atelier.",
    size: (w: number, h: number) => `${w} × ${h} cm`,
    diameter: (w: number) => `${w} cm de diamètre`,
    fromFloor: (y: number) => `à ${y} cm du sol`,
    hint: "Faites glisser la pièce pour tourner autour. Faites glisser le miroir pour le déplacer.",
    hintWall: "Faites glisser la pièce pour tourner autour, le miroir pour le déplacer. Touchez-le : il se balance.",
    view3d: (room: string, shape: string, size: string) => `Aperçu 3D : miroir ${shape.toLowerCase()} de ${size}, dans la pièce ${room.toLowerCase()}`,
    view3dPiece: (room: string, piece: string) => `Aperçu 3D : ${piece.toLowerCase()}, dans la pièce ${room.toLowerCase()}`,
    refining: "Affinage de la pièce",
    noWebgl: "L’aperçu 3D ne peut pas s’afficher sur cet appareil. Vos choix restent pris en compte dans la demande de devis.",
  },
  rooms: {
    h2: "Une pièce pour chaque pièce",
    items: [
      { t: "L’entrée", d: "Une arche au cadre laiton, au-dessus d’une console fine." },
      { t: "La salle de bain", d: "Un miroir rond à LED, avec un verre anti-buée." },
      { t: "Le salon", d: "Un tableau au cadre noyer, à hauteur d’œil au-dessus du canapé." },
    ],
  },
  book: {
    h2: "Venez toucher les matières",
    sub: "On prend les mesures et on choisit ensemble, là où c’est le plus simple pour vous.",
    modes: ["Au showroom, à Oujda", "Chez vous", "En visio"],
    cta: "Écrire à l’atelier",
    subject: "Demande de rendez-vous",
    pay: "Paiement par carte, par virement ou à la livraison.",
  },
  footer: { place: "Oujda, Maroc", rights: "Tous droits réservés.", lang: "Langue", photos: "Photos d’illustration : Wikimedia Commons et images générées par IA.",
    marquee: ["Fait main à Oujda", "Miroirs", "Néons", "Bois", "Sur mesure"], talk: "Parlons de votre mur.", write: "Nous écrire", shop: "Boutique", help: "Aide", legal: "Légal" },
};

const en: typeof fr = {
  meta: {
    title: "Interya — made-to-measure mirrors and wall art in Oujda",
    description:
      "A decoration workshop in Oujda: mirrors, stands and framed art, ready to hang or made to measure. Compose your piece and book a showroom visit.",
  },
  nav: { ways: "Ordering", custom: "Made to measure", rooms: "Ideas", book: "Book a visit", skip: "Skip to content", design3d: "Design in 3D", main: "Main", hello: "Hello Interya!" },
  hero: {
    h1: ["The mirror ", "your wall", " was waiting for."],
    sub: "A decoration workshop in Oujda. Mirrors, stands and framed art: pick a piece that is ready to hang, or compose your own.",
    primary: "Compose my mirror",
    secondary: "Visit the showroom",
    pause: "Pause the animation",
    play: "Play the animation",
    alt: "Drawing of a mirror that changes shape",
  },
  journey: {
    h2: "From the workshop to your wall",
    steps: [
      { t: "The sketch", d: "We start from your wall: its measurements, its light, what you want to see in it." },
      { t: "The cut", d: "The glass is cut to the shape and size you chose." },
      { t: "The frame", d: "Brushed brass, light oak, walnut or matt black metal, assembled by hand." },
      { t: "The hanging", d: "We deliver, fix it and set the height. All that is left for you is to look." },
    ],
    alt: "A sketch becomes a sheet of glass, then a framed mirror, then a mirror hung above a console table",
  },
  ways: {
    h2: "Three ways to order",
    items: [
      { t: "Ready to hang", d: "Mirrors, stands and framed art in stock at the showroom, delivered and hung at your home.", a: "See the ideas", href: "#pieces" },
      { t: "Made to measure", d: "Your shape, your size, your frame. You see the piece before we make it.", a: "Compose a piece", href: "#sur-mesure" },
      { t: "Trade", d: "Hotels, cafés, salons, architects: series, special formats and on-site fitting.", a: "Request a quote", href: "#rendez-vous" },
    ],
  },
  config: {
    h2: "Compose your mirror",
    sub: "Change the shape, the frame and the glass. The drawing follows.",
    shape: "Shape",
    frame: "Frame",
    glass: "Glass",
    options: "Options",
    shapes: { arch: "Arch", round: "Round", rect: "Rectangle", oval: "Oval", capsule: "Capsule", organic: "Organic", wavy: "Wavy", sun: "Sun" },
    frames: { brass: "Brushed brass", oak: "Light oak", walnut: "Walnut", black: "Matt black" },
    glasses: { clear: "Clear", bronze: "Bronze", smoked: "Smoked" },
    led: "LED lighting",
    fog: "Anti-fog",
    summary: (s: string, f: string, g: string, led: boolean, fog: boolean) =>
      `${s} mirror, ${f.toLowerCase()} frame, ${g.toLowerCase()} glass${led ? ", LED lighting" : ""}${fog ? ", anti-fog" : ""}.`,
    cta: "Request a quote for this piece",
    subject: "Made-to-measure mirror quote",
    alt: "Drawn preview of the composed mirror",
    open3d: "See this mirror in 3D",
  },
  studio: {
    title: "3D configurator — Interya",
    description: "Compose your mirror in 3D and place it in a bathroom, a living room, an office or a hair salon. Shape, size, frame, glass, LED.",
    h1: "Your mirror, to your measurements",
    groups: { place: "The place", shape: "Shape and size", finish: "Frame and glass", light: "Lighting", position: "Position", people: "Me in front of it" },
    room: "Room",
    rooms: { living: "Living room", hall: "Hallway", bath: "Bathroom", bedroom: "Bedroom", office: "Office", salon: "Hair salon", shop: "Shop" },
    wall: "Wall colour",
    custom: {
      name: "Your design",
      legend: "Your own shape",
      intro: "Upload the outline as an SVG or DXF file. The file stays on your device.",
      file: "Upload an SVG or DXF",
      ready: (w: number, h: number) => `Your shape is ready: ${w} × ${h} cm.`,
      widened: {
        size: (w: number) => `Set to ${w} cm wide to stay within the sizes we make.`,
      },
      preview: "Shape preview",
      previewHint: "Light: the outline read from the file. Dark: the shape that will be cut.",
      atSize: (w: number, h: number) => `${w} × ${h} cm.`,
      several: (n: number) => `The file holds ${n} separate shapes: pick the one for the mirror.`,
      shapeN: (i: number) => `Shape ${i}`,
      gaps: (n: number) => (n === 1 ? "A small gap in the outline was closed." : `${n} small gaps in the outline were closed.`),
      specks: (n: number) => (n === 1 ? "A stray speck was ignored." : `${n} stray specks were ignored.`),
      smoothed: (n: number) => (n === 1 ? "An inside curve too tight for the bit was smoothed: it is marked in colour." : `${n} inside curves too tight for the bit were smoothed: they are marked in colour.`),
      use: "Use this shape",
      problems: {
        empty: "No outline found.",
        unreadable: "This file is not a readable SVG or DXF.",
        big: "This file is too large: 2 MB at most.",
        open: "The outline is not closed, and the gap is too wide to close on its own.",
        pieces: (n: number) => `The drawing has ${n} separate pieces: a mirror is cut in one piece.`,
        crossing: "The outline crosses itself: a mirror cannot be cut that way.",
        radius: "Some inside curves are too tight for the bit and cannot be smoothed.",
        size: "These proportions fit no size we can make on this wall.",
      },
    },
    wallSize: "Your wall",
    wallW: "Width",
    wallH: "Floor to ceiling",
    wallNote: (w: [string, string], h: [string, string]) => `Type in your own: ${w[0]} to ${w[1]} wide, ${h[0]} to ${h[1]} high.`,
    walls: { cream: "Off-white", linen: "Linen", sage: "Sage", clay: "Terracotta", mist: "Mist blue", charcoal: "Charcoal" },
    dimensions: "Size",
    width: "Width",
    height: "Height",
    diameterLabel: "Diameter",
    rotate: "Swap width and height",
    qty: "Number of mirrors",
    qtyLabel: "Quantity",
    noFrame: "No frame",
    thickness: "Frame width",
    thicknesses: { thin: "Thin", regular: "Classic", wide: "Wide" },
    // a frame with its own outline (CON-71)
    outline: "Frame shape",
    outlines: { follow: "Follows the mirror", rect: "Rectangle", square: "Square", rounded: "Rounded corners", round: "Round", oval: "Oval", arch: "Arch", hex: "Hexagon", oct: "Octagon", sun: "Sun", organic: "Organic" },
    outlineHint: "The frame becomes a solid panel of this shape, with the mirror set in it.",
    panelMargin: "Panel",
    panelOf: (cm: number) => `${cm} cm panel`,
    glassSize: "Mirror",
    // frame extras (CON-84)
    fill: "Between mirror and frame",
    fills: { panel: "Solid panel", open: "Open, on spacers" },
    openOf: (cm: number, n: number) => `open frame at ${cm} cm, ${n} spacers`,
    raised: "Raised glass",
    double: "Double line",
    lineHint: "A second, thin line runs inside the frame.",
    ledsPanel: { none: "None", back: "Behind the frame", front: "Around the mirror" },
    bevel: "Bevelled edge",
    leds: { none: "None", back: "Backlit", front: "Front-lit" },
    tone: "Light tone",
    tones: { warm: "Warm", neutral: "Neutral", cool: "Cool" },
    mount: "Mounting",
    mounts: { wall: "Hung on the wall", floor: "Standing on the floor", counter: "On the counter" },
    where: "Position on the wall",
    posX: "Left, right",
    posY: "From the floor",
    steam: "Simulate steam",
    evening: "See it in the evening",
    light: "Light",
    moments: { morning: "Morning", noon: "Midday", golden: "Golden hour", evening: "Evening", night: "Night" },
    backToRoom: "Back to the room",
    download: "Download the image",
    exporting: "Preparing…",
    imageOnly: "Image only",
    downloadNote: "In high definition, with this mirror’s details and link.",
    exportFailed: "The image could not be prepared on this device. Try again, or send us the link.",
    people: {
      person: (n: number) => `Person ${n}`,
      height: "Height",
      presets: { child: "Child", adult: "Adult", tall: "Tall" },
      add: "Add a person",
      remove: "Remove",
      front: "In front of the mirror",
      show: "Show them in the room",
      eye: "See through their eyes",
      stand: (d: string) => `Standing ${d} from the wall, facing the middle of the mirror.`,
      seen: (m: string, s: Seen) => {
        switch (s.kind) {
          case "none": return `At ${m} you don’t see yourself in this mirror.`;
          case "whole": return `At ${m} you see yourself in full, head to toe.`;
          case "top": return `At ${m} you see only the top of your head.`;
          case "span": return `At ${m} you see yourself from ${s.from} to ${s.to}.`;
          case "noFace": return `At ${m} your face is out of the glass: you see from your ${s.from} to your ${s.to}.`;
        }
      },
    },
    dims: "Measurements",
    area: "Glass surface",
    weight: "Estimated weight",
    weightEach: "Weight per mirror",
    weightAll: "Total weight",
    weightNote: "An estimate for 5 mm glass, to be confirmed by the workshop.",
    size: (w: number, h: number) => `${w} × ${h} cm`,
    diameter: (w: number) => `${w} cm in diameter`,
    fromFloor: (y: number) => `${y} cm from the floor`,
    hint: "Drag the room to look around. Drag the mirror to move it.",
    hintWall: "Drag the room to look around, the mirror to move it. Touch it: it swings.",
    view3d: (room: string, shape: string, size: string) => `3D preview: ${shape.toLowerCase()} mirror, ${size}, in the ${room.toLowerCase()}`,
    view3dPiece: (room: string, piece: string) => `3D preview: ${piece.toLowerCase()}, in the ${room.toLowerCase()}`,
    refining: "Refining the room",
    noWebgl: "The 3D preview cannot be shown on this device. Your choices are still included in the quote request.",
  },
  rooms: {
    h2: "A piece for every room",
    items: [
      { t: "The hallway", d: "A brass-framed arch above a slim console table." },
      { t: "The bathroom", d: "A round LED mirror with anti-fog glass." },
      { t: "The living room", d: "A walnut-framed picture at eye level above the sofa." },
    ],
  },
  book: {
    h2: "Come and touch the materials",
    sub: "We take the measurements and choose together, wherever is easiest for you.",
    modes: ["At the showroom, in Oujda", "At your home", "By video call"],
    cta: "Write to the workshop",
    subject: "Appointment request",
    pay: "Pay by card, by bank transfer or on delivery.",
  },
  footer: { place: "Oujda, Morocco", rights: "All rights reserved.", lang: "Language", photos: "Illustration photos: Wikimedia Commons and AI-generated images.",
    marquee: ["Handmade in Oujda", "Mirrors", "Neon", "Wood", "Made to measure"], talk: "Let’s talk about your wall.", write: "Write to us", shop: "Shop", help: "Help", legal: "Legal" },
};

export type Dict = typeof fr;
export const dicts: Record<Locale, Dict> = { fr, en };

/** A shape's name, the visitor's own design included. */
export const shapeName = (t: Dict, shape: ShapeId | "custom") => (shape === "custom" ? t.studio.custom.name : t.config.shapes[shape]);
