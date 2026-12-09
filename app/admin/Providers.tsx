"use client";
import Link from "next/link";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Theme } from "@astryxdesign/core/theme";
import { LinkProvider } from "@astryxdesign/core/Link";
import { LayerProvider } from "@astryxdesign/core/Layer";
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import frFR from "@astryxdesign/core/locales/fr-FR.generated.js";
import { interyaTheme } from "@/lib/admin/astryx/built/interya";
import { Toaster } from "@/components/admin/ui/toast";
import { type Theme as AdminTheme, themeCookie } from "@/lib/admin/theme";

const ThemeChoice = createContext<{ theme: AdminTheme; setTheme: (t: AdminTheme) => void }>({ theme: "system", setTheme: () => {} });

/** the profile's theme choice and the way to change it (user menu, Plus page) */
export const useThemeChoice = () => useContext(ThemeChoice);

/**
 * Astryx context for every admin page: the Interya theme, in the mode the profile chose
 * (cookie adm-theme), and next/link for every Astryx link so moving between pages stays
 * client-side, and Astryx's own words (skip link, close, menus) in French. LayerProvider hosts toasts and overlays; toasts sit at the bottom, near the
 * thumb and the action that caused them.
 *
 * A new choice applies at once: Astryx re-renders in the new mode, the old admin.css reads
 * data-theme on <html>, and the cookie keeps it for the next visit (the root layout reads it, so
 * the first byte is already in the right theme).
 */
export function AdminProviders({ mode, children }: { mode: AdminTheme; children: ReactNode }) {
  const [theme, set] = useState<AdminTheme>(mode);
  const setTheme = useCallback((t: AdminTheme) => {
    set(t);
    const html = document.documentElement;
    if (t === "system") html.removeAttribute("data-theme");
    else html.setAttribute("data-theme", t);
    document.cookie = themeCookie(t);
  }, []);
  return (
    <ThemeChoice.Provider value={{ theme, setTheme }}>
      <Theme theme={interyaTheme} mode={theme}>
        <InternationalizationProvider locale="fr-FR" messages={{ "fr-FR": frFR }}>
          <LinkProvider component={Link}>
            <LayerProvider>{children}<Toaster /></LayerProvider>
          </LinkProvider>
        </InternationalizationProvider>
      </Theme>
    </ThemeChoice.Provider>
  );
}
