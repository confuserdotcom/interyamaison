import type { AdminLang } from "@/lib/admin/lang";
import { ROLE_LABEL, type Role } from "@/lib/admin/permissions/matrix";

/** the admin frame's own words (CON-97): sidebar, top bar, account menu, phone bar */
export const SHELL_TEXT = {
  fr: {
    unanswered: (n: number) => `, ${n} sans réponse`,
    fold: (what: string) => `Replier ${what}`,
    holdsHere: "La page ouverte est dans ce groupe, il reste déplié",
    unfold: (what: string) => `Déplier ${what}`,
    foldMenu: "Replier le menu ( [ )",
    unfoldMenu: "Déplier le menu ( [ )",
    main: "Principal",
    manage: "Gestion",
    topBar: "Barre du haut",
    search: "Rechercher",
    searchHint: "Rechercher…",
    notifications: "Notifications",
    help: "Aide",
    assistant: "Assistant",
    demo: (at: string) => `Démo en cours : les données d'exemple s'effacent toutes seules le ${at}.`,
    demoManage: "Gérer la démo",
    accountMenu: (name: string, role: string) => `${name}, ${role} : menu du compte`,
    theme: "Thème",
    sounds: "Sons",
    language: "Langue",
    customise: "Personnaliser le menu",
    signOut: "Se déconnecter",
    shortcuts: "Admin, raccourcis",
    inboxShort: "Boîte",
    saveFailed: "Le menu n'a pas pu être enregistré. Réessayez.",
    resetFailed: "Le menu n'a pas pu être rétabli. Réessayez.",
    langFailed: "La langue n'a pas pu être enregistrée. Réessayez.",
  },
  en: {
    unanswered: (n: number) => `, ${n} unanswered`,
    fold: (what: string) => `Collapse ${what}`,
    holdsHere: "The open page is in this group, so it stays expanded",
    unfold: (what: string) => `Expand ${what}`,
    foldMenu: "Collapse the menu ( [ )",
    unfoldMenu: "Expand the menu ( [ )",
    main: "Main",
    manage: "Management",
    topBar: "Top bar",
    search: "Search",
    searchHint: "Search…",
    notifications: "Notifications",
    help: "Help",
    assistant: "Assistant",
    demo: (at: string) => `Demo running: the sample data deletes itself on ${at}.`,
    demoManage: "Manage the demo",
    accountMenu: (name: string, role: string) => `${name}, ${role}: account menu`,
    theme: "Theme",
    sounds: "Sounds",
    language: "Language",
    customise: "Customise the menu",
    signOut: "Sign out",
    shortcuts: "Admin, shortcuts",
    inboxShort: "Inbox",
    saveFailed: "The menu could not be saved. Try again.",
    resetFailed: "The menu could not be reset. Try again.",
    langFailed: "The language could not be saved. Try again.",
  },
} satisfies Record<AdminLang, Record<string, unknown>>;

export const ROLE_TEXT: Record<AdminLang, Record<Role, string>> = {
  fr: ROLE_LABEL,
  en: { owner: "Owner", manager: "Manager", staff: "Workshop", artisan: "Artisan", accountant: "Accountant" },
};

/** each language named in itself, so a person who cannot read the current one still finds theirs */
export const LANG_CHOICES: { v: AdminLang; label: string }[] = [
  { v: "fr", label: "Français" },
  { v: "en", label: "English" },
];
