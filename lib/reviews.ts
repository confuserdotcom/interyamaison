/**
 * What clients say about Interya, copied from public reviews only. Never
 * invent a review, a name or a figure: the rating and the count are exactly
 * what the Google listing showed on the day in `checked`.
 *
 * Facebook showed no reviews on that day.
 *
 * `MESSAGES` are clients' own messages that Interya shared in the
 * "témoignages" highlight on Instagram (read 2026-11-19, then from the
 * owner's own captures on 2026-12-17). The stories hide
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

/** What somebody wrote, in their own words; a new line where they sent a new message. */
export type Said = {
  text: string;
  /** "ary-Latn" is Moroccan Darija written in Latin letters */
  lang: "fr" | "ary-Latn";
  fr: string;
  en: string;
};

/**
 * A client's message that Interya shared on Instagram, with what Interya wrote before and after
 * it. No name, no stars. The screenshots themselves are never shown: they carry phone numbers and
 * profile pictures. `photo` is the picture the client sent, cut out of the conversation.
 */
export type Message = Said & { asked?: Said; reply?: Said; photo?: { src: string; w: number; h: number; bg: string; fr: string; en: string } };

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
    asked: { text: "Salam khti\nBien reçu ?", lang: "ary-Latn", fr: "Bonjour, bien reçu ?", en: "Hello, did it arrive safely?" },
    text: "Oui bien recu tbarkallah 3likom waslat okifma kant matwa93aha\n🙏🏻",
    lang: "ary-Latn",
    fr: "Oui, bien reçu, bravo à vous : il est arrivé exactement comme je l’attendais.",
    en: "Yes, received, well done: it arrived exactly as I hoped.",
  },
  {
    photo: {
      src: "/photos/client-miroir-ondule.jpg", w: 560, h: 750, bg: "#b5aa98",
      fr: "Le miroir ondulé à cadre doré accroché chez la cliente, photo qu’elle a envoyée", en: "The wavy gold-framed mirror on the client’s wall, in the photo the client sent",
    },
    text: "J’ai adoré lah y3tikom seha 🙏🏻🥰",
    lang: "ary-Latn",
    fr: "J’ai adoré, merci, que Dieu vous garde.",
    en: "I loved it. Thank you, bless you.",
    reply: { text: "Bse7tk lala 🤍🤎", lang: "ary-Latn", fr: "Profitez-en bien !", en: "Enjoy it!" },
  },
  {
    asked: { text: "Kiwslatk lmraya? Hya hadik?", lang: "ary-Latn", fr: "Le miroir est bien arrivé ? C’est bien celui-là ?", en: "How did the mirror arrive? Is it the right one?" },
    text: "Weslatni hiya hadik comme sur les photos merci beaucoup ☺️",
    lang: "ary-Latn",
    fr: "Je l’ai reçu, c’est bien celui-là, comme sur les photos, merci beaucoup.",
    en: "It reached me, the very same one, just like in the photos. Thank you so much.",
    reply: { text: "Mre7baa, c’est un plaisir ✨", lang: "ary-Latn", fr: "Bienvenue, c’est un plaisir.", en: "You’re welcome, it’s a pleasure." },
  },
  {
    text: "Lah i3tik sehaa merci bcp\nMhm la page ha hia 3ndi ila kant chi haja jdida ncommandeha\nEt merci mra khra",
    lang: "ary-Latn",
    fr: "Merci, que Dieu vous garde, merci beaucoup. J’ai gardé votre page : s’il y a du nouveau, je commande. Et merci encore.",
    en: "Thank you, bless you, thanks a lot. I’ve kept your page: if there’s anything new, I’ll order it. And thanks again.",
    reply: { text: "Mre7ba bikk, mazal ghykon ljadid nchalah 😍", lang: "ary-Latn", fr: "Avec plaisir, il y aura encore du nouveau, inch’Allah.", en: "You’re welcome, there will be more new pieces, God willing." },
  },
  {
    text: "Ma chérie merci pour votre service 🥰",
    lang: "fr",
    fr: "Ma chérie, merci pour votre service.",
    en: "Thank you so much for your service, dear.",
    reply: { text: "Merci à vous pour votre confiance. 💗", lang: "fr", fr: "Merci à vous pour votre confiance.", en: "Thank you for your trust." },
  },
];
