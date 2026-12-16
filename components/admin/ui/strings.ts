/**
 * The words the kit's controls say by themselves (step buttons, dialog buttons, toast close).
 * Everything a page says (labels, hints, errors) comes in through props, so pages own their text.
 * The admin is written in French today; every control takes `lang` so an English page costs nothing.
 */
export type KitLang = "fr" | "en";

export const KIT_TEXT = {
  fr: {
    decrease: "Diminuer",
    increase: "Augmenter",
    cancel: "Annuler",
    confirm: "Confirmer",
    close: "Fermer",
    required: "obligatoire",
    choose: "Choisir…",
    add: "Ajouter…",
    emptyValue: "vide",
    undo: "Annuler",
    undone: "Annulé",
    saving: "Enregistrement…",
    notSaved: "Pas enregistré\u00a0: ",
    retry: "Réessayer",
    refused: "le changement a été refusé",
    noAnswer: "le serveur ne répond pas",
    offline: "hors ligne",
    offlineBanner: "Hors ligne · les changements reprendront à la reconnexion",
    facts: "En bref",
    send: "Envoyer",
    list: "Liste",
    record: "Fiche",
    openPage: "Ouvrir la page",
    ownPage: "Cette ligne s'ouvre sur sa propre page.",
    see: "Voir",
    endOfList: "fin de la liste",
    loading: "Chargement…",
  },
  en: {
    decrease: "Decrease",
    increase: "Increase",
    cancel: "Cancel",
    confirm: "Confirm",
    close: "Close",
    required: "required",
    choose: "Choose…",
    add: "Add…",
    emptyValue: "empty",
    undo: "Undo",
    undone: "Undone",
    saving: "Saving…",
    notSaved: "Not saved: ",
    retry: "Try again",
    refused: "the change was refused",
    noAnswer: "the server is not answering",
    offline: "offline",
    offlineBanner: "Offline · changes will resume when you reconnect",
    facts: "At a glance",
    send: "Send",
    list: "List",
    record: "Record",
    openPage: "Open the page",
    ownPage: "This row opens on its own page.",
    see: "See it",
    endOfList: "end of the list",
    loading: "Loading…",
  },
} as const satisfies Record<KitLang, Record<string, string>>;

export const kitText = (lang: KitLang = "fr") => KIT_TEXT[lang];
