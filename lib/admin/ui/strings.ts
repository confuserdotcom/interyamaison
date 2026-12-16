/**
 * Words the shared kit says on its own (labels it adds around what pages pass in).
 * French first, English second, as docs/ADMIN-DESIGN.md asks. Pages pass their own
 * titles and labels already translated.
 */
export type AdminLang = "fr" | "en";

const TEXT = {
  fr: {
    breadcrumb: "Fil d'Ariane",
    search: "Rechercher",
    more: "Plus d'actions",
    progress: "Avancement",
    stepOf: (n: number, total: number) => `Étape ${n} sur ${total}`,
    nextStep: (label: string) => `Suite : ${label}`,
    close: "Fermer",
    clearSearch: "Effacer la recherche",
    emptySearch: (q: string) => `Rien ne correspond à « ${q} ».`,
    emptySearchHint: "Vérifiez l'orthographe ou cherchez un numéro de téléphone.",
    loading: "Chargement",
  },
  en: {
    breadcrumb: "Breadcrumb",
    search: "Search",
    more: "More actions",
    progress: "Progress",
    stepOf: (n: number, total: number) => `Step ${n} of ${total}`,
    nextStep: (label: string) => `Next: ${label}`,
    close: "Close",
    clearSearch: "Clear search",
    emptySearch: (q: string) => `Nothing matches "${q}".`,
    emptySearchHint: "Check the spelling or search a phone number.",
    loading: "Loading",
  },
} as const;

export type KitText = (typeof TEXT)[AdminLang];

export function kitText(lang: AdminLang = "fr"): KitText {
  return TEXT[lang] ?? TEXT.fr;
}
