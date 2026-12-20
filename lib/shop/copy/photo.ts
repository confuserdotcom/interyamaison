// The shop's words for "photo", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

const fr = {
  title: "J’ai une photo",
  h1: ["Une photo, ", "un dessin", ", et on la fabrique."],
  lede: "Une image trouvée sur Pinterest, la photo d’un miroir vu chez quelqu’un, un dessin, un logo : envoyez-la. On la reconnaît, on la reconstruit en 3D chez vous, avec un prix.",
  pick: "Choisir une image",
  drop: "ou glissez-la ici",
  limits: "JPG, PNG ou WebP, 10 Mo au plus.",
  analysing: "On regarde votre image…",
  found: "Voici ce qu’on a reconnu",
  open3d: "Voir en 3D chez moi, avec le prix",
  notSure: "On n’est pas sûrs de bien reconnaître cette pièce. L’atelier vous envoie une proposition sous 24 h.",
  leadName: "Votre nom",
  leadPhone: "Votre téléphone (WhatsApp)",
  leadNote: "Ce que vous aimeriez (taille, couleur, pièce…)",
  leadSend: "Recevoir une proposition",
  leadSent: "C’est reçu. On vous écrit sur WhatsApp sous 24 h.",
  tryAgain: "Essayer une autre image",
  steps: [["Envoyez", "Une photo, un dessin, un logo."], ["On reconnaît", "Le type de pièce, sa forme, ses couleurs."], ["Vous voyez en 3D", "Chez vous, avec son prix."]] as [string, string][],
  asIs: "Fabriquer cette image (tableau imprimé)",
  neonDraw: "En faire un néon",
  error: "L’image n’a pas pu être lue. Essayez une autre image, ou envoyez-la sur WhatsApp.",
  examples: "Ça marche avec",
  exampleList: ["un miroir vu sur Pinterest", "un mot ou un logo en néon", "un dessin d’enfant à encadrer", "un mur en bois ou un papier peint"],
  confidence: "certitude",
};

export type PhotoWords = typeof fr;

const en: PhotoWords = {
  title: "I have a photo",
  h1: ["A photo, ", "a drawing", ", and we make it."],
  lede: "A picture from Pinterest, a mirror you saw at a friend’s, a drawing, a logo: send it. We recognise it, rebuild it in 3D in your room, with a price.",
  pick: "Choose an image",
  drop: "or drop it here",
  limits: "JPG, PNG or WebP, 10 MB max.",
  analysing: "Looking at your image…",
  found: "Here is what we recognised",
  open3d: "See it at home in 3D, with the price",
  notSure: "We’re not sure we recognise this piece. The atelier sends you a proposal within 24 h.",
  leadName: "Your name",
  leadPhone: "Your phone (WhatsApp)",
  leadNote: "What you would like (size, colour, room…)",
  leadSend: "Get a proposal",
  leadSent: "Got it. We’ll message you on WhatsApp within 24 h.",
  tryAgain: "Try another image",
  steps: [["Send it", "A photo, a drawing, a logo."], ["We read it", "The type of piece, its shape, its colours."], ["See it in 3D", "In your room, with its price."]] as [string, string][],
  asIs: "Make this image (printed canvas)",
  neonDraw: "Turn it into neon",
  error: "We couldn’t read this image. Try another one, or send it on WhatsApp.",
  examples: "Works with",
  exampleList: ["a mirror seen on Pinterest", "a word or a logo in neon", "a child’s drawing to frame", "a wood wall or a wallpaper"],
  confidence: "confidence",
};

export const photoWords = { fr, en };
