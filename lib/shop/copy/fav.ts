// The shop's words for favourites and "recently seen" (CON-389), in French and English. One file per
// area so a browser component loads only the words it shows (CON-352); lib/shop/copy.ts puts them together.

const fr = {
  title: "Mes favoris",
  lede: "Les pièces que vous avez gardées, avec leur prix d’aujourd’hui. La liste reste sur ce téléphone ou cet ordinateur : aucun compte, rien chez nous.",
  link: "Favoris",
  keep: "Ajouter aux favoris",
  add: (name: string) => `Ajouter ${name} aux favoris`,
  remove: (name: string) => `Retirer ${name} des favoris`,
  added: (name: string) => `${name} ajouté aux favoris.`,
  removed: (name: string) => `${name} retiré des favoris.`,
  empty: "Aucun favori pour l’instant. Touchez le cœur sur une pièce pour la garder ici.",
  browse: "Voir le catalogue",
  gone: "Cette pièce n’est plus vendue.",
  similar: "Voir des pièces proches",
  drop: "Retirer de la liste",
  count: (n: number) => `${n} pièce${n > 1 ? "s" : ""}`,
  seen: "Vus récemment",
  seenList: "Pièces vues récemment",
};

export type FavWords = typeof fr;

const en: FavWords = {
  title: "My favourites",
  lede: "The pieces you kept, at today’s prices. The list stays on this phone or computer: no account, nothing on our side.",
  link: "Favourites",
  keep: "Add to favourites",
  add: (name: string) => `Add ${name} to favourites`,
  remove: (name: string) => `Remove ${name} from favourites`,
  added: (name: string) => `${name} added to favourites.`,
  removed: (name: string) => `${name} removed from favourites.`,
  empty: "No favourites yet. Tap the heart on a piece to keep it here.",
  browse: "See the catalogue",
  gone: "This piece is no longer sold.",
  similar: "See similar pieces",
  drop: "Remove from the list",
  count: (n: number) => `${n} piece${n > 1 ? "s" : ""}`,
  seen: "Recently seen",
  seenList: "Pieces seen recently",
};

export const favWords = { fr, en };
