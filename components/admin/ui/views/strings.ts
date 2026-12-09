import type { Layout } from "@/lib/admin/views/query";

/** words the views kit says by itself; pages pass their own field and value labels, already translated */
export type ViewLang = "fr" | "en";

const TEXT = {
  fr: {
    layout: "Affichage",
    layouts: { list: "Liste", board: "Tableau", cards: "Cartes" } satisfies Record<Layout, string>,
    search: "Rechercher",
    filter: "Filtrer",
    removeFilter: (field: string, value: string) => `Retirer le filtre ${field} : ${value}`,
    clearFilters: "Effacer les filtres",
    sort: "Trier",
    asc: "Croissant",
    desc: "Décroissant",
    group: "Grouper par",
    noGroup: "Aucun groupe",
    column: "Colonne",
    move: "Déplacer",
    moveTo: "Déplacer vers",
    empty: "Rien ne correspond à ces filtres.",
    emptyHint: "Retirez un filtre ou changez la recherche.",
    emptyColumn: "Vide",
    count: (n: number) => (n <= 1 ? `${n} élément` : `${n} éléments`),
    dragHint: "Espace pour prendre la carte, flèches pour la déplacer, Espace pour la poser, Échap pour annuler.",
    picked: (title: string, column: string) => `${title} prise, dans ${column}.`,
    over: (column: string) => `Au-dessus de ${column}.`,
    dropped: (title: string, column: string) => `${title} posée dans ${column}.`,
    cancelled: (title: string) => `${title} remise à sa place.`,
  },
  en: {
    layout: "Layout",
    layouts: { list: "List", board: "Board", cards: "Cards" } satisfies Record<Layout, string>,
    search: "Search",
    filter: "Filter",
    removeFilter: (field: string, value: string) => `Remove filter ${field}: ${value}`,
    clearFilters: "Clear filters",
    sort: "Sort",
    asc: "Ascending",
    desc: "Descending",
    group: "Group by",
    noGroup: "No grouping",
    column: "Column",
    move: "Move",
    moveTo: "Move to",
    empty: "Nothing matches these filters.",
    emptyHint: "Remove a filter or change the search.",
    emptyColumn: "Empty",
    count: (n: number) => (n === 1 ? "1 item" : `${n} items`),
    dragHint: "Space to pick up the card, arrows to move it, Space to drop it, Escape to cancel.",
    picked: (title: string, column: string) => `${title} picked up, in ${column}.`,
    over: (column: string) => `Over ${column}.`,
    dropped: (title: string, column: string) => `${title} dropped in ${column}.`,
    cancelled: (title: string) => `${title} put back.`,
  },
} as const;

export const viewText = (lang: ViewLang = "fr") => TEXT[lang] ?? TEXT.fr;
