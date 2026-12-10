/**
 * The language a staff member reads the admin in (CON-97, ADR 0007). French is the default.
 *
 * Two places, as ADR 0007 lays out: the person's choice lives in `admin_prefs.lang`, so it follows
 * them across devices; the cookie `adm-lang` keeps a copy on this device, so the root layout can
 * set `<html lang>` on the first byte (it also covers the sign-in pages, which have no session).
 */
export type AdminLang = "fr" | "en";

export const LANG_COOKIE = "adm-lang";

export function parseLang(v: unknown): AdminLang | null {
  return v === "fr" || v === "en" ? v : null;
}

/** the saved choice wins, then this device's cookie, then French */
export function pickLang(saved: AdminLang | null, cookie: AdminLang | null): AdminLang {
  return saved ?? cookie ?? "fr";
}

/** the Set-Cookie / document.cookie string for a choice */
export function langCookie(l: AdminLang): string {
  return `${LANG_COOKIE}=${l}; Path=/admin; Max-Age=31536000; SameSite=Lax`;
}
