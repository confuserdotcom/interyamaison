import "server-only";
import { cookies } from "next/headers";
import { type AdminLang, LANG_COOKIE, parseLang, pickLang } from "./lang";

/**
 * The language a server page draws its words in (CON-97). This device's cookie: the shell brings
 * it in line with the person's saved choice on the first load, then redraws. `?lang=` still wins,
 * so a preview or a test can show either language without changing anyone's setting.
 */
export async function adminLang(override?: string | null): Promise<AdminLang> {
  return parseLang(override) ?? pickLang(null, parseLang((await cookies()).get(LANG_COOKIE)?.value));
}
