import type { Locale } from "./site";

/** The content pages, by their address. The same address serves every language. */
export const pageIds = ["atelier", "sur-mesure", "professionnels", "showroom", "faq", "livraison", "entretien"] as const;
export type PageId = (typeof pageIds)[number];

type Item = { t: string; d: string };
type QA = { q: string; a: string };

const fr = {
  nav: {
    configure: "Configurer",
    atelier: "L’atelier",
    custom: "Sur mesure & CNC",
    pros: "Professionnels",
    showroom: "Showroom",
    menu: "Menu",
  },
  footer: {
    cols: [
      { h: "La maison", links: ["atelier", "showroom", "professionnels"] as PageId[] },
      { h: "Créer", links: ["sur-mesure"] as PageId[] },
      { h: "Aide", links: ["faq", "livraison", "entretien"] as PageId[] },
    ],
    configure: "Configurer un miroir en 3D",
    write: "Écrire à l’atelier",
  },
  process: {
    h2: "Comment naît un miroir",
    sub: "Quatre étapes, du mètre ruban au crochet. Chaque pièce passe par les mêmes mains.",
    steps: [
      { t: "On mesure", d: "Chez vous, au showroom ou à partir de vos cotes. On note le mur, la lumière, la hauteur des meubles." },
      { t: "On découpe", d: "La forme est tracée puis découpée à la machine numérique : une arche reste une arche, au millimètre." },
      { t: "On finit", d: "Cadre, chanfrein, LED, anti-buée : tout est monté et vérifié à l’atelier avant de partir." },
      { t: "On pose", d: "On livre emballé avec soin, on choisit les fixations selon votre mur et on accroche." },
    ] as Item[],
  },
  cta: {
    h2: "Une idée, un mur, une cote ?",
    sub: "Envoyez-nous ce que vous avez : une photo, un croquis, deux mesures. On vous répond avec une proposition.",
    write: "Écrire à l’atelier",
    whatsapp: "Écrire sur WhatsApp",
    configure: "Composer en 3D",
    subject: "Demande d’information",
  },
  notFound: {
    title: "Page introuvable",
    h1: "Ce cadre est vide.",
    sub: "La page que vous cherchez n’existe pas, ou plus. Le reste de la maison est toujours là.",
    home: "Retour à l’accueil",
  },
  pages: {
    atelier: {
      title: "L’atelier",
      description: "L’atelier Interya Maison à Oujda : comment nous mesurons, découpons, finissons et posons chaque miroir.",
      h1: "L’atelier, à Oujda",
      lede: "Ici, on dessine, on découpe et on monte des miroirs, des supports et des tableaux. Pas de catalogue d’usine : chaque pièce est pensée pour un mur.",
      valuesH: "Ce qui compte pour nous",
      values: [
        { t: "Fait ici", d: "La découpe, l’assemblage et les finitions se font à l’atelier. On sait d’où vient chaque pièce." },
        { t: "À la bonne mesure", d: "Un miroir trop petit flotte, trop grand écrase. On cherche la taille juste pour la pièce." },
        { t: "Fait pour durer", d: "Des fixations adaptées au mur, des matières qu’on sait entretenir, et un atelier joignable après la pose." },
      ] as Item[],
      toolsH: "Nos outils",
      tools: [
        { t: "La machine numérique", d: "Elle découpe les formes que l’on dessine : arches, ronds, formes libres, lettres, motifs." },
        { t: "L’établi de finition", d: "Cadres, chanfreins, collages et câblage des LED : le travail qui se voit de près." },
        { t: "Le showroom", d: "Les échantillons de cadres, de verres et de lumières, pour choisir en vrai." },
      ] as Item[],
    },
    "sur-mesure": {
      title: "Sur mesure & découpe CNC",
      description: "Formes libres, enseignes, panneaux décoratifs : envoyez votre dessin ou votre fichier, l’atelier le découpe à la machine.",
      h1: "Votre forme, découpée à la machine",
      lede: "Une arche aux proportions précises, une enseigne pour votre boutique, un panneau ajouré : si ça se dessine, on peut sans doute le découper.",
      makeH: "Ce qu’on fabrique",
      make: [
        { t: "Miroirs de forme libre", d: "Arches, vagues, galets, soleils : le support est découpé à la forme exacte du verre." },
        { t: "Enseignes et lettres", d: "Le nom de votre commerce, en relief, pour la façade ou le comptoir." },
        { t: "Panneaux ajourés", d: "Motifs géométriques pour une tête de lit, une cloison ou un plafond." },
        { t: "Têtes de lit", d: "Une forme douce, un cadre, un miroir intégré : pensée pour votre chambre." },
        { t: "Étagères et supports", d: "Consoles, tablettes et supports assortis à votre miroir." },
        { t: "Pièces pour professionnels", d: "Séries identiques pour un hôtel, un salon ou un bureau." },
      ] as Item[],
      howH: "Comment ça se passe",
      how: [
        { t: "Vous envoyez", d: "Un fichier, un croquis coté, ou même une photo d’inspiration." },
        { t: "On vérifie et on chiffre", d: "On contrôle les dimensions et la faisabilité, puis on vous envoie un devis." },
        { t: "On découpe et on livre", d: "Après votre accord, la pièce est fabriquée, finie et livrée ou posée." },
      ] as Item[],
      filesH: "Les fichiers qu’on lit",
      files: [
        { t: "DXF", d: "Le format standard des dessins techniques." },
        { t: "SVG", d: "Le dessin vectoriel du web, exporté depuis la plupart des logiciels." },
        { t: "PDF vectoriel ou AI", d: "Depuis Illustrator, Inkscape ou Canva (en PDF vectoriel)." },
        { t: "Un croquis coté", d: "Pas de fichier ? Un dessin à la main avec les mesures suffit, on le redessine." },
      ] as Item[],
      filesNote: "On prépare nous-mêmes les trajectoires de la machine : on ne lance jamais un fichier de commande machine (G-code) envoyé de l’extérieur. Le dépôt de fichier en ligne arrive bientôt ; en attendant, envoyez-le par e-mail.",
      send: "Envoyer mon fichier",
      subject: "Projet sur mesure (fichier joint)",
    },
    professionnels: {
      title: "Professionnels",
      description: "Miroirs et décoration pour hôtels, salons de coiffure, cafés, bureaux et architectes : séries, prise de mesures et pose.",
      h1: "Pour les hôtels, salons et bureaux",
      lede: "Dix miroirs identiques pour un salon de coiffure, une enseigne pour un café, des chambres d’hôtel assorties : on travaille aussi en série, avec un seul interlocuteur du devis à la pose.",
      forH: "Avec qui on travaille",
      for: [
        { t: "Hôtels et riads", d: "Chambres et salles de bain assorties, entrées, couloirs." },
        { t: "Salons de coiffure et barbiers", d: "Postes de coiffage en série, miroirs éclairés, enseigne." },
        { t: "Cafés et restaurants", d: "Murs miroirs, enseignes, panneaux décoratifs." },
        { t: "Bureaux et cabinets", d: "Accueil, salles de réunion, sanitaires." },
        { t: "Architectes et décorateurs", d: "On fabrique vos dessins, dans vos cotes et vos matières." },
      ] as Item[],
      whyH: "Ce qu’on vous apporte",
      why: [
        { t: "Des séries vraiment identiques", d: "La découpe à la machine garantit la même forme, pièce après pièce." },
        { t: "La prise de mesures sur place", d: "On vient voir les murs avant de fabriquer." },
        { t: "La pose", d: "Livraison et accrochage, en respectant vos horaires d’ouverture." },
        { t: "Un seul interlocuteur", d: "Du premier croquis à la dernière vis." },
      ] as Item[],
      ask: "Demander un devis projet",
      subject: "Projet professionnel",
      body: "Type d’établissement :\nVille :\nNombre de pièces :\nDélai souhaité :\n",
    },
    showroom: {
      title: "Showroom",
      description: "Le showroom Interya Maison à Oujda : voyez les cadres, les verres et les lumières en vrai, et préparez votre projet avec l’atelier.",
      h1: "Venez voir et toucher",
      lede: "Un écran ne rend ni le grain du noyer, ni la chaleur du laiton, ni la teinte d’un verre bronze. Au showroom, on choisit en vrai.",
      whatH: "Ce que vous y trouverez",
      what: [
        { t: "Les échantillons", d: "Cadres, verres, chanfreins et tons de LED, côte à côte." },
        { t: "Des pièces prêtes à poser", d: "À emporter le jour même quand elles sont en stock." },
        { t: "L’atelier, pour vos questions", d: "Apportez vos mesures et une photo du mur : on dessine ensemble." },
      ] as Item[],
      whereH: "Où et quand",
      address: "Adresse",
      hours: "Horaires",
      soon: "Communiqués très bientôt. Écrivez-nous en attendant, on vous répond vite.",
      directions: "Itinéraire",
      bring: "À apporter : les mesures du mur, une photo de la pièce, et vos envies.",
      book: "Prévenir de ma visite",
      subject: "Visite du showroom",
    },
    faq: {
      title: "Questions fréquentes",
      description: "Délais, livraison, pose, verre, LED, anti-buée, entretien et paiement : les réponses de l’atelier.",
      h1: "Vos questions",
      lede: "Les réponses aux questions qu’on nous pose le plus souvent. La vôtre n’y est pas ? Écrivez-nous.",
      groups: [
        {
          h: "Commande et délais",
          items: [
            { q: "Faut-il venir au showroom pour commander ?", a: "Non. Vous pouvez composer votre miroir en ligne et nous envoyer la demande, venir au showroom, ou nous recevoir chez vous pour la prise de mesures." },
            { q: "Combien de temps pour un miroir sur mesure ?", a: "Cela dépend de la forme, des finitions et de la saison. Le délai est indiqué sur le devis, avant toute commande." },
            { q: "Puis-je voir mon miroir avant qu’il soit fabriqué ?", a: "Oui : le configurateur 3D montre la forme, la taille et la finition dans une pièce, et on peut vous envoyer un dessin coté avant la découpe." },
          ] as QA[],
        },
        {
          h: "Livraison et pose",
          items: [
            { q: "Livrez-vous en dehors d’Oujda ?", a: "Oui, partout au Maroc, dans un emballage renforcé. Le tarif et le délai dépendent de la ville et sont indiqués sur le devis." },
            { q: "Pouvez-vous accrocher le miroir ?", a: "Oui, à Oujda et dans les environs. On choisit les fixations selon votre mur : plâtre, brique ou béton ne se percent pas pareil." },
            { q: "Mon mur peut-il porter un grand miroir ?", a: "Le configurateur donne une estimation du poids. On vérifie le mur avant la pose et on adapte les chevilles en conséquence." },
          ] as QA[],
        },
        {
          h: "Verre, lumière et buée",
          items: [
            { q: "Quelle différence entre verre clair, bronze et fumé ?", a: "Le clair reflète fidèlement. Le bronze réchauffe les tons, le fumé les adoucit et donne de la profondeur : venez les comparer au showroom." },
            { q: "Comment fonctionne l’anti-buée ?", a: "Un film chauffant collé au dos du miroir garde le verre clair après la douche. Il se branche avec l’éclairage." },
            { q: "Rétroéclairage ou bandeau LED ?", a: "Le rétroéclairage diffuse un halo sur le mur, doux et décoratif. Le bandeau éclaire le visage : plus utile pour se maquiller ou se raser." },
          ] as QA[],
        },
        {
          h: "Entretien et paiement",
          items: [
            { q: "Comment nettoyer mon miroir ?", a: "Un chiffon microfibre légèrement humide suffit. Évitez de vaporiser directement sur les bords : voir notre page entretien." },
            { q: "Comment payer ?", a: "Par carte, par virement ou à la livraison. Les conditions exactes figurent sur le devis." },
          ] as QA[],
        },
      ],
    },
    livraison: {
      title: "Livraison et pose",
      description: "Livraison partout au Maroc et pose à Oujda : emballage, fixations adaptées au mur, et ce qu’il faut préparer.",
      h1: "Livraison et pose",
      lede: "Un miroir voyage mal quand il est mal emballé, et tombe quand il est mal fixé. On s’occupe des deux.",
      blocks: [
        { t: "À Oujda et dans les environs", d: "On livre nous-mêmes, et on peut accrocher le miroir le jour de la livraison." },
        { t: "Partout au Maroc", d: "Expédition par transporteur, dans un emballage renforcé pensé pour le verre." },
        { t: "Des fixations adaptées", d: "Plâtre, brique, béton, carrelage : chaque mur a ses chevilles. On les choisit selon le poids estimé du miroir." },
        { t: "Les tarifs et délais", d: "Ils dépendent de la ville et de la taille, et sont toujours indiqués sur le devis avant de commander." },
      ] as Item[],
      prepH: "Avant notre passage",
      prep: [
        "Libérez l’accès au mur et le passage jusqu’à lui.",
        "Indiquez-nous s’il y a des tuyaux ou des câbles dans le mur.",
        "Pour un miroir éclairé : une prise ou une arrivée électrique à proximité.",
      ],
    },
    entretien: {
      title: "Entretien",
      description: "Comment entretenir un miroir, un cadre en bois, en laiton ou en métal noir, l’éclairage LED et l’anti-buée.",
      h1: "Prendre soin de vos pièces",
      lede: "Quelques gestes simples, et votre miroir garde son éclat pendant des années.",
      items: [
        { t: "Le verre", d: "Microfibre légèrement humide, ou un nettoyant vitre sans ammoniaque appliqué sur le chiffon, jamais directement sur le miroir : le liquide qui coule sur les bords peut abîmer le tain." },
        { t: "Le cadre en bois", d: "Un chiffon sec. De temps en temps, une cire incolore pour nourrir le chêne ou le noyer." },
        { t: "Le laiton", d: "Un chiffon doux et sec. Le laiton se patine avec le temps : c’est voulu, et c’est beau." },
        { t: "Le métal noir", d: "Un chiffon humide puis sec. Évitez les éponges abrasives." },
        { t: "La lumière LED", d: "Coupez le courant avant de nettoyer autour du bandeau. Les LED durent des années ; en cas de panne, l’atelier les remplace." },
        { t: "L’anti-buée", d: "Allumez-le pendant la douche, pas besoin de le laisser en marche le reste du temps." },
      ] as Item[],
    },
  },
};

export type PagesDict = typeof fr;

const en: PagesDict = {
  nav: {
    configure: "Configure",
    atelier: "The workshop",
    custom: "Custom & CNC",
    pros: "For business",
    showroom: "Showroom",
    menu: "Menu",
  },
  footer: {
    cols: [
      { h: "The house", links: ["atelier", "showroom", "professionnels"] },
      { h: "Create", links: ["sur-mesure"] },
      { h: "Help", links: ["faq", "livraison", "entretien"] },
    ],
    configure: "Configure a mirror in 3D",
    write: "Write to the workshop",
  },
  process: {
    h2: "How a mirror is made",
    sub: "Four steps, from tape measure to wall hook. Every piece goes through the same hands.",
    steps: [
      { t: "We measure", d: "At your place, at the showroom or from your own measurements. We note the wall, the light and the furniture." },
      { t: "We cut", d: "The shape is drawn and cut on the CNC machine: an arch stays an arch, to the millimetre." },
      { t: "We finish", d: "Frame, bevel, LED, anti-fog: everything is fitted and checked in the workshop before it leaves." },
      { t: "We hang it", d: "We deliver it carefully packed, choose fixings for your wall and hang it." },
    ],
  },
  cta: {
    h2: "An idea, a wall, a measurement?",
    sub: "Send us whatever you have: a photo, a sketch, two measurements. We reply with a proposal.",
    write: "Write to the workshop",
    whatsapp: "Message on WhatsApp",
    configure: "Design it in 3D",
    subject: "Enquiry",
  },
  notFound: {
    title: "Page not found",
    h1: "This frame is empty.",
    sub: "The page you are looking for does not exist, or no longer does. The rest of the house is still here.",
    home: "Back to the home page",
  },
  pages: {
    atelier: {
      title: "The workshop",
      description: "The Interya Maison workshop in Oujda: how we measure, cut, finish and hang every mirror.",
      h1: "The workshop, in Oujda",
      lede: "Here we draw, cut and assemble mirrors, stands and framed art. No factory catalogue: every piece is designed for a wall.",
      valuesH: "What matters to us",
      values: [
        { t: "Made here", d: "Cutting, assembly and finishing all happen in the workshop. We know where every piece comes from." },
        { t: "The right size", d: "Too small and a mirror floats, too large and it overwhelms. We look for the right size for the room." },
        { t: "Made to last", d: "Fixings suited to the wall, materials we know how to care for, and a workshop you can reach after fitting." },
      ],
      toolsH: "Our tools",
      tools: [
        { t: "The CNC machine", d: "It cuts the shapes we draw: arches, circles, free forms, letters, patterns." },
        { t: "The finishing bench", d: "Frames, bevels, bonding and LED wiring: the work you see up close." },
        { t: "The showroom", d: "Samples of frames, glass and light, so you can choose in person." },
      ],
    },
    "sur-mesure": {
      title: "Custom & CNC cutting",
      description: "Free-form mirrors, signs, decorative panels: send us your drawing or file and the workshop cuts it on the machine.",
      h1: "Your shape, cut by machine",
      lede: "An arch in exact proportions, a sign for your shop, a pierced panel: if it can be drawn, we can most likely cut it.",
      makeH: "What we make",
      make: [
        { t: "Free-form mirrors", d: "Arches, waves, pebbles, suns: the backing is cut to the exact shape of the glass." },
        { t: "Signs and letters", d: "Your shop’s name in relief, for the front or the counter." },
        { t: "Pierced panels", d: "Geometric patterns for a headboard, a partition or a ceiling." },
        { t: "Headboards", d: "A soft shape, a frame, a built-in mirror: designed for your bedroom." },
        { t: "Shelves and stands", d: "Consoles, shelves and stands to match your mirror." },
        { t: "Pieces for business", d: "Identical series for a hotel, a salon or an office." },
      ],
      howH: "How it works",
      how: [
        { t: "You send", d: "A file, a sketch with measurements, or even an inspiration photo." },
        { t: "We check and quote", d: "We check the dimensions and feasibility, then send you a quote." },
        { t: "We cut and deliver", d: "Once you agree, the piece is made, finished and delivered or fitted." },
      ],
      filesH: "Files we read",
      files: [
        { t: "DXF", d: "The standard format for technical drawings." },
        { t: "SVG", d: "The web’s vector format, exported by most design software." },
        { t: "Vector PDF or AI", d: "From Illustrator, Inkscape or Canva (as a vector PDF)." },
        { t: "A sketch with measurements", d: "No file? A hand drawing with dimensions is enough; we redraw it." },
      ],
      filesNote: "We prepare the machine paths ourselves: we never run a machine command file (G-code) sent from outside. Online file upload is coming soon; until then, send it by email.",
      send: "Send my file",
      subject: "Custom project (file attached)",
    },
    professionnels: {
      title: "For business",
      description: "Mirrors and decoration for hotels, hair salons, cafés, offices and architects: series, on-site measuring and fitting.",
      h1: "For hotels, salons and offices",
      lede: "Ten identical mirrors for a hair salon, a sign for a café, matching hotel rooms: we also work in series, with one contact from quote to fitting.",
      forH: "Who we work with",
      for: [
        { t: "Hotels and riads", d: "Matching rooms and bathrooms, entrances, corridors." },
        { t: "Hair salons and barbers", d: "Styling stations in series, lit mirrors, signs." },
        { t: "Cafés and restaurants", d: "Mirror walls, signs, decorative panels." },
        { t: "Offices and practices", d: "Reception, meeting rooms, washrooms." },
        { t: "Architects and designers", d: "We make your drawings, to your dimensions and materials." },
      ],
      whyH: "What we bring",
      why: [
        { t: "Truly identical series", d: "Machine cutting gives the same shape, piece after piece." },
        { t: "On-site measuring", d: "We come and see the walls before we make anything." },
        { t: "Fitting", d: "Delivery and hanging, around your opening hours." },
        { t: "One contact", d: "From the first sketch to the last screw." },
      ],
      ask: "Request a project quote",
      subject: "Business project",
      body: "Type of business:\nCity:\nNumber of pieces:\nWanted by:\n",
    },
    showroom: {
      title: "Showroom",
      description: "The Interya Maison showroom in Oujda: see frames, glass and light in person and plan your project with the workshop.",
      h1: "Come and see, come and touch",
      lede: "A screen shows neither the grain of walnut, nor the warmth of brass, nor the tint of bronze glass. At the showroom you choose in person.",
      whatH: "What you will find",
      what: [
        { t: "Samples", d: "Frames, glass, bevels and LED tones, side by side." },
        { t: "Ready-to-hang pieces", d: "To take home the same day when in stock." },
        { t: "The workshop, for your questions", d: "Bring your measurements and a photo of the wall: we draw it together." },
      ],
      whereH: "Where and when",
      address: "Address",
      hours: "Opening hours",
      soon: "Coming very soon. Write to us in the meantime; we reply quickly.",
      directions: "Directions",
      bring: "Bring: the wall measurements, a photo of the room, and your ideas.",
      book: "Let us know you are coming",
      subject: "Showroom visit",
    },
    faq: {
      title: "Questions",
      description: "Lead times, delivery, fitting, glass, LED, anti-fog, care and payment: answers from the workshop.",
      h1: "Your questions",
      lede: "Answers to the questions we hear most. Yours is not here? Write to us.",
      groups: [
        {
          h: "Ordering and lead times",
          items: [
            { q: "Do I need to visit the showroom to order?", a: "No. You can design your mirror online and send us the request, visit the showroom, or have us come to measure at your place." },
            { q: "How long does a made-to-measure mirror take?", a: "It depends on the shape, the finishes and the season. The lead time is on the quote, before you order anything." },
            { q: "Can I see my mirror before it is made?", a: "Yes: the 3D configurator shows the shape, size and finish in a room, and we can send a measured drawing before cutting." },
          ],
        },
        {
          h: "Delivery and fitting",
          items: [
            { q: "Do you deliver outside Oujda?", a: "Yes, everywhere in Morocco, in reinforced packaging. Price and lead time depend on the city and are on the quote." },
            { q: "Can you hang the mirror?", a: "Yes, in and around Oujda. We choose fixings for your wall: plaster, brick and concrete are not drilled the same way." },
            { q: "Can my wall hold a large mirror?", a: "The configurator gives a weight estimate. We check the wall before fitting and choose the plugs to match." },
          ],
        },
        {
          h: "Glass, light and fog",
          items: [
            { q: "What is the difference between clear, bronze and smoked glass?", a: "Clear reflects faithfully. Bronze warms the tones, smoked softens them and adds depth: compare them at the showroom." },
            { q: "How does anti-fog work?", a: "A heating film on the back of the mirror keeps the glass clear after a shower. It is wired with the lighting." },
            { q: "Back light or front LED strip?", a: "Back light casts a soft, decorative halo on the wall. A front strip lights your face: better for make-up or shaving." },
          ],
        },
        {
          h: "Care and payment",
          items: [
            { q: "How do I clean my mirror?", a: "A slightly damp microfibre cloth is enough. Do not spray directly at the edges: see our care page." },
            { q: "How can I pay?", a: "By card, bank transfer or on delivery. The exact terms are on the quote." },
          ],
        },
      ],
    },
    livraison: {
      title: "Delivery and fitting",
      description: "Delivery across Morocco and fitting in Oujda: packaging, fixings suited to the wall, and what to prepare.",
      h1: "Delivery and fitting",
      lede: "A badly packed mirror travels badly, and a badly fixed one falls. We take care of both.",
      blocks: [
        { t: "In and around Oujda", d: "We deliver ourselves, and can hang the mirror on the day of delivery." },
        { t: "Everywhere in Morocco", d: "Shipped by carrier, in reinforced packaging designed for glass." },
        { t: "The right fixings", d: "Plaster, brick, concrete, tiles: every wall needs its own plugs. We choose them by the mirror’s estimated weight." },
        { t: "Prices and lead times", d: "They depend on the city and the size, and are always on the quote before you order." },
      ],
      prepH: "Before we come",
      prep: [
        "Clear access to the wall and the way to it.",
        "Tell us if there are pipes or cables in the wall.",
        "For a lit mirror: a socket or power supply nearby.",
      ],
    },
    entretien: {
      title: "Care",
      description: "How to care for a mirror, a wooden, brass or black metal frame, LED lighting and anti-fog.",
      h1: "Caring for your pieces",
      lede: "A few simple habits, and your mirror keeps its shine for years.",
      items: [
        { t: "The glass", d: "A slightly damp microfibre cloth, or an ammonia-free glass cleaner sprayed on the cloth, never on the mirror: liquid running into the edges can damage the silvering." },
        { t: "Wooden frames", d: "A dry cloth. Now and then, a clear wax to feed the oak or walnut." },
        { t: "Brass", d: "A soft, dry cloth. Brass takes on a patina over time: that is intended, and it is beautiful." },
        { t: "Black metal", d: "A damp cloth, then a dry one. Avoid abrasive sponges." },
        { t: "LED light", d: "Switch off the power before cleaning near the strip. LEDs last for years; if one fails, the workshop replaces it." },
        { t: "Anti-fog", d: "Switch it on during your shower; there is no need to leave it on the rest of the time." },
      ],
    },
  },
};

export const pages: Record<Locale, PagesDict> = { fr, en };

/** The short name of a page, for menus and the footer. */
export const pageLabel = (p: PagesDict, id: PageId) => p.pages[id].title;
