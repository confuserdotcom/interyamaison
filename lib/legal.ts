import { BUSINESS } from "./business";
import type { Locale } from "./site";

/**
 * The legal pages: who publishes the site, what happens to personal data
 * (Moroccan law 09-08), and the terms of sale (consumer law 31-08).
 *
 * Only facts the client confirmed are stated. What the client still has to
 * provide sits in LEGAL_ID as null and is simply left out of the page until
 * it is filled in; nothing here is a placeholder shown to visitors.
 */

export const legalDocIds = ["mentions-legales", "confidentialite", "conditions-de-vente"] as const;
export type LegalDocId = (typeof legalDocIds)[number];

/** the company's registration details, to be supplied by the client */
export const LEGAL_ID = {
  /** e.g. "SARL au capital de 100 000 MAD", or "personne physique" */
  form: null as string | null,
  /** the person legally responsible for the site */
  director: null as string | null,
  /** registre du commerce, with the court: "RC Oujda n° …" */
  rc: null as string | null,
  /** identifiant commun de l'entreprise, 15 digits */
  ice: null as string | null,
  /** identifiant fiscal */
  taxId: null as string | null,
  /** CNDP receipt number, once the processing is declared */
  cndp: null as string | null,
};

/** when the text of these pages last changed, shown on each page */
export const LEGAL_UPDATED = "2026-12-23";

/**
 * The outside services that handle personal data today. Error reporting is listed only
 * when it is switched on (its key is set at build time), since only then does it receive anything.
 */
export function processorsFor(env: Record<string, string | undefined>): Record<Locale, string[]> {
  const errors = Boolean(env.NEXT_PUBLIC_SENTRY_DSN);
  const stores = storesRequests(env);
  const mails = Boolean(env.RESEND_API_KEY && env.EMAIL_FROM);
  const stats = countsSteps(env);
  return {
    fr: [
      "Vercel Inc. (États-Unis) héberge le site et mesure sa fréquentation de façon anonyme.",
      ...(stores ? ["Supabase Inc. (États-Unis) héberge la base de données où sont enregistrées les demandes envoyées depuis le site."] : []),
      ...(mails ? ["Resend Inc. (États-Unis) envoie les e-mails du site : l’avis de votre demande à l’atelier, et sa confirmation à votre adresse si vous l’avez donnée."] : []),
      ...(errors ? ["Functional Software Inc., Sentry (États-Unis), reçoit les rapports d’erreur techniques du site (page, navigateur, adresse IP) pour que nous puissions les corriger. Aucun cookie."] : []),
      ...(stats ? ["PostHog Inc. (États-Unis), sur ses serveurs de l’Union européenne, compte les pages vues et les étapes du configurateur, sans cookie et sans profil."] : []),
      "Google (Gmail) reçoit les e-mails que vous nous envoyez.",
      "Meta (WhatsApp) transmet les messages que vous nous écrivez sur WhatsApp.",
    ],
    en: [
      "Vercel Inc. (United States) hosts the site and counts visits anonymously.",
      ...(stores ? ["Supabase Inc. (United States) hosts the database where requests sent from the site are kept."] : []),
      ...(mails ? ["Resend Inc. (United States) sends the site’s emails: the notice of your request to the workshop, and its confirmation to your address if you gave one."] : []),
      ...(errors ? ["Functional Software Inc., Sentry (United States), receives the site’s technical error reports (page, browser, IP address) so we can fix them. No cookies."] : []),
      ...(stats ? ["PostHog Inc. (United States), on its European Union servers, counts page views and the configurator’s steps, with no cookie and no profile."] : []),
      "Google (Gmail) receives the emails you send us.",
      "Meta (WhatsApp) carries the messages you send us on WhatsApp.",
    ],
  };
}

/** Site analytics (PostHog) is on once its public key is set at build time. */
export const countsSteps = (env: Record<string, string | undefined>) => Boolean(env.NEXT_PUBLIC_POSTHOG_KEY);

/** what the visit counting says about PostHog, in this deployment */
export function audienceFor(env: Record<string, string | undefined>): Record<Locale, string[]> {
  return countsSteps(env)
    ? {
        fr: ["Il compte aussi, avec PostHog, les pages vues et les étapes du configurateur (forme, taille, finitions choisies). Aucun cookie n’est déposé et rien n’est gardé dans votre navigateur : chaque page reçoit un numéro tiré au hasard, oublié dès qu’elle se ferme. Nous voyons des totaux, jamais une personne."],
        en: ["With PostHog it also counts page views and the configurator’s steps (shape, size, finishes chosen). No cookie is set and nothing is kept in your browser: each page gets a random number, forgotten as soon as it closes. We see totals, never a person."],
      }
    : { fr: [], en: [] };
}

/**
 * What the team's assistant sends to its AI provider (CON-343), said only once someone has it: the
 * same two settings as `assistantOpen` (lib/admin/assistant/access.ts, server only; legal.test.ts
 * keeps the two in step). Facts from docs/security/assistant.md: change both together, and this
 * text before the assistant may change records (CON-337) or read photos (CON-339).
 */
export function assistantFor(env: Record<string, string | undefined>): Record<Locale, string[]> {
  const on = Boolean(env.ANTHROPIC_API_KEY?.trim()) && ["owner", "team"].includes(env.ASSISTANT_OPEN_TO?.trim() ?? "");
  return on
    ? {
        fr: [
          "Pour retrouver et suivre les demandes et les commandes, l’équipe peut aussi poser des questions à un assistant d’intelligence artificielle : Claude, de la société Anthropic (États-Unis). Pour répondre, il reçoit les informations utiles à la question, par exemple votre nom, votre ville, vos messages, vos devis, vos commandes et leurs montants. Anthropic les conserve 30 jours.",
          "Le téléphone, l’e-mail et l’adresse enregistrés sur votre fiche ne lui sont pas envoyés par l’outil. Ils peuvent toutefois l’être s’ils figurent dans un message ou dans la question posée. Cet assistant ne fait que lire : il ne modifie pas votre dossier, ne vous écrit pas et ne prend aucune décision à votre sujet.",
        ],
        en: [
          "To find and follow requests and orders, the team can also ask questions to an artificial intelligence assistant: Claude, from the company Anthropic (United States). To answer, it receives the information the question needs, for example your name, your city, your messages, your quotes, your orders and their amounts. Anthropic keeps it for 30 days.",
          "The phone number, email and address saved on your record are not sent to it by the tool. They can be, however, if they appear in a message or in the question asked. This assistant only reads: it does not change your record, does not write to you and takes no decision about you.",
        ],
      }
    : { fr: [], en: [] };
}

/** Requests from the site are kept in the database once it is connected; before that the form writes an e-mail. */
export const storesRequests = (env: Record<string, string | undefined>) => Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);

/** what the form does with a request, in this deployment */
export function formFor(env: Record<string, string | undefined>): Record<Locale, string> {
  return storesRequests(env)
    ? {
        fr: "Quand vous envoyez une demande depuis le site, elle est enregistrée dans notre base de données pour que l’atelier la traite et vous réponde. Votre adresse IP n’y est pas gardée : seule une empreinte chiffrée, qui ne permet pas de la retrouver, sert à freiner les envois abusifs.",
        en: "When you send a request from the site, it is kept in our database so the workshop can handle it and answer you. Your IP address is not kept: only an encrypted fingerprint, from which it cannot be recovered, is used to slow down abusive sending.",
      }
    : {
        fr: "Le formulaire de contact prépare un e-mail dans votre messagerie : le site lui-même n’enregistre rien. Rien ne part tant que vous n’appuyez pas sur « envoyer » dans votre messagerie.",
        en: "The contact form prepares an email in your own mail app: the site itself stores nothing. Nothing is sent until you press “send” in your mail app.",
      };
}

const ENV = {
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  EMAIL_FROM: process.env.EMAIL_FROM,
  NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  ASSISTANT_OPEN_TO: process.env.ASSISTANT_OPEN_TO,
};
const AUDIENCE = audienceFor(ENV);
const PROCESSORS = processorsFor(ENV);
const FORM = formFor(ENV);
const ASSISTANT = assistantFor(ENV);

export type LegalSection = { h: string; p: string[] };
export type LegalDoc = { title: string; h1: string; lede: string; sections: LegalSection[] };

const phones = BUSINESS.phones.join(", ");
const address = [BUSINESS.street, BUSINESS.city, "Maroc"].filter(Boolean).join(", ");
const addressEn = [BUSINESS.street, BUSINESS.city, "Morocco"].filter(Boolean).join(", ");

/** "Registre du commerce : …" lines, only for the details the client has given */
function idLines(labels: Record<keyof typeof LEGAL_ID, string>): string[] {
  return (Object.keys(labels) as (keyof typeof LEGAL_ID)[])
    .filter((k) => LEGAL_ID[k])
    .map((k) => `${labels[k]} ${LEGAL_ID[k]}`);
}

const fr: Record<LegalDocId, LegalDoc> = {
  "mentions-legales": {
    title: "Mentions légales",
    h1: "Mentions légales",
    lede: "Qui publie ce site, qui l’héberge, et comment nous joindre.",
    sections: [
      {
        h: "Éditeur du site",
        p: [
          `${BUSINESS.name}, atelier de décoration (miroirs, supports, tableaux et découpe sur mesure).`,
          `Adresse : ${address}.`,
          `Téléphone : ${phones}. E-mail : ${BUSINESS.email}.`,
          ...idLines({
            form: "Forme juridique :",
            director: "Responsable de la publication :",
            rc: "Registre du commerce :",
            ice: "ICE :",
            taxId: "Identifiant fiscal :",
            cndp: "Déclaration CNDP :",
          }),
        ],
      },
      {
        h: "Hébergement",
        p: ["Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis. vercel.com"],
      },
      {
        h: "Propriété intellectuelle",
        p: [
          "Les textes, photographies, dessins, modèles 3D et le logo de ce site appartiennent à Interya ou sont utilisés avec l’accord de leurs auteurs. Vous ne pouvez pas les reproduire sans notre accord écrit.",
          "Les images que vous créez avec le configurateur 3D sont à vous : partagez-les librement.",
        ],
      },
      {
        h: "Ce que montre le site",
        p: [
          "Les rendus 3D, les couleurs et les poids affichés sont des aperçus. Seul le devis que nous vous envoyons fixe la pièce, son prix et son délai.",
        ],
      },
      {
        h: "Nous écrire",
        p: [`Une question sur ce site ou une erreur à signaler : ${BUSINESS.email}.`],
      },
    ],
  },
  confidentialite: {
    title: "Politique de confidentialité",
    h1: "Vos données",
    lede: "Ce que nous recevons quand vous nous contactez, ce que nous en faisons, et comment exercer vos droits. Pas de publicité, pas de revente, pas de cookies de suivi.",
    sections: [
      {
        h: "Qui en est responsable",
        p: [`${BUSINESS.name}, ${address}. Pour toute question sur vos données : ${BUSINESS.email}.`],
      },
      {
        h: "Ce que nous recevons",
        p: [
          "Seulement ce que vous choisissez de nous envoyer : votre nom, votre téléphone, votre ville, votre e-mail, votre message, vos photos, vos fichiers et les choix faits dans le configurateur.",
          FORM.fr,
        ],
      },
      {
        h: "Pourquoi",
        p: [
          "Pour vous répondre, vous établir un devis, fabriquer, livrer et poser votre pièce, puis assurer le suivi après la pose. Vos coordonnées ne servent à rien d’autre : pas de publicité, pas de liste de diffusion, pas de revente.",
        ],
      },
      {
        h: "Qui les voit",
        p: [
          "L’équipe de l’atelier, et les services qui nous permettent de communiquer avec vous :",
          ...PROCESSORS.fr,
          "Certains de ces services traitent les données hors du Maroc. Nous les utilisons uniquement pour échanger avec vous.",
          ...ASSISTANT.fr,
        ],
      },
      {
        h: "Combien de temps",
        p: [
          "Le temps de traiter votre demande et de suivre votre commande. Les factures sont conservées pendant la durée imposée par la loi.",
        ],
      },
      {
        h: "Mesure d’audience et cookies",
        p: [
          "Le site compte ses visites avec Vercel Web Analytics et mesure sa vitesse avec Vercel Speed Insights. Ces outils ne déposent aucun cookie et ne nous permettent pas de savoir qui vous êtes : nous voyons des totaux (pages vues, pays, type d’appareil), jamais une personne.",
          ...AUDIENCE.fr,
          "Quand vous envoyez une commande ou un formulaire, le site dépose un seul cookie technique, « iy_dev » : un numéro tiré au hasard, gardé un an, qui sert uniquement à limiter le nombre d’envois par appareil pour bloquer les robots. Il ne contient rien sur vous et n’est lu que par notre serveur.",
          "Le site ne dépose aucun cookie publicitaire ni de suivi. C’est pourquoi il ne vous demande pas votre accord à l’arrivée.",
        ],
      },
      {
        h: "Vos droits",
        p: [
          `La loi n° 09-08 vous donne le droit d’accéder à vos données, de les faire corriger, de les faire effacer et de vous opposer à leur utilisation. Écrivez-nous à ${BUSINESS.email}.`,
          "Si notre réponse ne vous satisfait pas, vous pouvez saisir la Commission nationale de contrôle de la protection des données à caractère personnel (CNDP), www.cndp.ma.",
        ],
      },
    ],
  },
  "conditions-de-vente": {
    title: "Conditions de vente",
    h1: "Conditions de vente",
    lede: "Comment se passe une commande chez Interya, du devis à la pose. Votre devis précise toujours les montants et les délais de votre propre commande.",
    sections: [
      {
        h: "À quoi elles s’appliquent",
        p: [
          "À toutes les pièces vendues par Interya au Maroc : les pièces prêtes à poser du showroom comme les pièces faites sur mesure. Les conditions écrites sur votre devis complètent celles-ci et l’emportent en cas de différence.",
        ],
      },
      {
        h: "Le devis",
        p: [
          "Chaque pièce sur mesure fait l’objet d’un devis écrit : la description de la pièce, ses dimensions, le prix en dirhams, l’acompte éventuel, les frais de livraison et de pose, et le délai de fabrication.",
          "Le devis est gratuit et ne vous engage à rien tant que vous ne l’avez pas accepté.",
        ],
      },
      {
        h: "La commande",
        p: [
          "La commande est ferme quand vous acceptez le devis par écrit (e-mail ou WhatsApp) et, si le devis le prévoit, quand l’acompte est réglé. La fabrication commence à ce moment-là.",
          "Les aperçus du site (dessins, rendus 3D, couleurs à l’écran) aident à choisir mais ne sont pas contractuels : le bois, le métal et le verre varient légèrement d’une pièce à l’autre.",
        ],
      },
      {
        h: "Prix et paiement",
        p: [
          "Les prix sont en dirhams marocains. Le montant, l’acompte, le solde et les moyens de paiement acceptés figurent sur le devis.",
        ],
      },
      {
        h: "Délais",
        p: [
          "Le délai écrit sur le devis court à partir de la commande ferme. Si un retard survient, nous vous prévenons tout de suite et convenons ensemble d’une nouvelle date.",
        ],
      },
      {
        h: "Livraison et pose",
        p: [
          "Nous livrons partout au Maroc. À Oujda et aux alentours, nous livrons nous-mêmes et pouvons poser la pièce le jour même ; ailleurs, la livraison passe par un transporteur.",
          "À la réception, vérifiez la pièce devant le livreur. Si elle est abîmée, notez-le sur le bon de livraison et envoyez-nous une photo le jour même : nous la réparons ou la remplaçons.",
          "Pour la pose, nous choisissons les fixations selon votre mur. Prévenez-nous s’il cache des tuyaux ou des câbles.",
        ],
      },
      {
        h: "Changer d’avis",
        p: [
          "Pièce prête à poser achetée à distance (par téléphone, WhatsApp ou e-mail, sans venir au showroom) : la loi n° 31-08 vous donne 7 jours après la livraison pour vous rétracter, sans avoir à vous justifier. La pièce doit revenir intacte, dans son emballage ; les frais de retour restent à votre charge. Nous vous remboursons dès réception.",
          "Pièce sur mesure : elle est fabriquée à vos dimensions et selon vos choix, elle ne peut donc être ni reprise ni échangée, comme le prévoit la loi n° 31-08.",
          "Pièce achetée au showroom : vous l’avez vue avant d’acheter, il n’y a pas de délai de rétractation. Parlez-nous-en quand même : on cherche toujours une solution.",
        ],
      },
      {
        h: "Garantie",
        p: [
          "Toutes nos pièces bénéficient de la garantie légale contre les défauts cachés. Si un défaut de fabrication apparaît (une LED qui s’éteint, un cadre qui se décolle), écrivez-nous avec une photo : nous réparons ou remplaçons.",
          "La garantie ne couvre pas la casse après la livraison, une pose faite par quelqu’un d’autre, ni l’usure due à un nettoyage inadapté (voir notre page entretien).",
        ],
      },
      {
        h: "En cas de désaccord",
        p: [
          `Écrivez-nous d’abord à ${BUSINESS.email} ou appelez-nous : la plupart des problèmes se règlent en une conversation. À défaut d’accord, le droit marocain s’applique et les tribunaux marocains compétents peuvent être saisis.`,
        ],
      },
    ],
  },
};

const en: Record<LegalDocId, LegalDoc> = {
  "mentions-legales": {
    title: "Legal notice",
    h1: "Legal notice",
    lede: "Who publishes this site, who hosts it, and how to reach us.",
    sections: [
      {
        h: "Publisher",
        p: [
          `${BUSINESS.name}, a decoration workshop (mirrors, stands, framed art and made-to-measure cutting).`,
          `Address: ${addressEn}.`,
          `Phone: ${phones}. Email: ${BUSINESS.email}.`,
          ...idLines({
            form: "Legal form:",
            director: "Publication director:",
            rc: "Trade register:",
            ice: "ICE:",
            taxId: "Tax ID:",
            cndp: "CNDP declaration:",
          }),
        ],
      },
      {
        h: "Hosting",
        p: ["Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, United States. vercel.com"],
      },
      {
        h: "Intellectual property",
        p: [
          "The texts, photographs, drawings, 3D models and logo on this site belong to Interya or are used with their authors’ permission. Please do not reproduce them without our written consent.",
          "The images you create with the 3D configurator are yours: share them freely.",
        ],
      },
      {
        h: "What the site shows",
        p: [
          "3D renders, on-screen colours and weights are previews. Only the quote we send you sets the piece, its price and its lead time.",
        ],
      },
      {
        h: "Write to us",
        p: [`A question about this site, or a mistake to report: ${BUSINESS.email}.`],
      },
    ],
  },
  confidentialite: {
    title: "Privacy policy",
    h1: "Your data",
    lede: "What we receive when you contact us, what we do with it, and how to exercise your rights. No advertising, no reselling, no tracking cookies.",
    sections: [
      {
        h: "Who is responsible",
        p: [`${BUSINESS.name}, ${addressEn}. For any question about your data: ${BUSINESS.email}.`],
      },
      {
        h: "What we receive",
        p: [
          "Only what you choose to send us: your name, phone number, city, email, message, photos, files and the choices you made in the configurator.",
          FORM.en,
        ],
      },
      {
        h: "Why",
        p: [
          "To answer you, send you a quote, make, deliver and fit your piece, and follow up after fitting. Your details are used for nothing else: no advertising, no mailing list, no reselling.",
        ],
      },
      {
        h: "Who sees it",
        p: [
          "The workshop team, and the services that let us talk to you:",
          ...PROCESSORS.en,
          "Some of these services process data outside Morocco. We use them only to exchange with you.",
          ...ASSISTANT.en,
        ],
      },
      {
        h: "How long",
        p: ["As long as it takes to handle your request and follow your order. Invoices are kept for as long as the law requires."],
      },
      {
        h: "Visit counting and cookies",
        p: [
          "The site counts visits with Vercel Web Analytics and measures its speed with Vercel Speed Insights. Neither sets a cookie or tells us who you are: we see totals (pages viewed, country, type of device), never a person.",
          ...AUDIENCE.en,
          "When you send an order or a form, the site sets one technical cookie, “iy_dev”: a random number, kept for a year, used only to limit how many sends come from one device, to stop bots. It holds nothing about you and only our server reads it.",
          "The site sets no advertising or tracking cookies. That is why it does not ask for your consent when you arrive.",
        ],
      },
      {
        h: "Your rights",
        p: [
          `Law 09-08 gives you the right to access your data, have it corrected or deleted, and object to its use. Write to us at ${BUSINESS.email} and we will act on it.`,
          "If our answer does not satisfy you, you can contact Morocco’s data protection authority, the CNDP, at www.cndp.ma.",
        ],
      },
    ],
  },
  "conditions-de-vente": {
    title: "Terms of sale",
    h1: "Terms of sale",
    lede: "How an order with Interya works, from the quote to the fitting. Your quote always gives the amounts and lead times for your own order.",
    sections: [
      {
        h: "What they cover",
        p: [
          "Every piece Interya sells in Morocco: ready-to-hang pieces from the showroom and made-to-measure pieces. The terms written on your quote complete these and prevail where they differ.",
        ],
      },
      {
        h: "The quote",
        p: [
          "Every made-to-measure piece gets a written quote: a description of the piece, its size, the price in dirhams, any deposit, delivery and fitting costs, and the making time.",
          "The quote is free and commits you to nothing until you accept it.",
        ],
      },
      {
        h: "The order",
        p: [
          "The order is firm once you accept the quote in writing (email or WhatsApp) and, if the quote asks for one, once the deposit is paid. Making starts then.",
          "The previews on the site (drawings, 3D renders, on-screen colours) help you choose but are not binding: wood, metal and glass vary slightly from one piece to the next.",
        ],
      },
      {
        h: "Prices and payment",
        p: ["Prices are in Moroccan dirhams. The amount, deposit, balance and accepted payment methods are on the quote."],
      },
      {
        h: "Lead times",
        p: [
          "The lead time on the quote runs from the firm order. If a delay comes up, we tell you straight away and agree a new date together.",
        ],
      },
      {
        h: "Delivery and fitting",
        p: [
          "We deliver all over Morocco. In and around Oujda we deliver ourselves and can fit the piece the same day; elsewhere, delivery is by carrier.",
          "When the piece arrives, check it in front of the driver. If it is damaged, note it on the delivery slip and send us a photo the same day: we repair or replace it.",
          "For fitting, we choose the fixings to suit your wall. Tell us if it hides pipes or cables.",
        ],
      },
      {
        h: "Changing your mind",
        p: [
          "Ready-to-hang piece bought at a distance (by phone, WhatsApp or email, without coming to the showroom): Moroccan law 31-08 gives you 7 days after delivery to withdraw, with no reason needed. The piece must come back intact, in its packaging; return costs are yours. We refund you as soon as it arrives.",
          "Made-to-measure piece: it is made to your size and your choices, so it cannot be taken back or exchanged, as law 31-08 provides.",
          "Piece bought at the showroom: you saw it before buying, so there is no withdrawal period. Talk to us anyway: we always look for a solution.",
        ],
      },
      {
        h: "Warranty",
        p: [
          "All our pieces carry the legal warranty against hidden defects. If a manufacturing fault shows up (an LED that goes out, a frame that comes unstuck), write to us with a photo: we repair or replace.",
          "The warranty does not cover breakage after delivery, fitting done by someone else, or wear from unsuitable cleaning (see our care page).",
        ],
      },
      {
        h: "If we disagree",
        p: [
          `Write to us first at ${BUSINESS.email} or call us: most problems are settled in one conversation. Failing agreement, Moroccan law applies and the competent Moroccan courts may hear the case.`,
        ],
      },
    ],
  },
};

export const legalDocs: Record<Locale, Record<LegalDocId, LegalDoc>> = { fr, en };

export const legalCopy: Record<Locale, { updated: (d: string) => string; nav: string }> = {
  fr: {
    updated: (d) => `Mis à jour le ${new Date(d).toLocaleDateString("fr-MA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}`,
    nav: "Informations légales",
  },
  en: {
    updated: (d) => `Updated ${new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}`,
    nav: "Legal information",
  },
};
