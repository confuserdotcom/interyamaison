/**
 * What clients say about Interya, copied from public reviews only. Never
 * invent a review, a name or a figure: the rating and the count are exactly
 * what the Google listing showed on the day in `checked`.
 *
 * Facebook showed no reviews on that day.
 *
 * `MESSAGES` are clients' own messages that Interya shared in the
 * "témoignages" highlight on Instagram (read 2026-11-19). The stories hide
 * who wrote them, so no name is shown; the text is copied as written,
 * Latin-script Darija included.
 */

export type Review = {
  /** the name as the reviewer shows it */
  author: string;
  stars: 1 | 2 | 3 | 4 | 5;
  /** their own words, untouched */
  text: string;
  /** the language they wrote in */
  lang: "ar" | "fr" | "en";
  /** our translation, shown under the original */
  fr: string;
  en: string;
  source: "google";
};

/** A client's message that Interya shared on Instagram. No name, no stars. */
export type Message = {
  /** their own words, untouched; a new line where they sent a new message */
  text: string;
  /** "ary-Latn" is Moroccan Darija written in Latin letters */
  lang: "fr" | "ary-Latn";
  fr: string;
  en: string;
};

/** The highlight the messages come from. */
export const INSTAGRAM_HIGHLIGHT = {
  url: "https://www.instagram.com/stories/highlights/18486345814057826/",
  checked: "2026-11-19",
};

export const GOOGLE = {
  /** the business listing on Google Maps ("Interya Décoration Oujda") */
  url: "https://www.google.com/maps?cid=14109861533453234380",
  rating: 5,
  count: 2,
  checked: "2026-11-18",
};

export const REVIEWS: Review[] = [
  {
    author: "إيمان",
    stars: 5,
    text: "صراحة مرايات زوينين وتعاملهم زوين",
    lang: "ar",
    fr: "Franchement, de beaux miroirs, et un accueil agréable.",
    en: "Honestly, lovely mirrors, and they are lovely to deal with.",
    source: "google",
  },
];

export const MESSAGES: Message[] = [
  {
    text: "Oui bien recu tbarkallah 3likom waslat okifma kant matwa93aha",
    lang: "ary-Latn",
    fr: "Oui, bien reçu, bravo à vous : il est arrivé exactement comme je l’attendais.",
    en: "Yes, received, well done: it arrived exactly as I hoped.",
  },
  {
    text: "Weslatni hiya hadik comme sur les photos merci beaucoup",
    lang: "ary-Latn",
    fr: "Je l’ai reçu, c’est bien celui-là, comme sur les photos, merci beaucoup.",
    en: "It reached me, the very same one, just like in the photos. Thank you so much.",
  },
  {
    text: "J’ai adoré lah y3tikom seha",
    lang: "ary-Latn",
    fr: "J’ai adoré, merci, que Dieu vous garde.",
    en: "I loved it. Thank you, bless you.",
  },
  {
    text: "Lah i3tik sehaa merci bcp\nMhm la page ha hia 3ndi ila kant chi haja jdida ncommandeha",
    lang: "ary-Latn",
    fr: "Merci, que Dieu vous garde, merci beaucoup. J’ai gardé votre page : s’il y a du nouveau, je commande.",
    en: "Thank you, bless you, thanks a lot. I’ve kept your page: if there’s anything new, I’ll order it.",
  },
  {
    text: "Ma chérie merci pour votre service",
    lang: "fr",
    fr: "Ma chérie, merci pour votre service.",
    en: "Thank you so much for your service, dear.",
  },
];
