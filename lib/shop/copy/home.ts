// The shop's words for "home", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

/** the home page; *word* marks the one italic word of a heading */
const fr = {
  hero: {
    lines: ["Miroirs,", "néons, bois,", "faits à *Oujda*."],
    p: "Chaque pièce est mesurée, coupée, pliée et posée par une seule équipe, dans notre atelier d’Oujda.",
    fact: (from: string) => [`Dès ${from}`, "livré partout au Maroc", "posé à Oujda"],
    shop: "Voir le catalogue",
    create: "Créer ma pièce en 3D",
  },
  families: { eyebrow: "La collection", h2: "Six familles, un seul atelier", from: (p: string) => `dès ${p}`, all: "Tout le catalogue" },
  wall: {
    eyebrow: "Studio 3D",
    h2: "Du mur à la *pièce*",
    steps: [
      ["Choisissez.", "Une forme, une taille, une finition. Le prix suit chaque choix."],
      ["Voyez-la chez vous.", "La pièce à sa vraie taille sur votre mur, cotes comprises."],
      ["Elle s’allume.", "Une LED chaude derrière le verre, sur interrupteur tactile."],
    ] as [string, string][],
    cta: "Essayer en 3D",
    width: "Ø 80 cm",
    height: "150 cm",
    label: "Un miroir rond rétroéclairé de 80 cm, centré à 150 cm du sol sur un mur en plâtre",
  },
  best: { eyebrow: "Boutique", h2: "Les plus demandés", all: "Tout le catalogue" },
  photo: {
    h2: "J’ai une photo",
    p: "Un miroir vu sur Pinterest, une chambre d’hôtel, un croquis sur papier. Envoyez l’image : on vous dit ce que c’est, combien ça coûte et en combien de jours on le fabrique.",
    cta: "Envoyer ma photo",
  },
  atelier: {
    eyebrow: "L’atelier",
    h2: "Fait à la *main*, à Oujda",
    p: "Une seule équipe mesure votre mur, coupe le verre, plie le néon, découpe le bois et vient poser. Si quelque chose ne va pas, c’est nous qui revenons.",
    facts: (g: number, h: number, r: number) => [[`${g} ans`, "de garantie atelier, LED comprises"], [`${h} h`, "pour vous rappeler après chaque commande"], [`${r} jours`, "pour changer d’avis après la livraison"]] as [string, string][],
    more: "Découvrir l’atelier",
  },
  reviews: { eyebrow: "Avis", h2: "Ce qu’en disent nos clients", sample: "Exemples" },
};

export type HomeWords = typeof fr;

const en: HomeWords = {
  hero: {
    lines: ["Mirrors,", "neon, wood,", "made in *Oujda*."],
    p: "Every piece is measured, cut, bent and hung by one team, in our Oujda atelier.",
    fact: (from: string) => [`From ${from}`, "delivered across Morocco", "hung in Oujda"],
    shop: "Browse the shop",
    create: "Design my piece in 3D",
  },
  families: { eyebrow: "The collection", h2: "Six families, one atelier", from: (p: string) => `from ${p}`, all: "The whole shop" },
  wall: {
    eyebrow: "3D studio",
    h2: "From wall to *piece*",
    steps: [
      ["Choose.", "A shape, a size, a finish. The price follows every choice."],
      ["See it at home.", "The piece at its real size on your wall, with its measurements."],
      ["It lights up.", "A warm LED behind the glass, on a touch switch."],
    ],
    cta: "Try it in 3D",
    width: "Ø 80 cm",
    height: "150 cm",
    label: "A round backlit mirror, 80 cm wide, centred 150 cm above the floor on a plaster wall",
  },
  best: { eyebrow: "Shop", h2: "Most requested", all: "The whole shop" },
  photo: {
    h2: "I have a photo",
    p: "A mirror from Pinterest, a hotel room, a sketch on paper. Send the picture: we tell you what it is, what it costs and how many days it takes to make.",
    cta: "Send my photo",
  },
  atelier: {
    eyebrow: "The atelier",
    h2: "Made by *hand*, in Oujda",
    p: "One team measures your wall, cuts the glass, bends the neon, cuts the wood and comes to hang it. If something is wrong, we are the ones who come back.",
    facts: (g: number, h: number, r: number) => [[`${g} years`, "atelier guarantee, LEDs included"], [`${h} h`, "to call you back after every order"], [`${r} days`, "to change your mind after delivery"]],
    more: "Discover the atelier",
  },
  reviews: { eyebrow: "Reviews", h2: "What our clients say", sample: "Examples" },
};

export const homeWords = { fr, en };
