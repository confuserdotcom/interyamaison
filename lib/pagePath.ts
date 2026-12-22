/**
 * The page's path without its language, for a part of the site drawn once in a layout that several
 * pages share (the catalogue and its categories, CON-425). Such a part is not drawn again when the
 * page inside changes, so it only knows its section ("/catalogue"); the address says which page of
 * that section is open. Outside the section, the path it was given stands.
 */
export function pagePath(lang: string, section: string, address: string | null): string {
  return section && address?.startsWith(`/${lang}${section}/`) ? address.slice(lang.length + 1) : section;
}
