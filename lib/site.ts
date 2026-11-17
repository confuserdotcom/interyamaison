export const locales = ["fr", "en"] as const;
export type Locale = (typeof locales)[number];

// TODO(client): replace with the real address before launch.
export const CONTACT_EMAIL = "bonjour@interyamaison.example";

export const shapeIds = ["arch", "round", "rect", "oval", "organic", "sun"] as const;
export type ShapeId = (typeof shapeIds)[number];
export const frameIds = ["brass", "oak", "walnut", "black"] as const;
export type FrameId = (typeof frameIds)[number];
export const glassIds = ["clear", "bronze", "smoked"] as const;
export type GlassId = (typeof glassIds)[number];

const fr = {
  meta: {
    title: "Interya Maison — miroirs et tableaux sur mesure à Oujda",
    description:
      "Atelier de décoration à Oujda : miroirs, supports et tableaux prêts à poser ou sur mesure. Composez votre pièce et prenez rendez-vous au showroom.",
  },
  nav: { ways: "Commander", custom: "Sur mesure", rooms: "Inspirations", book: "Prendre rendez-vous", skip: "Aller au contenu" },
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
    shapes: { arch: "Arche", round: "Ronde", rect: "Rectangle", oval: "Ovale", organic: "Organique", sun: "Soleil" },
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
    title: "Configurateur 3D — Interya Maison",
    description: "Composez votre miroir en 3D : forme, dimensions, cadre, verre, éclairage LED et pose. Tournez autour et demandez un devis.",
    h1: "Votre miroir, à vos mesures",
    dimensions: "Dimensions",
    width: "Largeur",
    height: "Hauteur",
    diameterLabel: "Diamètre",
    mount: "Pose",
    mounts: { wall: "Accroché au mur", floor: "Posé au sol" },
    steam: "Simuler la buée d’une douche",
    area: "Surface de verre",
    weight: "Poids estimé",
    weightNote: "Estimation pour un verre de 5 mm, à confirmer à l’atelier.",
    size: (w: number, h: number) => `${w} × ${h} cm`,
    diameter: (w: number) => `${w} cm de diamètre`,
    hint: "Faites glisser pour tourner autour.",
    hintWall: "Faites glisser pour tourner autour. Touchez le miroir : il se balance.",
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
  footer: { place: "Oujda, Maroc", rights: "Tous droits réservés.", lang: "Langue" },
};

const en: typeof fr = {
  meta: {
    title: "Interya Maison — made-to-measure mirrors and wall art in Oujda",
    description:
      "A decoration workshop in Oujda: mirrors, stands and framed art, ready to hang or made to measure. Compose your piece and book a showroom visit.",
  },
  nav: { ways: "Ordering", custom: "Made to measure", rooms: "Ideas", book: "Book a visit", skip: "Skip to content" },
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
    shapes: { arch: "Arch", round: "Round", rect: "Rectangle", oval: "Oval", organic: "Organic", sun: "Sun" },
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
    title: "3D configurator — Interya Maison",
    description: "Compose your mirror in 3D: shape, size, frame, glass, LED lighting and mounting. Look around it and request a quote.",
    h1: "Your mirror, to your measurements",
    dimensions: "Size",
    width: "Width",
    height: "Height",
    diameterLabel: "Diameter",
    mount: "Mounting",
    mounts: { wall: "Hung on the wall", floor: "Standing on the floor" },
    steam: "Simulate steam from a shower",
    area: "Glass surface",
    weight: "Estimated weight",
    weightNote: "An estimate for 5 mm glass, to be confirmed by the workshop.",
    size: (w: number, h: number) => `${w} × ${h} cm`,
    diameter: (w: number) => `${w} cm in diameter`,
    hint: "Drag to look around.",
    hintWall: "Drag to look around. Touch the mirror: it swings.",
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
  footer: { place: "Oujda, Morocco", rights: "All rights reserved.", lang: "Language" },
};

export type Dict = typeof fr;
export const dicts: Record<Locale, Dict> = { fr, en };
