// The shop's words for "home", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

/** the home page; *word* marks the one italic word of a heading */
const fr = {
  hero: {
    lines: ["Miroirs,", "néons, bois,", "faits à Oujda."],
    p: "On fabrique chaque pièce dans notre atelier d’Oujda, et c’est la même équipe qui vient la poser chez vous.",
    fact: (from: string) => [`Dès ${from}`, "livré partout au Maroc", "posé à Oujda"],
    shop: "Voir le catalogue",
    create: "Créer ma pièce en 3D",
    play: "Lire le film",
    pause: "Mettre le film en pause",
  },
  families: { h2: "Ce qu’on fabrique", from: (p: string) => `dès ${p}`, all: "Tout le catalogue" },
  wall: {
    eyebrow: "Studio 3D",
    h2: "Du mur à la pièce",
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
  best: { h2: "Les plus demandés", all: "Tout le catalogue" },
  photo: {
    h2: "J’ai une photo",
    p: "Un miroir vu sur Pinterest, une chambre d’hôtel, un croquis sur papier. Envoyez l’image : on vous dit ce que c’est, combien ça coûte et en combien de jours on le fabrique.",
    cta: "Envoyer ma photo",
  },
  atelier: {
    h2: "Fait à la main, à Oujda",
    p: "Pas de sous-traitant entre vous et nous : ceux qui découpent votre miroir sont ceux qui viennent le poser. Si quelque chose ne va pas, c’est nous qui revenons.",
    // the three promises in one plain sentence, not a row of big figures (CON-373). The return right is the
    // law's (31-08, lib/legal.ts): ready-to-hang pieces bought at a distance, not pieces made to measure.
    promise: (g: number, h: number, r: number) => `Garantie atelier de ${g} ans, LED comprises. Après chaque commande, nous vous rappelons sous ${h} h. Une pièce prête à poser achetée à distance peut être rendue dans les ${r} jours après la livraison.`,
    more: "Découvrir l’atelier",
  },
  reviews: { h2: "Ce qu’en disent nos clients" },
};

export type HomeWords = typeof fr;

const en: HomeWords = {
  hero: {
    lines: ["Mirrors,", "neon, wood,", "made in Oujda."],
    p: "We make every piece in our Oujda atelier, and the same team comes to hang it in your home.",
    fact: (from: string) => [`From ${from}`, "delivered across Morocco", "hung in Oujda"],
    shop: "Browse the shop",
    create: "Design my piece in 3D",
    play: "Play the film",
    pause: "Pause the film",
  },
  families: { h2: "What we make", from: (p: string) => `from ${p}`, all: "The whole shop" },
  wall: {
    eyebrow: "3D studio",
    h2: "From wall to piece",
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
  best: { h2: "Most requested", all: "The whole shop" },
  photo: {
    h2: "I have a photo",
    p: "A mirror from Pinterest, a hotel room, a sketch on paper. Send the picture: we tell you what it is, what it costs and how many days it takes to make.",
    cta: "Send my photo",
  },
  atelier: {
    h2: "Made by hand, in Oujda",
    p: "No subcontractor between you and us: the people who cut your mirror are the ones who come to hang it. If something is wrong, we are the ones who come back.",
    promise: (g: number, h: number, r: number) => `A ${g}-year atelier guarantee, LEDs included. After every order, we call you back within ${h} hours. A ready-to-hang piece bought at a distance can be returned within ${r} days of delivery.`,
    more: "Discover the atelier",
  },
  reviews: { h2: "What our clients say" },
};

export const homeWords = { fr, en };
