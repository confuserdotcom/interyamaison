import { type CategoryId, type Product, onQuote } from "./shop/catalog";
import { mad as madRaw } from "./shop/money";
import { lowestPrice, priced } from "./shop/pricing";
import type { Deal } from "./shop/promotions";
import type { ShopSettings } from "./shop/settings";
import type { LegalDocId } from "./legal";
import type { PageId } from "./pages";
import type { RoomSlug } from "./roomPages";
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
type Settings = Pick<ShopSettings, "large" | "zones" | "depositPct">;

/** the facts a category page states: how many pieces, the cheapest, how long they take */
export type CategoryFacts = { count: number; from: number | null; lead: [number, number] | null };

export function categoryFacts(cat: CategoryId, products: Product[], deal?: Deal): CategoryFacts {
  const mine = products.filter((p) => p.category === cat && p.active !== false);
  if (!mine.length) return { count: 0, from: null, lead: null };
  // a piece on quote has no price to start from, and its time to make comes with the quote
  const timed = mine.filter((p) => !onQuote(p));
  const cheapest = timed.map((p) => lowestPrice(priced(p), undefined, deal).unit);
  return {
    count: mine.length,
    from: cheapest.length ? Math.min(...cheapest) : null,
    lead: timed.length ? [Math.min(...timed.map((p) => p.leadDays[0])), Math.max(...timed.map((p) => p.leadDays[1]))] : null,
  };
}

const span = ([a, b]: [number, number], lang: Locale) => (a === b ? `${a}` : lang === "fr" ? `${a} à ${b}` : `${a} to ${b}`);

/** one sentence on delivery, from the zones the checkout charges */
export function deliverySentence(s: Settings, lang: Locale): string {
  const home = s.zones.find((z) => z.id === "oujda");
  const rest = s.zones.filter((z) => z.id !== "oujda" && z.id !== "abroad" && z.price > 0);
  // a large piece pays for its delivery everywhere, so "free" says up to which size (CON-299)
  const upTo = s.large.pct > 0 ? (lang === "fr" ? ` jusqu’à ${s.large.over} cm` : ` up to ${s.large.over} cm`) : "";
  const homeText = home
    ? lang === "fr"
      ? `${home.hanging ? "Livré et posé" : "Livré"} ${home.price ? `pour ${mad(home.price)}` : `gratuitement${upTo}`} à Oujda`
      : `${home.hanging ? "Delivered and hung" : "Delivered"} ${home.price ? `for ${mad(home.price, "en")}` : `free${upTo}`} in Oujda`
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
      title: "Miroirs au Maroc : sur mesure, LED, décoratifs | Interya",
      description: "Miroirs coupés, encadrés et posés par notre atelier d’Oujda : organiques, ronds, rétroéclairés LED, à vos mesures. Livrés partout au Maroc.",
      what: "Nos miroirs sont coupés, biseautés et encadrés à l’atelier d’Oujda : formes organiques, ronds, rétroéclairés LED ou en pied.",
      piece: "un miroir sur mesure",
      qa: { q: "Pouvez-vous faire un miroir à mes mesures exactes ?", a: "Oui. Entrez la largeur et la hauteur au centimètre dans le configurateur 3D, ou envoyez une photo du mur : l’atelier coupe le verre à vos mesures et vous donne le prix avant de commander." },
    },
    en: {
      title: "Made-to-measure mirrors in Oujda, Morocco | Interya",
      description: "Mirrors cut, framed and hung by our Oujda atelier: organic, round, LED backlit, made to your size. Delivered across Morocco and hung in Oujda.",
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
      description: "Wood slat walls, screens and cut panels to dress a wall, made to measure in our Oujda atelier. Delivered across Morocco, fitted in Oujda.",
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
 * A product's title as buyers search: "<kind> <name> — <finish or size>, Oujda | Interya", 45 to
 * 60 characters, the length search results show. A short one says "made in Oujda"; a long one
 * drops the brand first.
 */
export function productTitle(p: Pick<Product, "name" | "kind" | "finishes" | "variants">, lang: Locale): string {
  const first = p.finishes?.[0]?.label[lang] ?? p.variants[0]?.label[lang];
  // "Laiton brossé" reads on in lower case; "LED blanc chaud" is an abbreviation and stays as it is
  const detail = first ? ` — ${/^\p{Lu}{2}/u.test(first) ? first : first.charAt(0).toLowerCase() + first.slice(1)}` : "";
  const t = `${p.kind[lang]} ${p.name}${detail}`;
  const made = lang === "fr" ? "fait à Oujda" : "made in Oujda";
  // a set's sizes are long: its title goes without them before it is cut in the results
  const bare = `${p.kind[lang]} ${p.name}`;
  const options = [`${t}, Oujda | Interya`, `${t}, ${made} | Interya`, `${t}, Oujda`, `${bare}, ${made} | Interya`, `${bare}, Oujda | Interya`, `${bare}, ${made}`, `${bare}, Oujda`];
  return options.find((o) => o.length >= 45 && o.length <= 60) ?? options.find((o) => o.length <= 60) ?? `${t}, Oujda`;
}

/** what a short product description ends with, longest first: where to ask the atelier */
const ASK: L<string[]> = {
  fr: ["Une question ? L’atelier vous répond sur WhatsApp.", "Questions sur WhatsApp."],
  en: ["Questions? The atelier answers on WhatsApp.", "Ask us on WhatsApp."],
};

/**
 * A product's search description, 120 to 155 characters: its own text, then the facts a buyer
 * weighs (from price, where and how fast it is made) when the text is short, then where to ask
 * if it is still short; a long one is cut on a word.
 */
export function productDescription(p: Pick<Product, "description" | "leadDays">, from: number, lang: Locale): string {
  // 0: a piece on quote (onQuote)
  const facts = lang === "fr"
    ? `${from ? `Dès ${mad(from)}` : "Sur devis"}, fabriqué à Oujda${from ? ` en ${span(p.leadDays, "fr")} jours` : ""}, livré dans tout le Maroc.`
    : `${from ? `From ${mad(from, "en")}` : "On quote"}, made in Oujda${from ? ` in ${span(p.leadDays, "en")} days` : ""}, delivered across Morocco.`;
  const own = p.description[lang].trim();
  let text = own.length >= 120 ? own : `${own}${/[.!?…]$/.test(own) ? "" : "."} ${facts}`;
  if (text.length < 120) text = ASK[lang].map((a) => `${text} ${a}`).find((x) => x.length <= 155) ?? text;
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

/** the pages that are not a category, a product, "create" or "photo" (CON-285) */
export type SeoPage = "catalogue" | "conseil" | "configurateur" | "pieces" | "realisations" | "journal" | PageId | RoomSlug | LegalDocId;

/**
 * The search title and description of every other indexable page (CON-285): 45 to 60 and 120 to
 * 155 characters, like the rest. Kept here rather than next to each page's text, so the lengths
 * are checked in one place and a change to a page's text never cuts what search results show.
 */
export const pageSeo: Record<SeoPage, L<{ title: string; description: string }>> = {
  catalogue: {
    fr: { title: "Catalogue déco murale : miroirs, néons, bois | Interya", description: "Miroirs, néons LED, murs en bois, papier peint et tableaux, faits dans notre atelier d’Oujda. Au prix affiché ou sur devis, livrés partout au Maroc." },
    en: { title: "Wall decor shop: mirrors, LED neon, wood walls | Interya", description: "Mirrors, LED neon, wood walls, wallpaper and art, made in our Oujda atelier. At the price shown or on quote, delivered anywhere in Morocco." },
  },
  conseil: {
    fr: { title: "Quel miroir ou quelle déco choisir ? Conseil | Interya", description: "Trois questions sur votre pièce, votre mur et votre style, et l’atelier d’Oujda vous montre les miroirs et décors qui iront le mieux chez vous." },
    en: { title: "Which mirror or wall decor suits your room? | Interya", description: "Three questions about your room, your wall and your style, and the Oujda atelier shows you the mirrors and decor that will work best at home." },
  },
  configurateur: {
    fr: { title: "Configurateur 3D de miroir sur mesure, Oujda | Interya", description: "Composez votre miroir en 3D et placez-le dans une salle de bain, un salon ou un bureau : forme, dimensions, cadre, verre, LED, avec son prix." },
    en: { title: "3D mirror configurator, made to measure in Oujda | Interya", description: "Design your mirror in 3D and place it in a bathroom, a living room or an office: shape, size, frame, glass and LED, with its price as you go." },
  },
  pieces: {
    fr: { title: "Idées de miroirs et de déco murale par pièce | Interya", description: "Quel miroir pour quelle pièce : salle de bain, entrée, salon, chambre, bureau, salon de coiffure, commerces. Hauteurs, tailles et idées en 3D." },
    en: { title: "Mirror and wall decor ideas, room by room | Interya", description: "Which mirror for which room: bathroom, hallway, living room, bedroom, office, hair salon and shops. Height advice and ideas to design in 3D." },
  },
  realisations: {
    fr: { title: "Réalisations : miroirs et déco chez nos clients | Interya", description: "Miroirs, néons et pièces faits main dans notre atelier d’Oujda, photographiés chez nos clients avec leur accord. Des idées pour votre intérieur." },
    en: { title: "Our work: mirrors and wall decor in clients’ homes | Interya", description: "Mirrors, neon signs and pieces handmade in our Oujda atelier, photographed in our clients’ homes with their agreement. Ideas for your own walls." },
  },
  journal: {
    fr: { title: "Journal : conseils pour choisir et poser un miroir | Interya", description: "Les conseils de l’atelier Interya d’Oujda : à quelle hauteur poser un miroir, quelle lumière, quelle forme et quel cadre, pièce par pièce." },
    en: { title: "Journal: advice on choosing and hanging a mirror | Interya", description: "Advice from the Interya atelier in Oujda: how high to hang a mirror, which light, which shape and which frame, room by room, in short answers." },
  },
  atelier: {
    fr: { title: "L’atelier de miroirs et de déco Interya à Oujda | Interya", description: "L’atelier Interya à Oujda : comment nous mesurons, découpons, encadrons et posons chaque miroir, et qui fabrique vos pièces, du verre à la pose." },
    en: { title: "The Interya mirror and wall decor atelier in Oujda", description: "The Interya atelier in Oujda: how we measure, cut, frame and hang every mirror, and who makes your pieces, from the glass to the fitting on your wall." },
  },
  "sur-mesure": {
    fr: { title: "Miroirs sur mesure et découpe CNC à Oujda | Interya", description: "Formes libres, enseignes, panneaux décoratifs : envoyez votre dessin ou votre fichier, l’atelier d’Oujda le découpe à la machine et vous le livre." },
    en: { title: "Made-to-measure mirrors and CNC cutting in Oujda | Interya", description: "Free-form mirrors, signs and decorative panels: send us your drawing or file, and the Oujda atelier cuts it on the machine and delivers it to you." },
  },
  professionnels: {
    fr: { title: "Miroirs pour hôtels, salons de coiffure et cafés | Interya", description: "Miroirs et décoration pour hôtels, salons de coiffure, cafés, bureaux et architectes : séries identiques, prise de mesures et pose par l’atelier." },
    en: { title: "Mirrors for hotels, hair salons and cafés | Interya", description: "Mirrors and decor for hotels, hair salons, cafés, offices and architects: identical series, on-site measuring and fitting by the Oujda atelier." },
  },
  cliniques: {
    fr: { title: "Miroirs pour cabinets dentaires et instituts | Interya", description: "Miroirs éclairés LED, panneaux de bois et enseignes pour cabinets dentaires, instituts de beauté et spas : faits en série à Oujda, posés par l’atelier." },
    en: { title: "Mirrors for dental practices and beauty salons | Interya", description: "LED-lit mirrors, wood panels and signs for dental practices, beauty salons and spas: made in series in Oujda and fitted by the atelier." },
  },
  showroom: {
    fr: { title: "Showroom miroirs, cadres et néons à Oujda | Interya", description: "Le showroom Interya à Oujda : voyez les cadres, les verres et les lumières en vrai, et préparez votre projet de miroir ou de déco avec l’atelier." },
    en: { title: "Mirror, frame and neon showroom in Oujda | Interya", description: "The Interya showroom in Oujda: see the frames, the glass and the light in person, and plan your mirror or wall decor project with the atelier." },
  },
  faq: {
    fr: { title: "Questions fréquentes sur nos miroirs et décors | Interya", description: "Délais, livraison, pose, verre, LED, boiserie, entretien et paiement : les réponses de l’atelier d’Oujda aux questions qu’on nous pose le plus." },
    en: { title: "Mirror and wall decor questions, answered | Interya", description: "Lead times, delivery, fitting, glass, LED, woodwork, care and payment: answers from the Oujda atelier to the questions we are asked most often." },
  },
  livraison: {
    fr: { title: "Livraison au Maroc et pose de miroirs à Oujda | Interya", description: "Livraison partout au Maroc et pose à Oujda : tarifs et délais par région, emballage du verre, fixations pour votre mur, et ce qu’il faut préparer." },
    en: { title: "Delivery across Morocco, mirror fitting in Oujda | Interya", description: "Delivery anywhere in Morocco and fitting in Oujda: prices and days by region, how glass is packed, fixings for your wall, and what to prepare." },
  },
  entretien: {
    fr: { title: "Entretenir un miroir, un cadre ou une LED | Interya", description: "Comment nettoyer et entretenir un miroir, son contour doré, argenté ou noir, une boiserie et un éclairage LED : les gestes de l’atelier." },
    en: { title: "How to care for mirrors, frames and LED lights | Interya", description: "How to clean and care for a mirror, its gold, silver or black edge, woodwork and LED lighting: the simple routine the atelier recommends." },
  },
  contact: {
    fr: { title: "Contact et devis miroir sur mesure à Oujda | Interya", description: "Contacter l’atelier Interya à Oujda : téléphone, e-mail, WhatsApp, Instagram. Devis de miroir sur mesure, tableaux, découpe CNC, projets pros." },
    en: { title: "Contact and made-to-measure mirror quotes, Oujda | Interya", description: "Contact the Interya atelier in Oujda: phone, email, Instagram, Facebook. Made-to-measure mirror quotes, framed art, CNC cutting, trade projects." },
  },
  "salle-de-bain": {
    fr: { title: "Miroir de salle de bain au Maroc, LED, sur mesure | Interya", description: "Miroirs de salle de bain sur mesure à Oujda : rétroéclairés LED, ronds, en capsule, organiques ou rectangulaires. Hauteur de pose et conseils." },
    en: { title: "Bathroom mirrors made to measure, LED, in Oujda | Interya", description: "Made-to-measure bathroom mirrors from Oujda: LED backlit, round, capsule, organic or rectangular. How high to hang them, and what to choose." },
  },
  entree: {
    fr: { title: "Miroirs d’entrée et de couloir sur mesure, Oujda | Interya", description: "Miroirs pour l’entrée et le couloir : arches au-dessus d’une console, miroirs sur pied pour se voir en entier. Conseils de taille et de hauteur." },
    en: { title: "Hallway and entrance mirrors, made in Oujda | Interya", description: "Mirrors for the entrance and hallway: arches above a console table, standing mirrors to see yourself in full. Advice on the right size and height." },
  },
  salon: {
    fr: { title: "Miroirs et tableaux de salon sur mesure, Oujda | Interya", description: "Miroirs et tableaux pour le salon : au-dessus du canapé ou du buffet, soleil, arches, séries. Comment choisir la taille et la hauteur de pose." },
    en: { title: "Living room mirrors and wall art, made in Oujda | Interya", description: "Mirrors and framed art for the living room: above the sofa or sideboard, sunburst, arches, sets. How to choose the size and the hanging height." },
  },
  chambre: {
    fr: { title: "Miroirs de chambre sur pied, LED ou arche, Oujda | Interya", description: "Miroirs de chambre : grand miroir sur pied, miroir de coiffeuse avec LED, arches. Où le placer, à quelle hauteur, et quelle taille choisir." },
    en: { title: "Bedroom mirrors: standing, LED or arched, Oujda | Interya", description: "Bedroom mirrors: tall standing mirrors, dressing-table mirrors with LEDs, arches. Where to place them, how high to hang them, which size to pick." },
  },
  bureau: {
    fr: { title: "Miroirs de bureau et d’espace de travail, Oujda | Interya", description: "Miroirs pour le bureau et l’espace de travail : agrandir une petite pièce, apporter de la lumière, sans reflet gênant sur l’écran de l’ordinateur." },
    en: { title: "Office and workspace mirrors, made in Oujda | Interya", description: "Mirrors for the office and workspace: make a small room look bigger and brighter, without glare on your screen. Sizes, shapes and where to hang." },
  },
  "salon-de-coiffure": {
    fr: { title: "Miroirs pour salon de coiffure et barbier, Oujda | Interya", description: "Miroirs de poste pour salons de coiffure et barbiers à Oujda : séries identiques, LED à lumière neutre, pose sur place par l’atelier Interya." },
    en: { title: "Hair salon and barber mirrors, made in Oujda | Interya", description: "Station mirrors for hair salons and barbers in Oujda: identical series, neutral LED light for true colours, fitted on site by the Interya atelier." },
  },
  commerces: {
    fr: { title: "Miroirs pour commerces, cafés et cabinets, Oujda | Interya", description: "Miroirs et décors pour boutiques, cafés, hôtels et cabinets (dentaires, esthétiques) : formes sur mesure découpées à la CNC, logos, séries." },
    en: { title: "Mirrors for shops, cafés and clinics in Oujda | Interya", description: "Mirrors and decor for shops, cafés, hotels and clinics (dental, beauty): custom shapes cut on the CNC, logos and identical series for every room." },
  },
  "mentions-legales": {
    fr: { title: "Mentions légales du site Interya, atelier d’Oujda", description: "Qui édite le site Interya, l’atelier de miroirs et de décoration murale d’Oujda, qui l’héberge, et comment nous joindre pour toute question." },
    en: { title: "Legal notice for the Interya site, Oujda atelier", description: "Who publishes the site of Interya, the mirror and wall decor atelier in Oujda, who hosts it, and how to reach us with any question about it." },
  },
  confidentialite: {
    fr: { title: "Politique de confidentialité et données | Interya", description: "Les données que nous recevons quand vous nous écrivez ou commandez, ce que nous en faisons, combien de temps, et vos droits selon la loi 09-08." },
    en: { title: "Privacy policy: your data and your rights | Interya", description: "The data we receive when you write to us or order, what we do with it, how long we keep it, and your rights under Moroccan law 09-08." },
  },
  "conditions-de-vente": {
    fr: { title: "Conditions générales de vente de l’atelier | Interya", description: "Devis, commande, paiement, acompte, délais, livraison, pose, retours et garantie : les conditions de vente de l’atelier Interya à Oujda." },
    en: { title: "Terms of sale of the Interya atelier in Oujda", description: "Quotes, orders, payment, deposit, lead times, delivery, fitting, returns and warranty: the terms of sale of the Interya atelier in Oujda, Morocco." },
  },
};
