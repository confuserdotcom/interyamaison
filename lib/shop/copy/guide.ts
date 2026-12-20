// The shop's words for "guide", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

const fr = {
  title: "Conseil",
  h1: "Trouvons la bonne pièce",
  lede: "Trois questions, et on vous montre ce qui ira le mieux chez vous.",
  q: ["Pour quelle pièce ?", "Quelle envie ?", "Quel budget ?"],
  moods: [["light", "Plus de lumière"], ["space", "Agrandir l’espace"], ["warm", "Réchauffer"], ["statement", "Une pièce qui se remarque"]] as [string, string][],
  budgets: [["1000", "Moins de 1 000 DH"], ["2000", "1 000 – 2 000 DH"], ["4000", "2 000 – 4 000 DH"], ["9999", "Plus de 4 000 DH"]] as [string, string][],
  results: "Nos conseils pour vous",
  restart: "Recommencer",
  back: "Retour",
  ask: "Une question précise ? Demandez à notre conseiller.",
};

export type GuideWords = typeof fr;

const en: GuideWords = {
  title: "Advice",
  h1: "Let’s find the right piece",
  lede: "Three questions, and we show you what will work best in your home.",
  q: ["For which room?", "What are you after?", "What budget?"],
  moods: [["light", "More light"], ["space", "Make it feel bigger"], ["warm", "Warm it up"], ["statement", "A piece people notice"]],
  budgets: [["1000", "Under 1,000 DH"], ["2000", "1,000 – 2,000 DH"], ["4000", "2,000 – 4,000 DH"], ["9999", "Over 4,000 DH"]],
  results: "Our picks for you",
  restart: "Start again",
  back: "Back",
  ask: "A specific question? Ask our advisor.",
};

export const guideWords = { fr, en };
