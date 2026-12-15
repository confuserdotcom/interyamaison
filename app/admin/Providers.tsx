"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Theme } from "@astryxdesign/core/theme";
import { LinkProvider } from "@astryxdesign/core/Link";
import { LayerProvider } from "@astryxdesign/core/Layer";
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import en from "@astryxdesign/core/locales/en.generated.js";
import frFR from "@astryxdesign/core/locales/fr-FR.generated.js";
import { interyaTheme } from "@/lib/admin/astryx/built/interya";
import { Toaster } from "@/components/admin/ui/toast";
import { type AdminLang, langCookie } from "@/lib/admin/lang";
import { translator } from "@/lib/admin/i18n";
import { saveLang } from "@/lib/admin/prefsActions";
import { type Theme as AdminTheme, themeCookie } from "@/lib/admin/theme";

const ThemeChoice = createContext<{ theme: AdminTheme; setTheme: (t: AdminTheme) => void }>({ theme: "system", setTheme: () => {} });

/** the profile's theme choice and the way to change it (user menu, Plus page) */
export const useThemeChoice = () => useContext(ThemeChoice);

type LangChoice = {
  lang: AdminLang;
  /** the person picks a language: saved on their row and this device, the page redrawn in it */
  setLang: (l: AdminLang) => Promise<boolean>;
  /** this device catches up with a choice made elsewhere: cookie and redraw, nothing saved */
  adopt: (l: AdminLang) => void;
};
const LangChoice = createContext<LangChoice>({ lang: "fr", setLang: async () => true, adopt: () => {} });

/** the admin language (CON-97): every client part reads it here */
export const useAdminLang = () => useContext(LangChoice);

/** `t` for a client part: the admin's words in the person's language (ADR 0017) */
export const useT = () => translator(useContext(LangChoice).lang);

/** Astryx's own words (skip link, close, menus, dates) in the admin language */
const astryx = (locale: string, messages: typeof en) => ({ locale, messages: { [locale]: messages } });
const ASTRYX = { fr: astryx("fr-FR", frFR), en: astryx("en", en) };

/**
 * Astryx context for every admin page: the Interya theme, in the mode the profile chose
 * (cookie adm-theme), and next/link for every Astryx link so moving between pages stays
 * client-side, and Astryx's own words (skip link, close, menus) in the person's language (CON-97). LayerProvider hosts toasts and overlays; toasts sit at the bottom, near the
 * thumb and the action that caused them.
 *
 * A new choice applies at once: Astryx re-renders in the new mode, the CSS tokens read
 * data-theme on <html>, and the cookie keeps it for the next visit (the root layout reads it, so
 * the first byte is already in the right theme).
 */
export function AdminProviders({ mode, lang: firstLang, children }: { mode: AdminTheme; lang: AdminLang; children: ReactNode }) {
  const [theme, set] = useState<AdminTheme>(mode);
  // the language shows at once; the refresh then redraws the server parts (page text, html lang)
  const router = useRouter();
  const [lang, setL] = useState<AdminLang>(firstLang);
  const [seen, setSeen] = useState(firstLang);
  if (seen !== firstLang) {
    setSeen(firstLang);
    setL(firstLang);
  }
  const adopt = useCallback((l: AdminLang) => {
    setL(l);
    document.documentElement.lang = l;
    document.cookie = langCookie(l);
    router.refresh();
  }, [router]);
  // saved before the refresh, so the app layout never reads the old choice and turns it back
  const setLang = useCallback(async (l: AdminLang) => {
    setL(l);
    document.documentElement.lang = l;
    const ok = await saveLang(l).then((r) => r.ok, () => false);
    router.refresh();
    return ok;
  }, [router]);
  const setTheme = useCallback((t: AdminTheme) => {
    set(t);
    const html = document.documentElement;
    if (t === "system") html.removeAttribute("data-theme");
    else html.setAttribute("data-theme", t);
    document.cookie = themeCookie(t);
  }, []);
  return (
    <LangChoice value={{ lang, setLang, adopt }}>
    <ThemeChoice.Provider value={{ theme, setTheme }}>
      <Theme theme={interyaTheme} mode={theme}>
        <InternationalizationProvider locale={ASTRYX[lang].locale} messages={ASTRYX[lang].messages}>
          <LinkProvider component={Link}>
            <LayerProvider>{children}<Toaster /></LayerProvider>
          </LinkProvider>
        </InternationalizationProvider>
      </Theme>
    </ThemeChoice.Provider>
    </LangChoice>
  );
}
