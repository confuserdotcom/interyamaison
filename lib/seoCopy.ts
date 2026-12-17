import type { CategoryId, Product } from "./shop/catalog";
import { mad as madRaw } from "./shop/order";
import { lowestPrice, priced } from "./shop/pricing";
import type { Deal } from "./shop/promotions";
import type { ShopSettings } from "./shop/settings";
import type { Locale } from "./site";

/**
 * What a buyer reads in search results and on the category, product and "create" pages
 * (CON-283, from the SEO audit in docs/quality/seo-audit.md). The words people type
 * ("miroir sur mesure Oujda", "néon LED personnalisé Maroc") lead the titles; prices,
 * lead times and delivery come from the catalogue and the shop settings, never typed in,
 * so the copy cannot drift from what the shop charges.
 */

export type QA = { q: string; a: string };

/** a price that never breaks between the number and "DH" at the end of a line */
const mad = (n: number, lang = "fr") => madRaw(n, lang).replace(/ DH$/, "\u00a0DH");
type L<T> = Record<Locale, T>;
type Settings = Pick<ShopSettings, "zones" | "depositPct">;

/** the facts a category page states: how many pieces, the cheapest, how long they take */
export type CategoryFacts = { count: number; from: number | null; lead: [number, number] | null };

export function categoryFacts(cat: CategoryId, products: Product[], deal?: Deal): CategoryFacts {
  const mine = products.filter((p) => p.category === cat && p.active !== false);
  if (!mine.length) return { count: 0, from: null, lead: null };
  return {
    count: mine.length,
    from: Math.min(...mine.map((p) => lowestPrice(priced(p), undefined, deal).unit)),
    lead: [Math.min(...mine.map((p) => p.leadDays[0])), Math.max(...mine.map((p) => p.leadDays[1]))],
  };
}

const span = ([a, b]: [number, number], lang: Locale) => (a === b ? `${a}` : lang === "fr" ? `${a} à ${b}` : `${a} to ${b}`);

/** one sentence on delivery, from the zones the checkout charges */
export function deliverySentence(s: Settings, lang: Locale): string {
  const home = s.zones.find((z) => z.id === "oujda");
  const rest = s.zones.filter((z) => z.id !== "oujda" && z.id !== "abroad" && z.price > 0);
  const homeText = home
    ? lang === "fr"
      ? `${home.hanging ? "Livré et posé" : "Livré"} ${home.price ? `pour ${mad(home.price)}` : "gratuitement"} à Oujda`
      : `${home.hanging ? "Delivered and hung" : "Delivered"} ${home.price ? `for ${mad(home.price, "en")}` : "free"} in Oujda`
    : "";
  if (!rest.length) return `${homeText}.`;
  const prices = rest.map((z) => z.price);
  const days: [number, number] = [Math.min(...rest.map((z) => z.days[0])), Math.max(...rest.map((z) => z.days[1]))];
  const lo = Math.min(...prices), hi = Math.max(...prices);
  const price = lo === hi ? mad(lo, lang) : lang === "fr" ? `de ${mad(lo)} à ${mad(hi)}` : `${mad(lo, "en")} to ${mad(hi, "en")}`;
  return lang === "fr"
    ? `${homeText} ; ailleurs au Maroc, livraison ${price} en ${span(days, "fr")} jours.`
    : `${homeText}; elsewhere in Morocco, delivery ${price} in ${span(days, "en")} days.`;
}

type CatCopy = {
  title: string;
  description: string;
  /** what it is, the first sentence of the intro */
  what: string;
  /** the piece, for "how much does … cost" */
  piece: string;
  /** a third question, about this family */
  qa: QA;
};

const CAT: Record<CategoryId, L<CatCopy>> = {
  miroirs: {
    fr: {
      title: "Miroirs sur mesure à Oujda, LED et décoratifs | Interya",
      description: "Miroirs coupés, encadrés et posés par notre atelier d’Oujda : organiques, ronds, rétroéclairés LED, à vos mesures. Livrés partout au Maroc.",
      what: "Nos miroirs sont coupés, biseautés et encadrés à l’atelier d’Oujda : formes organiques, ronds, rétroéclairés LED ou en pied.",
      piece: "un miroir sur mesure",
      qa: { q: "Pouvez-vous faire un miroir à mes mesures exactes ?", a: "Oui. Entrez la largeur et la hauteur au centimètre dans le configurateur 3D, ou envoyez une photo du mur : l’atelier coupe le verre à vos mesures et vous donne le prix avant de commander." },
    },
    en: {
      title: "Made-to-measure mirrors in Oujda, Morocco | Interya",
      description: "Mirrors cut, framed and hung by our Oujda atelier: organic, round, LED backlit, made to your size. Delivered across Morocco, hung free in Oujda.",
      what: "Our mirrors are cut, bevelled and framed in the Oujda atelier: organic shapes, rounds, LED backlit or full length.",
      piece: "a made-to-measure mirror",
      qa: { q: "Can you make a mirror to my exact size?", a: "Yes. Enter the width and height to the centimetre in the 3D configurator, or send a photo of the wall: the atelier cuts the glass to your size and gives you the price before you order." },
    },
  },
  neons: {
    fr: {
      title: "Néon LED personnalisé au Maroc, fait à Oujda | Interya",
      description: "Néon LED personnalisé : votre mot, votre logo ou votre dessin en lumière, fabriqué à Oujda. Essayez-le en 3D avant de commander, livré au Maroc.",
      what: "Nos néons LED sont tracés et montés à l’atelier d’Oujda : un mot, une phrase, un logo ou un dessin, dans la couleur de votre choix.",
      piece: "un néon LED personnalisé",
      qa: { q: "Puis-je faire mon logo en néon ?", a: "Oui. Envoyez votre logo ou un croquis depuis la page « J’ai une photo » : l’atelier le redessine en tube LED, vous le voyez en 3D sur votre mur avec son prix, puis il est fabriqué." },
    },
    en: {
      title: "Custom LED neon signs in Morocco, made in Oujda | Interya",
      description: "Custom LED neon: your word, logo or drawing in light, made in Oujda. Try it in 3D on your wall before you order, delivered anywhere in Morocco.",
      what: "Our LED neon signs are drawn and built in the Oujda atelier: a word, a line, a logo or a drawing, in the colour you choose.",
      piece: "a custom LED neon sign",
      qa: { q: "Can you make my logo in neon?", a: "Yes. Send your logo or a sketch from the “I have a photo” page: the atelier redraws it in LED tube, you see it in 3D on your wall with its price, then it is made." },
    },
  },
  bois: {
    fr: {
      title: "Tasseaux bois et claustras sur mesure à Oujda | Interya",
      description: "Tasseaux de bois, claustras et panneaux découpés pour habiller un mur, faits sur mesure dans notre atelier d’Oujda. Livraison et pose au Maroc.",
      what: "Nos murs en bois sont faits à l’atelier d’Oujda : tasseaux, claustras et panneaux découpés, à la taille de votre mur.",
      piece: "un mur en tasseaux de bois",
      qa: { q: "Pouvez-vous adapter les tasseaux à la taille de mon mur ?", a: "Oui. Donnez la largeur et la hauteur du mur dans le configurateur : l’atelier coupe chaque tasseau à la bonne longueur et vous donne le prix du mur entier." },
    },
    en: {
      title: "Wood slat walls and screens, made in Oujda | Interya",
      description: "Wood slat walls, screens and cut panels to dress a wall, made to measure in our Oujda atelier. Delivered across Morocco, fitted free in Oujda.",
      what: "Our wood walls are made in the Oujda atelier: slats, screens and cut panels, to the size of your wall.",
      piece: "a wood slat wall",
      qa: { q: "Can you fit the slats to my wall?", a: "Yes. Enter the wall’s width and height in the configurator: the atelier cuts each slat to length and gives you the price of the whole wall." },
    },
  },
  "papier-peint": {
    fr: {
      title: "Papier peint panoramique et sur mesure au Maroc | Interya",
      description: "Papier peint à motifs, panoramique ou imprimé d’après votre image, à la taille de votre mur. Imprimé pour vous et livré dans tout le Maroc.",
      what: "Nos papiers peints sont imprimés à la taille de votre mur : motifs, panoramiques, ou votre propre image.",
      piece: "un papier peint sur mesure",
      qa: { q: "Puis-je faire imprimer ma propre image en papier peint ?", a: "Oui. Envoyez-la depuis la page « J’ai une photo » : l’atelier vérifie qu’elle tient à la taille du mur et vous répond avec un prix et un délai." },
    },
    en: {
      title: "Custom wallpaper and wall murals in Morocco | Interya",
      description: "Patterned wallpaper, murals or a print of your own image, cut to your wall’s size. Made in Oujda and delivered anywhere in Morocco.",
      what: "Our wallpapers are printed to the size of your wall: patterns, murals, or your own image.",
      piece: "custom wallpaper",
      qa: { q: "Can you print my own image as wallpaper?", a: "Yes. Send it from the “I have a photo” page: the atelier checks it holds at the size of your wall and answers with a price and a lead time." },
    },
  },
  tableaux: {
    fr: {
      title: "Tableaux déco et impression sur toile au Maroc | Interya",
      description: "Tableaux peints, en relief ou imprimés sur toile d’après votre photo, dans la taille de votre mur. Créés à Oujda, livrés partout au Maroc.",
      what: "Nos tableaux sont peints, sculptés en relief ou imprimés sur toile à l’atelier d’Oujda, dans la taille qui va à votre mur.",
      piece: "un tableau personnalisé",
      qa: { q: "Pouvez-vous faire un tableau d’après ma photo ?", a: "Oui. Envoyez la photo depuis la page « J’ai une photo » : l’atelier vous propose une taille, un cadre et un prix, et vous voyez le tableau en 3D sur votre mur." },
    },
    en: {
      title: "Wall art and canvas prints in Morocco, from Oujda | Interya",
      description: "Paintings, textured art and canvas prints from your own photo, in the size your wall needs. Made in Oujda, delivered anywhere in Morocco.",
      what: "Our art is painted, sculpted in relief or printed on canvas in the Oujda atelier, in the size that suits your wall.",
      piece: "a custom painting",
      qa: { q: "Can you make a painting from my photo?", a: "Yes. Send the photo from the “I have a photo” page: the atelier suggests a size, a frame and a price, and you see the piece in 3D on your wall." },
    },
  },
  "sur-mesure": {
    fr: {
      title: "Décoration murale sur mesure à Oujda, au Maroc | Interya",
      description: "Votre dessin, votre photo ou votre idée, fabriqué par notre atelier d’Oujda : miroir, néon, bois, papier peint. Devis gratuit, livré au Maroc.",
      what: "Votre dessin, votre photo ou votre idée, fabriqué par l’atelier d’Oujda : miroir, néon, bois, papier peint ou une pièce qui n’existe nulle part ailleurs.",
      piece: "une pièce sur mesure",
      qa: { q: "Comment se passe une commande sur mesure ?", a: "Décrivez votre idée, ou envoyez un dessin ou une photo. L’atelier vous rappelle, vous propose un prix et un délai, puis fabrique la pièce après un acompte." },
    },
    en: {
      title: "Made-to-measure wall decor in Oujda, Morocco | Interya",
      description: "Your drawing, photo or idea, made by our Oujda atelier: mirror, neon, wood or wallpaper. Free quote, delivered anywhere in Morocco.",
      what: "Your drawing, photo or idea, made by the Oujda atelier: a mirror, a neon sign, wood, wallpaper or a piece that exists nowhere else.",
      piece: "a made-to-measure piece",
      qa: { q: "How does a made-to-measure order work?", a: "Describe your idea, or send a drawing or a photo. The atelier calls you back with a price and a lead time, then makes the piece once the deposit is paid." },
    },
  },
};

/** a category page's search title and description */
export const categoryMeta = (cat: CategoryId, lang: Locale) => ({ title: CAT[cat][lang].title, description: CAT[cat][lang].description });

export type CategorySeo ={ title: string; description: string; intro: string[]; faq: QA[] };

export function categorySeo(cat: CategoryId, f: CategoryFacts, s: Settings, lang: Locale): CategorySeo {
  const c = CAT[cat][lang];
  const fr = lang === "fr";
  const delivery = deliverySentence(s, lang);
  const deposit = Math.round(s.depositPct * 100);
  const range = f.from === null ? null
    : fr ? `${f.count} modèle${f.count > 1 ? "s" : ""} dès ${mad(f.from)}, dans la taille indiquée ou à vos mesures.`
    : `${f.count} design${f.count > 1 ? "s" : ""} from ${mad(f.from, "en")}, in the listed sizes or made to yours.`;
  const lead = f.lead && (fr ? `Fabriqué en ${span(f.lead, "fr")} jours.` : `Made in ${span(f.lead, "en")} days.`);
  const price: QA = fr
    ? { q: `Combien coûte ${c.piece} ?`, a: `${f.from === null ? "Le prix" : `Dès ${mad(f.from)} ; le prix`} dépend de la taille et des finitions. Le configurateur 3D le calcule pour vos mesures exactes, avant toute commande.` }
    : { q: `How much does ${c.piece} cost?`, a: `${f.from === null ? "The price" : `From ${mad(f.from, "en")}; the price`} depends on the size and finishes. The 3D configurator works it out for your exact size before you order.` };
  const when: QA = fr
    ? { q: "Quels sont les délais de fabrication et de livraison ?", a: `${f.lead ? `Comptez ${span(f.lead, "fr")} jours de fabrication. ` : ""}${delivery} Une pièce sur mesure se règle avec un acompte de ${deposit} %.` }
    : { q: "How long do making and delivery take?", a: `${f.lead ? `Allow ${span(f.lead, "en")} days to make it. ` : ""}${delivery} A made-to-measure piece starts with a ${deposit}% deposit.` };
  return {
    title: c.title,
    description: c.description,
    intro: [c.what, [range, lead].filter(Boolean).join(" "), delivery].filter(Boolean),
    faq: [price, when, c.qa],
  };
}

/**
 * A product's title as buyers search: "<kind> <name> — <finish or size>, Oujda". The brand is
 * added only while the title stays within 60 characters, the length search results show.
 */
export function productTitle(p: Pick<Product, "name" | "kind" | "finishes" | "variants">, lang: Locale): string {
  const first = p.finishes?.[0]?.label[lang] ?? p.variants[0]?.label[lang];
  const detail = first ? ` — ${first.charAt(0).toLowerCase()}${first.slice(1)}` : "";
  const t = `${p.kind[lang]} ${p.name}${detail}, Oujda`;
  return t.length + " | Interya".length <= 60 ? `${t} | Interya` : t;
}

/**
 * A product's search description, 120 to 155 characters: its own text, then the facts a buyer
 * weighs (from price, where and how fast it is made) when the text is short, cut on a word.
 */
export function productDescription(p: Pick<Product, "description" | "leadDays">, from: number, lang: Locale): string {
  const facts = lang === "fr"
    ? `Dès ${mad(from)}, fabriqué à Oujda en ${span(p.leadDays, "fr")} jours, livré dans tout le Maroc.`
    : `From ${mad(from, "en")}, made in Oujda in ${span(p.leadDays, "en")} days, delivered across Morocco.`;
  const own = p.description[lang].trim();
  const text = own.length >= 120 ? own : `${own}${/[.!?…]$/.test(own) ? "" : "."} ${facts}`;
  if (text.length <= 155) return text;
  const cut = text.slice(0, 154);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:]$/, "")}…`;
}

/** the "create" and "photo" pages: their search title and description, a paragraph and three questions */
export const createSeo: L<{ title: string; description: string; about: string; faq: QA[] }> = {
  fr: {
    title: "Créez votre miroir, néon ou mur sur mesure en 3D | Interya",
    description: "Dessinez votre miroir, néon, mur en bois ou papier peint en 3D, dans une pièce comme la vôtre, avec son prix exact. Fabriqué à Oujda, livré au Maroc.",
    about: "Choisissez une famille, entrez vos mesures au centimètre, changez la forme, le cadre, la couleur ou la lumière : le prix se met à jour à chaque choix. Quand la pièce vous plaît, commandez-la en ligne ou envoyez-la à l’atelier pour un devis ; elle est fabriquée à Oujda et livrée chez vous.",
    faq: [
      { q: "Le prix affiché dans le configurateur est-il le prix final ?", a: "Pour une taille du catalogue, oui. Pour une taille libre, c’est une estimation : l’atelier confirme le prix avec vous avant de fabriquer." },
      { q: "Faut-il un compte pour créer une pièce ?", a: "Non. Vous dessinez, vous voyez le prix, et vous ne laissez votre nom et votre numéro qu’au moment de commander ou de demander un devis." },
      { q: "Je ne connais pas les mesures de mon mur, que faire ?", a: "Commencez avec les mesures proposées. Vous pouvez aussi envoyer une photo du mur : l’atelier vous aide à choisir la bonne taille." },
    ],
  },
  en: {
    title: "Design a mirror, neon sign or wood wall in 3D | Interya",
    description: "Design your mirror, neon sign, wood wall or wallpaper in 3D, in a room like yours, with its exact price. Made in Oujda, delivered across Morocco.",
    about: "Pick a family, enter your size to the centimetre, change the shape, frame, colour or light: the price updates with each choice. When you like the piece, order it online or send it to the atelier for a quote; it is made in Oujda and delivered to your door.",
    faq: [
      { q: "Is the price in the configurator the final price?", a: "For a catalogue size, yes. For a free size it is an estimate: the atelier confirms the price with you before making anything." },
      { q: "Do I need an account to design a piece?", a: "No. You design, you see the price, and you only leave your name and number when you order or ask for a quote." },
      { q: "I do not know my wall’s size. What now?", a: "Start with the suggested size. You can also send a photo of the wall: the atelier helps you pick the right size." },
    ],
  },
};

export const photoSeo: L<{ title: string; description: string; about: string; faq: QA[] }> = {
  fr: {
    title: "Une déco fabriquée d’après votre photo, à Oujda | Interya",
    description: "Une photo Pinterest, un miroir vu ailleurs, un dessin ou un logo : envoyez l’image, l’atelier d’Oujda la reconnaît, la refait en 3D et vous donne un prix.",
    about: "Envoyez l’image depuis cette page ou sur WhatsApp. L’atelier reconnaît la pièce, vous la montre en 3D dans une pièce comme la vôtre et vous donne un prix et un délai. Vous décidez ensuite : rien n’est fabriqué sans votre accord.",
    faq: [
      { q: "Quelles images puis-je envoyer ?", a: "Une photo, une capture d’écran, un dessin ou un logo, en JPG, PNG ou WebP, jusqu’à 10 Mo. Plus l’image est nette, plus la réponse est précise." },
      { q: "Envoyer une image m’engage-t-il à commander ?", a: "Non. L’atelier vous répond avec un prix et un délai, et vous décidez ensuite. Rien n’est fabriqué sans votre accord." },
      { q: "Pouvez-vous changer la taille ou la couleur de la pièce de ma photo ?", a: "Oui. La pièce est refaite à vos mesures, et vous choisissez la forme, le cadre ou la couleur dans le configurateur 3D, avec le prix qui suit." },
    ],
  },
  en: {
    title: "Have wall decor made from a photo, in Oujda | Interya",
    description: "A Pinterest picture, a mirror seen elsewhere, a drawing or a logo: send it, the Oujda atelier recognises it, rebuilds it in 3D and gives you a price.",
    about: "Send the image from this page or on WhatsApp. The atelier recognises the piece, shows it to you in 3D in a room like yours and gives you a price and a lead time. Then you decide: nothing is made without your yes.",
    faq: [
      { q: "What images can I send?", a: "A photo, a screenshot, a drawing or a logo, as JPG, PNG or WebP, up to 10 MB. The sharper the image, the more precise the answer." },
      { q: "Does sending an image commit me to order?", a: "No. The atelier answers with a price and a lead time, and then you decide. Nothing is made without your yes." },
      { q: "Can you change the size or colour of the piece in my photo?", a: "Yes. The piece is remade to your size, and you pick the shape, frame or colour in the 3D configurator, with the price following." },
    ],
  },
};
