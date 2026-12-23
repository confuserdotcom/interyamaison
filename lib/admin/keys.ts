// The admin's keyboard (CON-93): one map of keys for every page, and the sheet that lists them.
// Pure: the hooks in components/admin/ui/useListKeys.ts and app/admin/(app)/Keys.tsx read
// keydown events through `readKey`; tests in keys.test.ts.
import type { AdminLang } from "./lang";
import type { NavItem } from "./nav";

/** "g" then one of these letters goes to that place, when the person may open it */
export const GO: Readonly<Record<string, NavItem["key"]>> = {
  t: "today",
  i: "inbox",
  o: "orders",
  c: "clients",
  d: "quotes",
  p: "production",
  l: "deliveries",
  a: "calendar",
};

/** how long after "g" the second letter still counts, as in Linear and Gmail */
export const CHORD_MS = 1200;

export type KeyEvent = { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; typing: boolean };

export type KeyAction =
  | { kind: "next" | "prev" | "select" | "clear" | "help" | "chord" }
  | { kind: "go"; place: NavItem["key"] }
  | null;

/**
 * What a key press means. `chord` says whether "g" was pressed within CHORD_MS. Keys never fire
 * while typing in a field, nor with Cmd, Ctrl or Alt held (those belong to the browser); Escape
 * is the one exception for fields, so it can let go of a search box.
 */
export function readKey(e: KeyEvent, chord: boolean): KeyAction {
  if (e.metaKey || e.ctrlKey || e.altKey) return null;
  if (e.typing) return e.key === "Escape" ? { kind: "clear" } : null;
  if (chord) {
    const place = GO[e.key.toLowerCase()];
    return place ? { kind: "go", place } : null;
  }
  switch (e.key) {
    case "j": return { kind: "next" };
    case "k": return { kind: "prev" };
    case "x":
    case "X": return { kind: "select" };
    case "Escape": return { kind: "clear" };
    case "?": return { kind: "help" };
    case "g": return { kind: "chord" };
    default: return null;
  }
}

/** the `g` letters this person can use: only places their role opens */
export function goKeys(places: readonly Pick<NavItem, "key" | "href" | "label" | "en">[]) {
  const byKey = new Map(places.map((p) => [p.key, p]));
  return Object.entries(GO).flatMap(([letter, key]) => {
    const p = byKey.get(key);
    return p ? [{ letter, href: p.href, label: p.label, en: p.en }] : [];
  });
}

/** `keys`: each one an Astryx <Kbd keys> string, so the badges match the palette's */
type Line = { keys: string[]; fr: string; en: string };

/** the sheet, in groups; the "Aller à" group is filled per person by `goKeys` */
export const SHEET: readonly { fr: string; en: string; lines: readonly Line[] }[] = [
  {
    fr: "Listes",
    en: "Lists",
    lines: [
      { keys: ["j"], fr: "Ligne suivante", en: "Next row" },
      { keys: ["k"], fr: "Ligne précédente", en: "Previous row" },
      { keys: ["enter"], fr: "Ouvrir la ligne", en: "Open the row" },
      { keys: ["x"], fr: "Cocher la ligne, là où une liste le permet", en: "Tick the row, where a list allows it" },
      { keys: ["shift + x"], fr: "Cocher jusqu'à cette ligne", en: "Tick every row up to this one" },
      { keys: ["esc"], fr: "Lâcher la ligne ou la recherche, et décocher tout", en: "Let go of the row or the search, and untick all" },
    ],
  },
  {
    fr: "Partout",
    en: "Everywhere",
    lines: [
      { keys: ["/"], fr: "Rechercher dans la page, sinon partout", en: "Search this page, else everywhere" },
      { keys: ["mod+k"], fr: "Rechercher et aller à", en: "Search and go to" },
      { keys: ["mod+j"], fr: "Ouvrir l'assistant, s'il est activé pour vous", en: "Open the assistant, when it is on for you" },
      { keys: ["["], fr: "Replier la barre latérale", en: "Fold the sidebar" },
      { keys: ["?"], fr: "Cette liste de raccourcis", en: "This list of shortcuts" },
    ],
  },
];

export const KEYS_TEXT: Record<AdminLang, { title: string; go: string; then: string; hint: string; palette: string }> = {
  fr: { title: "Raccourcis clavier", go: "Aller à", then: "puis", hint: "raccourcis", palette: "Raccourcis clavier" },
  en: { title: "Keyboard shortcuts", go: "Go to", then: "then", hint: "shortcuts", palette: "Keyboard shortcuts" },
};
