/**
 * What clients say about Interya, copied from public reviews only. Never
 * invent a review, a name or a figure: the rating and the count are exactly
 * what the Google listing showed on the day in `checked`.
 *
 * Facebook showed no reviews on that day. Instagram's "témoignages" stories
 * need a login and are not read yet.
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
