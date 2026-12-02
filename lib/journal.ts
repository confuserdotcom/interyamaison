import type { Locale } from "./site";
import type { RoomSlug } from "./roomPages";

/**
 * The ideas journal: short, practical articles that answer what people
 * search for. The articles live in the database (table journal_articles) and
 * are written in the admin; the ones below are the first four, copied there by
 * the migration, and shown only when the database can't be reached.
 * An article stays out of search engines (noindex, no sitemap) until someone
 * at the atelier has read it and marked it "reviewed".
 */
export type Article = {
  slug: string;
  reviewed: boolean;
  /** ISO date of publication */
  date: string;
  room?: RoomSlug;
  title: Record<Locale, string>;
  description: Record<Locale, string>;
  body: Record<Locale, Section[]>;
};

/** a part of an article: an optional heading, then its paragraphs */
export type Section = { h?: string; p: string[] };

/** hidden: not on the site; draft: on the site, kept out of Google; reviewed: read by the atelier, in Google */
export const journalStatuses = ["hidden", "draft", "reviewed"] as const;
export type JournalStatus = (typeof journalStatuses)[number];

/**
 * An article body as the team types it: a line starting with "## " is a
 * heading, a blank line ends a paragraph, lines in between join into one.
 */
export function parseBody(text: string): Section[] {
  const out: Section[] = [];
  let cur: Section | null = null;
  let para: string[] = [];
  const flush = () => {
    if (!para.length) return;
    if (!cur) { cur = { p: [] }; out.push(cur); }
    cur.p.push(para.join(" "));
    para = [];
  };
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    const m = /^##\s+(.+)$/.exec(line);
    if (m) { flush(); cur = { h: m[1].trim(), p: [] }; out.push(cur); }
    else if (!line) flush();
    else para.push(line.replace(/\s+/g, " "));
  }
  flush();
  return out;
}

/** the body back as text, for the admin form */
export const bodyText = (body: Section[]) =>
  body.map((s) => [s.h ? `## ${s.h}` : "", ...s.p].filter(Boolean).join("\n\n")).join("\n\n");

export const SEED_ARTICLES: Article[] = [
  {
    slug: "hauteur-miroir-salle-de-bain",
    reviewed: false,
    date: "2026-11-18",
    room: "salle-de-bain",
    title: {
      fr: "À quelle hauteur poser un miroir de salle de bain ?",
      en: "How high should a bathroom mirror hang?",
    },
    description: {
      fr: "Les repères simples pour placer un miroir au-dessus de la vasque : hauteur du bas, du haut, largeur et éclairage.",
      en: "Simple rules for placing a mirror above the basin: bottom edge, top edge, width and lighting.",
    },
    body: {
      fr: [
        { p: ["C’est la question qu’on nous pose le plus. Il n’y a pas une seule bonne réponse, mais quelques repères qui marchent dans presque toutes les salles de bain."] },
        { h: "Le bas du miroir", p: ["Comptez 15 à 25 cm au-dessus de la vasque ou du robinet. Plus bas, il se tache d’éclaboussures ; plus haut, les enfants ne s’y voient plus."] },
        { h: "Le haut du miroir", p: ["Visez environ 1,90 m du sol. Ainsi, la personne la plus grande de la maison voit son visage entier sans se baisser."] },
        { h: "La largeur", p: ["Un peu moins large que le meuble vasque : laissez quelques centimètres de chaque côté. Pour un plan à deux vasques, deux miroirs identiques ou un grand miroir organique fonctionnent tous les deux."] },
        { h: "La lumière", p: ["Une LED en façade éclaire le visage sans ombre, utile pour se raser ou se maquiller. Le rétroéclairage crée un halo doux sur le mur. Avec un film anti-buée, plus besoin d’essuyer après la douche."] },
        { p: ["Dans le configurateur 3D, choisissez la salle de bain : la hauteur proposée suit ces repères, et vous pouvez la déplacer au centimètre près."] },
      ],
      en: [
        { p: ["It is the question we are asked most. There is no single right answer, but a few rules work in almost every bathroom."] },
        { h: "The bottom edge", p: ["Allow 15 to 25 cm above the basin or the tap. Lower, it gets splashed; higher, children can no longer see themselves."] },
        { h: "The top edge", p: ["Aim for about 1.90 m from the floor. That way the tallest person in the house sees their whole face without bending."] },
        { h: "The width", p: ["A little narrower than the vanity unit: leave a few centimetres on each side. For a double basin, two matching mirrors or one large organic mirror both work."] },
        { h: "The light", p: ["Front LEDs light the face without shadows, useful for shaving or make-up. Backlighting creates a soft halo on the wall. With an anti-fog film, no more wiping after a shower."] },
        { p: ["In the 3D configurator, choose the bathroom: the suggested height follows these rules, and you can move it to the centimetre."] },
      ],
    },
  },
  {
    slug: "miroir-petite-entree",
    reviewed: false,
    date: "2026-11-18",
    room: "entree",
    title: {
      fr: "Quel miroir pour une petite entrée ?",
      en: "Which mirror for a small hallway?",
    },
    description: {
      fr: "Agrandir un couloir étroit, apporter de la lumière, se voir avant de sortir : comment choisir la forme et la taille.",
      en: "Widen a narrow hallway, bring in light, check yourself before going out: how to choose the shape and size.",
    },
    body: {
      fr: [
        { p: ["Une entrée étroite paraît deux fois plus large avec le bon miroir. Le tout est de ne pas l’encombrer."] },
        { h: "Vertical plutôt que large", p: ["Dans un couloir, un miroir haut et étroit (une arche, une capsule) agrandit sans prendre de place. Un miroir de 60 × 160 cm suffit pour se voir presque entier."] },
        { h: "Au-dessus d’une console", p: ["S’il y a une console, le miroir est un peu moins large qu’elle, son bas à 15–20 cm du plateau. On y pose les clés, on y jette un dernier regard."] },
        { h: "Chercher la lumière", p: ["Placez-le face ou à côté d’une fenêtre, d’une porte vitrée ou d’une applique : il renvoie la lumière au fond du couloir."] },
        { h: "Le cadre", p: ["Laiton brossé pour une entrée chaleureuse, chêne clair pour une ambiance douce, sans cadre pour une entrée très étroite où l’on veut que le miroir disparaisse."] },
      ],
      en: [
        { p: ["A narrow hallway looks twice as wide with the right mirror. The trick is not to clutter it."] },
        { h: "Tall rather than wide", p: ["In a corridor, a tall narrow mirror (an arch, a capsule) widens without taking up space. A 60 × 160 cm mirror is enough to see almost all of yourself."] },
        { h: "Above a console", p: ["If there is a console, the mirror is a little narrower than it, its bottom 15–20 cm above the top. Keys go down, one last look goes up."] },
        { h: "Find the light", p: ["Put it facing or beside a window, a glazed door or a wall light: it carries the light to the end of the hallway."] },
        { h: "The frame", p: ["Brushed brass for a warm entrance, light oak for a soft feel, frameless for a very narrow hallway where you want the mirror to disappear."] },
      ],
    },
  },
  {
    slug: "miroirs-salon-de-coiffure",
    reviewed: false,
    date: "2026-11-18",
    room: "salon-de-coiffure",
    title: {
      fr: "Miroirs de salon de coiffure : le guide",
      en: "Hair salon mirrors: a guide",
    },
    description: {
      fr: "Taille, hauteur, éclairage et série : ce qu’il faut savoir avant d’équiper les postes d’un salon de coiffure ou d’un barbier.",
      en: "Size, height, lighting and series: what to know before fitting out the stations of a hair salon or barber.",
    },
    body: {
      fr: [
        { p: ["Dans un salon, le miroir est un outil de travail et la première chose que voit le client. Il doit être juste, et identique d’un poste à l’autre."] },
        { h: "La taille d’un poste", p: ["En général 60 à 80 cm de large et 100 à 120 cm de haut. Le bas vers 90–100 cm du sol, pour qu’un client assis se voie des épaules jusqu’au-dessus de la tête."] },
        { h: "La lumière qui dit la vérité", p: ["Une LED en façade à lumière neutre montre la couleur des cheveux comme à la lumière du jour. Une lumière trop chaude fausse les blonds et les colorations."] },
        { h: "La série", p: ["Même forme, même cadre, même hauteur : un mur de miroirs identiques donne tout de suite une image soignée. On fabrique et on pose tous les postes ensemble."] },
        { h: "La pose", p: ["Fixations renforcées et verre de sécurité, câbles cachés derrière le miroir. On peut poser en dehors des heures d’ouverture."] },
      ],
      en: [
        { p: ["In a salon, the mirror is a working tool and the first thing the client sees. It must be accurate, and identical from one station to the next."] },
        { h: "The size of a station", p: ["Usually 60 to 80 cm wide and 100 to 120 cm tall. The bottom around 90–100 cm from the floor, so a seated client sees from the shoulders to above the head."] },
        { h: "Light that tells the truth", p: ["Front LEDs with neutral light show hair colour as it looks in daylight. Light that is too warm distorts blondes and colour work."] },
        { h: "The series", p: ["Same shape, same frame, same height: a wall of matching mirrors looks cared for at once. We make and fit every station together."] },
        { h: "Fitting", p: ["Reinforced fixings and safety glass, cables hidden behind the mirror. We can fit outside opening hours."] },
      ],
    },
  },
  {
    slug: "retroeclairage-ou-led-facade",
    reviewed: false,
    date: "2026-11-18",
    title: {
      fr: "Rétroéclairage ou LED en façade : que choisir ?",
      en: "Backlit or front-lit LEDs: which to choose?",
    },
    description: {
      fr: "Les deux façons d’éclairer un miroir, ce qu’elles changent, et la teinte de lumière à choisir selon la pièce.",
      en: "The two ways to light a mirror, what they change, and which light tone to choose for each room.",
    },
    body: {
      fr: [
        { p: ["Un miroir lumineux peut éclairer le mur ou éclairer votre visage. Ce n’est pas la même chose, et ça ne sert pas au même moment."] },
        { h: "Le rétroéclairage", p: ["Les LED sont derrière le miroir et dessinent un halo sur le mur. La lumière est douce, décorative, parfaite le soir ou en veilleuse. Elle éclaire peu le visage."] },
        { h: "La LED en façade", p: ["Un bandeau dépoli dans le verre éclaire vers vous. Pas d’ombre sous les yeux ni sous le menton : c’est la lumière qu’il faut pour se maquiller, se raser, ou dans un salon de coiffure."] },
        { h: "La teinte", p: ["Chaude pour une chambre ou une ambiance du soir, neutre pour la salle de bain et les salons (elle montre les vraies couleurs), froide pour un style très contemporain."] },
        { p: ["Dans le configurateur, passez de l’un à l’autre et activez « Voir le soir » pour comparer."] },
      ],
      en: [
        { p: ["A lit mirror can light the wall or light your face. It is not the same thing, and it is not useful at the same moment."] },
        { h: "Backlighting", p: ["The LEDs sit behind the mirror and draw a halo on the wall. The light is soft and decorative, perfect in the evening or as a night light. It lights the face very little."] },
        { h: "Front LEDs", p: ["A frosted band in the glass lights towards you. No shadows under the eyes or chin: it is the light you need for make-up, shaving, or in a hair salon."] },
        { h: "The tone", p: ["Warm for a bedroom or an evening mood, neutral for bathrooms and salons (it shows true colours), cool for a very contemporary style."] },
        { p: ["In the configurator, switch from one to the other and turn on “See it in the evening” to compare."] },
      ],
    },
  },
];

export const journalCopy: Record<Locale, { title: string; description: string; h1: string; lede: string; read: string; back: string; roomLink: string }> = {
  fr: {
    title: "Le journal des idées",
    description: "Conseils de l’atelier Interya : hauteur d’un miroir, éclairage, choix des formes et des cadres, pièce par pièce.",
    h1: "Le journal des idées",
    lede: "Des réponses courtes aux questions qu’on nous pose à l’atelier : hauteurs, lumière, formes, cadres.",
    read: "Lire",
    back: "Toutes les idées",
    roomLink: "Voir les idées pour cette pièce",
  },
  en: {
    title: "The ideas journal",
    description: "Advice from the Interya workshop: mirror heights, lighting, choosing shapes and frames, room by room.",
    h1: "The ideas journal",
    lede: "Short answers to the questions we are asked at the workshop: heights, light, shapes, frames.",
    read: "Read",
    back: "All ideas",
    roomLink: "See the ideas for this room",
  },
};
