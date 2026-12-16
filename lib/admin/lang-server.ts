import "server-only";
import { cookies } from "next/headers";
import { type AdminLang, LANG_COOKIE, parseLang, pickLang } from "./lang";
import { type T, translator } from "./i18n";

/**
 * The language a server page draws its words in (CON-97). This device's cookie: the shell brings
 * it in line with the person's saved choice on the first load, then redraws. `?lang=` still wins,
 * so a preview or a test can show either language without changing anyone's setting.
 */
export async function adminLang(override?: string | null): Promise<AdminLang> {
  return parseLang(override) ?? pickLang(null, parseLang((await cookies()).get(LANG_COOKIE)?.value));
}

/** `t` for a server page or action, in the language above (ADR 0017) */
export async function adminT(override?: string | null): Promise<T> {
  return translator(await adminLang(override));
}
