// The shop's words for "home", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

/** the home page; *word* marks the one italic word of a heading */
const fr = {
  hero: {
    lines: ["On allume", "vos murs."],
    p: "Des entrées et des murs TV en bois, des miroirs qui éclairent. Dessinez le vôtre ici, l’atelier le fabrique.",
    fact: (from: string) => [`Dès ${from}`, "livré partout au Maroc", "posé à Oujda"],
    shop: "Dessiner mon mur en bois",
    create: "Choisir un miroir",
    play: "Lire le film",
    pause: "Mettre le film en pause",
  },
  mirrors: { h2: "Les miroirs.", shelf: { size: "Taille", add: "Ajouter", added: "Ajouté", order: "Passer commande" } },
  neon: { h2: "Écrivez-le en lumière.", label: "Votre mot en néon", start: "Marhba", cta: "Voir mon néon et son prix" },
  more: "Aussi à l’atelier",
  photo: {
    h2: "J’ai une photo",
    p: "Un miroir vu sur Pinterest, une chambre d’hôtel, un croquis sur papier. Envoyez l’image : on vous dit ce que c’est, combien ça coûte et en combien de jours on le fabrique.",
    cta: "Envoyer ma photo",
  },
  atelier: {
    h2: "La main derrière la lumière",
    p: "À Oujda, ceux qui découpent votre miroir sont aussi ceux qui viennent le poser. Et si quelque chose ne va pas, vous rappelez les mêmes.",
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
    lines: ["We light up", "your walls."],
    p: "Entrances and TV walls in wood, mirrors that give light. Design yours right here, the atelier makes it.",
    fact: (from: string) => [`From ${from}`, "delivered across Morocco", "hung in Oujda"],
    shop: "Design my wood wall",
    create: "Choose a mirror",
    play: "Play the film",
    pause: "Pause the film",
  },
  mirrors: { h2: "The mirrors.", shelf: { size: "Size", add: "Add", added: "Added", order: "Order now" } },
  neon: { h2: "Write it in light.", label: "Your word in neon", start: "Marhba", cta: "See my neon and its price" },
  more: "Also from the atelier",
  photo: {
    h2: "I have a photo",
    p: "A mirror from Pinterest, a hotel room, a sketch on paper. Send the picture: we tell you what it is, what it costs and how many days it takes to make.",
    cta: "Send my photo",
  },
  atelier: {
    h2: "The hands behind the light",
    p: "In Oujda, the people who cut your mirror are also the ones who come to hang it. And if something is wrong, you call the same people back.",
    promise: (g: number, h: number, r: number) => `A ${g}-year atelier guarantee, LEDs included. After every order, we call you back within ${h} hours. A ready-to-hang piece bought at a distance can be returned within ${r} days of delivery.`,
    more: "Discover the atelier",
  },
  reviews: { h2: "What our clients say" },
};

export const homeWords = { fr, en };
