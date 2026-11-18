import { DEFAULT_SPEC, type MirrorSpec, enterRoom, normalize, toQuery } from "./mirror";
import type { RoomId } from "./rooms";
import type { Locale } from "./site";

/**
 * One page per room. The address is the same in every language; each page
 * opens the 3D configurator already set up for that room.
 */
export const roomSlugs = ["salle-de-bain", "entree", "salon", "chambre", "bureau", "salon-de-coiffure", "commerces"] as const;
export type RoomSlug = (typeof roomSlugs)[number];

/** which 3D room each page opens */
export const ROOM_OF: Record<RoomSlug, RoomId> = {
  "salle-de-bain": "bath",
  entree: "hall",
  salon: "living",
  chambre: "bedroom",
  bureau: "office",
  "salon-de-coiffure": "salon",
  commerces: "shop",
};

type Item = { t: string; d: string };
/** a starting point: the drawing and the configurator use the same settings */
export type Idea = { t: string; d: string; spec: Partial<MirrorSpec> };
export type RoomPage = {
  title: string;
  description: string;
  h1: string;
  lede: string;
  tips: Item[];
  ideas: Idea[];
};

export const ideaSpec = (slug: RoomSlug, idea: Idea): MirrorSpec =>
  normalize({ ...enterRoom(DEFAULT_SPEC, ROOM_OF[slug]), ...idea.spec });

export const configLink = (lang: Locale, slug: RoomSlug, idea?: Idea) =>
  `/${lang}/configurateur?${toQuery(idea ? ideaSpec(slug, idea) : enterRoom(DEFAULT_SPEC, ROOM_OF[slug]))}`;

const fr: { index: { title: string; description: string; h1: string; lede: string; open: string }; ui: Record<string, string>; rooms: Record<RoomSlug, RoomPage> } = {
  index: {
    title: "Inspirations par pièce",
    description: "Quel miroir pour quelle pièce : salle de bain, entrée, salon, chambre, bureau, salon de coiffure et commerces. Conseils de hauteur et idées à composer en 3D.",
    h1: "Un miroir pour chaque pièce",
    lede: "Chaque pièce a ses règles : la hauteur, la lumière, l’humidité, ce qu’on veut y voir. Choisissez la vôtre, on vous montre par où commencer.",
    open: "Voir la pièce",
  },
  ui: {
    tipsH: "Ce qu’on regarde avant de choisir",
    lightsH: "Allumez la salle de bain",
    lightsSub: "Faites défiler : le miroir s’allume, puis passez d’une lumière froide à une lumière chaude. Les trois teintes se choisissent dans le configurateur.",
    lightsTones: "Froide|Neutre|Chaude",
    lightsCta: "Composer avec cette lumière",
    lightsAlt: "Dessin d’une salle de bain sombre où un miroir rétroéclairé s’allume au-dessus de la vasque",
    wallH: "Composez le mur du salon",
    wallSub: "Faites défiler : le soleil se pose au centre, les tableaux de part et d’autre. L’ensemble fait environ deux tiers de la largeur du canapé, centré vers 1,50 m du sol.",
    wallCta: "Composer le soleil en 3D",
    wallAlt: "Dessin d’un mur de salon au-dessus d’un canapé : un miroir soleil au centre et deux tableaux de chaque côté",
    wallSofa: "≈ 2/3 du canapé",
    wallHeight: "1,50 m",
    ideasH: "Trois idées pour commencer",
    ideasSub: "Chaque idée s’ouvre dans le configurateur 3D, déjà réglée. Changez ce que vous voulez.",
    open3d: "Ouvrir en 3D",
    compose: "Composer pour cette pièce",
    photosH: "Sorti de l’atelier",
    othersH: "Les autres pièces",
    subject: "Miroir pour ma pièce",
  },
  rooms: {
    "salle-de-bain": {
      title: "Miroirs de salle de bain",
      description: "Miroirs de salle de bain sur mesure à Oujda : rétroéclairés LED, anti-buée, ronds, organiques ou rectangulaires. Hauteur de pose et conseils.",
      h1: "Miroirs de salle de bain",
      lede: "Une pièce humide, une lumière souvent faible et un miroir qu’on regarde tous les jours de près. L’éclairage et l’anti-buée comptent autant que la forme.",
      tips: [
        { t: "La largeur", d: "En général, un peu moins large que le meuble vasque : quelques centimètres de chaque côté suffisent à l’aérer." },
        { t: "La hauteur", d: "Le bas du miroir à 15–25 cm au-dessus de la vasque, le haut vers 1,90 m pour que tout le monde s’y voie." },
        { t: "La lumière", d: "Une LED en façade éclaire le visage sans ombre ; un rétroéclairage donne une lumière douce sur le mur. Le film anti-buée évite d’essuyer après la douche." },
      ],
      ideas: [
        { t: "Le rond lumineux", d: "70 cm, sans cadre, rétroéclairé, anti-buée.", spec: { shape: "round", width: 70, frame: "none", led: "back", antifog: true } },
        { t: "L’organique", d: "60 × 80 cm, rétroéclairé chaud, la forme qu’on voit le plus chez nous.", spec: { shape: "organic", width: 60, height: 80, frame: "none", led: "back", antifog: true } },
        { t: "La capsule", d: "50 × 100 cm, cadre noir mat, LED neutre en façade.", spec: { shape: "oval", width: 50, height: 100, frame: "black", thickness: "thin", led: "front", tone: "neutral", antifog: true } },
      ],
    },
    entree: {
      title: "Miroirs d’entrée",
      description: "Miroirs pour l’entrée et le couloir : arches au-dessus d’une console, miroirs sur pied pour se voir en entier. Conseils de taille et de hauteur.",
      h1: "Miroirs d’entrée",
      lede: "Le dernier regard avant de sortir, et la première impression en entrant. Un miroir agrandit un couloir étroit et renvoie la lumière de la porte.",
      tips: [
        { t: "Au-dessus d’une console", d: "Un miroir un peu moins large que la console, son bas à 15–20 cm au-dessus du plateau." },
        { t: "Pour se voir en entier", d: "Un miroir sur pied ou fixé bas d’environ 1,60 m de haut suffit pour une personne debout." },
        { t: "La lumière", d: "Face ou à côté d’une source de lumière, il double la clarté du couloir. Évitez qu’il renvoie directement la porte d’entrée si vous préférez." },
      ],
      ideas: [
        { t: "L’arche laiton", d: "80 × 160 cm, cadre laiton brossé, au-dessus de la console.", spec: { shape: "arch", width: 80, height: 160, frame: "brass" } },
        { t: "Le rond chêne", d: "60 cm, cadre chêne clair, pour un couloir étroit.", spec: { shape: "round", width: 60, frame: "oak" } },
        { t: "Le grand organique", d: "70 × 170 cm, posé au sol, pour se voir de la tête aux pieds.", spec: { shape: "organic", width: 70, height: 170, frame: "none", mount: "floor" } },
      ],
    },
    salon: {
      title: "Miroirs et tableaux de salon",
      description: "Miroirs et tableaux pour le salon : au-dessus du canapé ou du buffet, soleil, arches, séries. Comment choisir la taille et la hauteur.",
      h1: "Miroirs et tableaux de salon",
      lede: "Au-dessus du canapé, du buffet ou de la cheminée, c’est souvent la pièce qu’on remarque en premier. Elle donne la mesure du mur.",
      tips: [
        { t: "La proportion", d: "Visez environ les deux tiers de la largeur du meuble en dessous : assez grand pour tenir le mur, sans le déborder." },
        { t: "La hauteur", d: "Le centre de la pièce vers 1,45–1,55 m du sol, ou 20 cm au-dessus du dossier du canapé." },
        { t: "En face de la fenêtre", d: "Un miroir face ou près d’une fenêtre renvoie le jour au fond de la pièce." },
      ],
      ideas: [
        { t: "Le soleil", d: "90 cm, laiton brossé, la pièce qui fait le mur à elle seule.", spec: { shape: "sun", width: 90, frame: "brass" } },
        { t: "Le rectangle noyer", d: "100 × 70 cm, cadre noyer large, au-dessus du buffet.", spec: { shape: "rect", width: 100, height: 70, frame: "walnut", thickness: "wide" } },
        { t: "Le trio", d: "Trois ronds de 45 cm alignés, au-dessus du canapé.", spec: { shape: "round", width: 45, frame: "brass", qty: 3 } },
      ],
    },
    chambre: {
      title: "Miroirs de chambre",
      description: "Miroirs de chambre : grand miroir sur pied, miroir de coiffeuse avec LED, arches. Conseils pour bien le placer.",
      h1: "Miroirs de chambre",
      lede: "Le grand miroir pour s’habiller, celui de la coiffeuse pour se préparer. Dans une chambre, il se fait discret le soir et utile le matin.",
      tips: [
        { t: "Se voir en entier", d: "Un miroir d’au moins 1,50 m de haut, posé au sol contre le mur ou fixé, près de l’armoire." },
        { t: "La coiffeuse", d: "Un miroir à hauteur du visage assis, avec une LED en façade pour se maquiller sans ombre." },
        { t: "La place", d: "Beaucoup préfèrent qu’il ne fasse pas face au lit : sur le côté, il éclaire la pièce sans s’imposer." },
      ],
      ideas: [
        { t: "L’ondulé sur pied", d: "60 × 170 cm, sans cadre, posé au sol.", spec: { shape: "organic", width: 60, height: 170, frame: "none", mount: "floor" } },
        { t: "La coiffeuse", d: "Ovale 50 × 70 cm, cadre laiton fin, LED chaude en façade.", spec: { shape: "oval", width: 50, height: 70, frame: "brass", thickness: "thin", led: "front", tone: "warm" } },
        { t: "L’arche chêne", d: "70 × 140 cm, cadre chêne clair, au-dessus de la commode.", spec: { shape: "arch", width: 70, height: 140, frame: "oak" } },
      ],
    },
    bureau: {
      title: "Miroirs de bureau",
      description: "Miroirs pour le bureau et l’espace de travail : agrandir une petite pièce, apporter de la lumière, sans reflet gênant à l’écran.",
      h1: "Miroirs de bureau",
      lede: "Un petit bureau paraît plus grand, et plus clair, avec un miroir bien placé. Le tout est de le mettre là où il n’éblouit pas l’écran.",
      tips: [
        { t: "Pas derrière l’écran", d: "Placez-le sur un mur perpendiculaire à la fenêtre, pour éviter les reflets dans l’écran et dans la caméra." },
        { t: "En visio", d: "Derrière vous, un miroir renvoie la pièce et parfois l’écran : préférez un tableau à cet endroit." },
        { t: "La sobriété", d: "Rectangle ou arche, cadre fin noir ou chêne : une forme calme pour une pièce où l’on se concentre." },
      ],
      ideas: [
        { t: "Le rectangle noir", d: "60 × 90 cm, cadre noir mat fin.", spec: { shape: "rect", width: 60, height: 90, frame: "black", thickness: "thin" } },
        { t: "L’arche chêne", d: "60 × 120 cm, chêne clair, sur le mur latéral.", spec: { shape: "arch", width: 60, height: 120, frame: "oak" } },
        { t: "Le rond bronze", d: "60 cm, verre bronze, cadre laiton : plus chaud, moins de reflet.", spec: { shape: "round", width: 60, glass: "bronze", frame: "brass" } },
      ],
    },
    "salon-de-coiffure": {
      title: "Miroirs pour salon de coiffure",
      description: "Miroirs de poste pour salons de coiffure et barbiers à Oujda : séries identiques, LED à lumière neutre, pose sur place.",
      h1: "Miroirs pour salon de coiffure",
      lede: "Chaque poste a son miroir, et tous doivent être identiques. La lumière doit montrer la vraie couleur des cheveux. On fabrique et on pose la série entière.",
      tips: [
        { t: "Un miroir par poste", d: "En général 60 à 80 cm de large, le bas vers 90–100 cm du sol pour un client assis." },
        { t: "La vraie couleur", d: "Une LED en façade, à lumière neutre, montre la couleur des cheveux comme à la lumière du jour." },
        { t: "La série", d: "Même forme, même cadre, même hauteur sur tout le mur : on fabrique et on pose tous les miroirs ensemble." },
      ],
      ideas: [
        { t: "Le poste capsule", d: "Trois capsules de 60 × 120 cm, LED neutre en façade.", spec: { shape: "oval", width: 60, height: 120, frame: "black", thickness: "thin", led: "front", tone: "neutral", qty: 3 } },
        { t: "Le poste arche", d: "Deux arches de 70 × 140 cm, laiton, rétroéclairées.", spec: { shape: "arch", width: 70, height: 140, frame: "brass", led: "back", tone: "neutral", qty: 2 } },
        { t: "Le poste rectangle", d: "Quatre rectangles de 50 × 100 cm, sans cadre, LED en façade.", spec: { shape: "rect", width: 50, height: 100, frame: "none", led: "front", tone: "neutral", qty: 4 } },
      ],
    },
    commerces: {
      title: "Miroirs pour commerces, cafés et cabinets",
      description: "Miroirs et décors pour boutiques, cafés, hôtels et cabinets (dentaires, esthétiques) : formes sur mesure découpées à la CNC, logos, séries.",
      h1: "Boutiques, cafés et cabinets",
      lede: "Un miroir de cabine, une pièce signature derrière le comptoir, une forme à l’image du métier : en cabinet dentaire, on a déjà découpé des miroirs en forme de dent.",
      tips: [
        { t: "La pièce signature", d: "Une forme découpée à la CNC à partir de votre logo ou de votre métier : on la voit en photo, on s’en souvient." },
        { t: "La cabine d’essayage", d: "Un miroir posé au sol d’au moins 1,60 m, un peu incliné, pour se voir en entier." },
        { t: "Ouvert au public", d: "Fixations renforcées et verre de sécurité pour les lieux de passage. On pose sur place, hors heures d’ouverture si besoin." },
      ],
      ideas: [
        { t: "La cabine", d: "Organique 70 × 180 cm, posé au sol.", spec: { shape: "organic", width: 70, height: 180, frame: "none", mount: "floor" } },
        { t: "Derrière le comptoir", d: "Soleil de 100 cm, laiton brossé.", spec: { shape: "sun", width: 100, frame: "brass" } },
        { t: "La salle d’attente", d: "Organique rétroéclairé de 80 × 100 cm, comme ceux de nos cabinets.", spec: { shape: "organic", width: 80, height: 100, frame: "none", led: "back", tone: "warm" } },
      ],
    },
  },
};

const en: typeof fr = {
  index: {
    title: "Ideas by room",
    description: "Which mirror for which room: bathroom, hallway, living room, bedroom, office, hair salon and shops. Height advice and ideas to compose in 3D.",
    h1: "A mirror for every room",
    lede: "Every room has its rules: the height, the light, the damp, what you want to see in it. Pick yours and we show you where to start.",
    open: "See the room",
  },
  ui: {
    tipsH: "What we look at before choosing",
    lightsH: "Switch the bathroom on",
    lightsSub: "Scroll: the mirror lights up, then the light goes from cool to warm. All three tones can be picked in the configurator.",
    lightsTones: "Cool|Neutral|Warm",
    lightsCta: "Design with this light",
    lightsAlt: "Drawing of a dark bathroom where a backlit mirror lights up above the basin",
    wallH: "Compose the living-room wall",
    wallSub: "Scroll: the sunburst goes up in the middle, the paintings on either side. Together they take about two thirds of the sofa’s width, centred around 1.50 m from the floor.",
    wallCta: "Design the sunburst in 3D",
    wallAlt: "Drawing of a living-room wall above a sofa: a sunburst mirror in the middle and a painting on each side",
    wallSofa: "≈ 2/3 of the sofa",
    wallHeight: "1.50 m",
    ideasH: "Three ideas to start from",
    ideasSub: "Each idea opens in the 3D configurator, already set up. Change whatever you like.",
    open3d: "Open in 3D",
    compose: "Compose for this room",
    photosH: "Out of the workshop",
    othersH: "The other rooms",
    subject: "A mirror for my room",
  },
  rooms: {
    "salle-de-bain": {
      title: "Bathroom mirrors",
      description: "Made-to-measure bathroom mirrors in Oujda: LED backlit, anti-fog, round, organic or rectangular. Fitting height and advice.",
      h1: "Bathroom mirrors",
      lede: "A damp room, often dim, and a mirror you look into closely every day. The lighting and the anti-fog matter as much as the shape.",
      tips: [
        { t: "The width", d: "Usually a little narrower than the vanity unit: a few centimetres on each side is enough to let it breathe." },
        { t: "The height", d: "The bottom 15–25 cm above the basin, the top around 1.90 m so everyone can see themselves." },
        { t: "The light", d: "Front LEDs light the face without shadows; backlighting gives a soft glow on the wall. The anti-fog film saves wiping after a shower." },
      ],
      ideas: [
        { t: "The glowing round", d: "70 cm, frameless, backlit, anti-fog.", spec: { shape: "round", width: 70, frame: "none", led: "back", antifog: true } },
        { t: "The organic", d: "60 × 80 cm, warm backlight, the shape we make most.", spec: { shape: "organic", width: 60, height: 80, frame: "none", led: "back", antifog: true } },
        { t: "The capsule", d: "50 × 100 cm, matt black frame, neutral front LEDs.", spec: { shape: "oval", width: 50, height: 100, frame: "black", thickness: "thin", led: "front", tone: "neutral", antifog: true } },
      ],
    },
    entree: {
      title: "Hallway mirrors",
      description: "Mirrors for the entrance and hallway: arches above a console table, standing mirrors to see yourself in full. Size and height advice.",
      h1: "Hallway mirrors",
      lede: "The last look before going out, and the first impression coming in. A mirror widens a narrow hallway and sends back the light from the door.",
      tips: [
        { t: "Above a console", d: "A mirror a little narrower than the console, its bottom 15–20 cm above the top." },
        { t: "To see yourself in full", d: "A standing mirror, or one hung low, about 1.60 m tall is enough for a standing adult." },
        { t: "The light", d: "Facing or beside a light source, it doubles the brightness of the hallway. Avoid it facing the front door directly if you prefer." },
      ],
      ideas: [
        { t: "The brass arch", d: "80 × 160 cm, brushed brass frame, above the console.", spec: { shape: "arch", width: 80, height: 160, frame: "brass" } },
        { t: "The oak round", d: "60 cm, light oak frame, for a narrow hallway.", spec: { shape: "round", width: 60, frame: "oak" } },
        { t: "The tall organic", d: "70 × 170 cm, standing on the floor, to see yourself head to toe.", spec: { shape: "organic", width: 70, height: 170, frame: "none", mount: "floor" } },
      ],
    },
    salon: {
      title: "Living room mirrors and art",
      description: "Mirrors and framed art for the living room: above the sofa or sideboard, sunburst, arches, sets. How to choose the size and height.",
      h1: "Living room mirrors and art",
      lede: "Above the sofa, the sideboard or the fireplace, it is often the piece people notice first. It sets the scale of the wall.",
      tips: [
        { t: "The proportion", d: "Aim for about two thirds of the width of the furniture below: big enough to hold the wall, without spilling over." },
        { t: "The height", d: "The centre of the piece around 1.45–1.55 m from the floor, or 20 cm above the back of the sofa." },
        { t: "Opposite the window", d: "A mirror facing or near a window carries daylight to the back of the room." },
      ],
      ideas: [
        { t: "The sunburst", d: "90 cm, brushed brass, the piece that holds the wall on its own.", spec: { shape: "sun", width: 90, frame: "brass" } },
        { t: "The walnut rectangle", d: "100 × 70 cm, wide walnut frame, above the sideboard.", spec: { shape: "rect", width: 100, height: 70, frame: "walnut", thickness: "wide" } },
        { t: "The trio", d: "Three 45 cm rounds in a row, above the sofa.", spec: { shape: "round", width: 45, frame: "brass", qty: 3 } },
      ],
    },
    chambre: {
      title: "Bedroom mirrors",
      description: "Bedroom mirrors: tall standing mirrors, dressing-table mirrors with LEDs, arches. Advice on where to place them.",
      h1: "Bedroom mirrors",
      lede: "The tall mirror to get dressed, the dressing-table one to get ready. In a bedroom it stays quiet at night and useful in the morning.",
      tips: [
        { t: "Seeing yourself in full", d: "A mirror at least 1.50 m tall, leaning on the floor or fixed, near the wardrobe." },
        { t: "The dressing table", d: "A mirror at seated face height, with front LEDs to do make-up without shadows." },
        { t: "The spot", d: "Many people prefer it not to face the bed: on the side it brightens the room without taking it over." },
      ],
      ideas: [
        { t: "The standing wave", d: "60 × 170 cm, frameless, standing on the floor.", spec: { shape: "organic", width: 60, height: 170, frame: "none", mount: "floor" } },
        { t: "The dressing table", d: "50 × 70 cm oval, thin brass frame, warm front LEDs.", spec: { shape: "oval", width: 50, height: 70, frame: "brass", thickness: "thin", led: "front", tone: "warm" } },
        { t: "The oak arch", d: "70 × 140 cm, light oak frame, above the chest of drawers.", spec: { shape: "arch", width: 70, height: 140, frame: "oak" } },
      ],
    },
    bureau: {
      title: "Office mirrors",
      description: "Mirrors for the office and workspace: make a small room bigger and brighter, without glare on the screen.",
      h1: "Office mirrors",
      lede: "A small office looks bigger, and brighter, with a well-placed mirror. The trick is to put it where it does not dazzle the screen.",
      tips: [
        { t: "Not behind the screen", d: "Put it on a wall at right angles to the window, to avoid glare on the screen and in the camera." },
        { t: "On video calls", d: "Behind you, a mirror reflects the room and sometimes the screen: a framed picture works better there." },
        { t: "Keep it calm", d: "A rectangle or an arch, a thin black or oak frame: a quiet shape for a room where you concentrate." },
      ],
      ideas: [
        { t: "The black rectangle", d: "60 × 90 cm, thin matt black frame.", spec: { shape: "rect", width: 60, height: 90, frame: "black", thickness: "thin" } },
        { t: "The oak arch", d: "60 × 120 cm, light oak, on the side wall.", spec: { shape: "arch", width: 60, height: 120, frame: "oak" } },
        { t: "The bronze round", d: "60 cm, bronze glass, brass frame: warmer, less glare.", spec: { shape: "round", width: 60, glass: "bronze", frame: "brass" } },
      ],
    },
    "salon-de-coiffure": {
      title: "Hair salon mirrors",
      description: "Station mirrors for hair salons and barbers in Oujda: identical series, neutral LED light, fitted on site.",
      h1: "Hair salon mirrors",
      lede: "Every station has its mirror, and they must all match. The light has to show the true colour of the hair. We make and fit the whole series.",
      tips: [
        { t: "One mirror per station", d: "Usually 60 to 80 cm wide, the bottom around 90–100 cm from the floor for a seated client." },
        { t: "True colour", d: "Front LEDs with neutral light show hair colour as it looks in daylight." },
        { t: "The series", d: "Same shape, same frame, same height along the wall: we make and fit all the mirrors together." },
      ],
      ideas: [
        { t: "The capsule station", d: "Three 60 × 120 cm capsules, neutral front LEDs.", spec: { shape: "oval", width: 60, height: 120, frame: "black", thickness: "thin", led: "front", tone: "neutral", qty: 3 } },
        { t: "The arch station", d: "Two 70 × 140 cm arches, brass, backlit.", spec: { shape: "arch", width: 70, height: 140, frame: "brass", led: "back", tone: "neutral", qty: 2 } },
        { t: "The rectangle station", d: "Four 50 × 100 cm rectangles, frameless, front LEDs.", spec: { shape: "rect", width: 50, height: 100, frame: "none", led: "front", tone: "neutral", qty: 4 } },
      ],
    },
    commerces: {
      title: "Mirrors for shops, cafés and clinics",
      description: "Mirrors and decor for shops, cafés, hotels and clinics (dental, beauty): custom shapes cut on the CNC, logos, series.",
      h1: "Shops, cafés and clinics",
      lede: "A fitting-room mirror, a signature piece behind the counter, a shape that speaks of the trade: for dental clinics we have already cut tooth-shaped mirrors.",
      tips: [
        { t: "The signature piece", d: "A shape cut on the CNC from your logo or your trade: people photograph it and remember it." },
        { t: "The fitting room", d: "A floor mirror at least 1.60 m tall, slightly tilted, to see yourself in full." },
        { t: "Open to the public", d: "Reinforced fixings and safety glass for busy places. We fit on site, outside opening hours if needed." },
      ],
      ideas: [
        { t: "The fitting room", d: "70 × 180 cm organic, standing on the floor.", spec: { shape: "organic", width: 70, height: 180, frame: "none", mount: "floor" } },
        { t: "Behind the counter", d: "A 100 cm sunburst, brushed brass.", spec: { shape: "sun", width: 100, frame: "brass" } },
        { t: "The waiting room", d: "An 80 × 100 cm backlit organic, like the ones in our clinics.", spec: { shape: "organic", width: 80, height: 100, frame: "none", led: "back", tone: "warm" } },
      ],
    },
  },
};

export const roomPages: Record<Locale, typeof fr> = { fr, en };
