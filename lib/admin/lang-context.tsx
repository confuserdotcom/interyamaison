"use client";
import { createContext, useContext } from "react";
import type { AdminLang } from "@/lib/admin/lang";
import { translator } from "@/lib/admin/i18n";

/**
 * The admin language on the client (CON-97, ADR 0017). It lives apart from AdminProviders so the
 * kit (components/admin/ui) can read it too: Providers already imports the kit's Toaster.
 */
export type LangChoice = {
  lang: AdminLang;
  /** the person picks a language: saved on their row and this device, the page redrawn in it */
  setLang: (l: AdminLang) => Promise<boolean>;
  /** this device catches up with a choice made elsewhere: cookie and redraw, nothing saved */
  adopt: (l: AdminLang) => void;
};
export const LangContext = createContext<LangChoice>({ lang: "fr", setLang: async () => true, adopt: () => {} });

/** the admin language (CON-97): every client part reads it here */
export const useAdminLang = () => useContext(LangContext);

/** `t` for a client part: the admin's words in the person's language (ADR 0017) */
export const useT = () => translator(useContext(LangContext).lang);

/** a kit control's language: the one a page forces (tests, stories), else the person's */
export function useKitLang(forced?: AdminLang): AdminLang {
  const lang = useContext(LangContext).lang;
  return forced ?? lang;
}
