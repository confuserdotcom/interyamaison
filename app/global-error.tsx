"use client";
import { useSyncExternalStore } from "react";
import { ErrorBody } from "@/components/ErrorBody";
import { fontVars } from "@/lib/fonts";
import "./globals.css";
import "./galerie.css";

/**
 * The last net: the root layout itself broke, so this draws its own document (CON-105).
 * The language comes from the address; the server has none, so it draws French and the browser corrects it.
 */
const noop = () => () => {};

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const lang = useSyncExternalStore(
    noop,
    () => (location.pathname.startsWith("/en") ? "en" : "fr"),
    () => "fr" as const,
  );
  return (
    <html lang={lang} className={fontVars}>
      <body>
        <title>{lang === "en" ? "Error — Interya" : "Erreur — Interya"}</title>
        <ErrorBody lang={lang} error={error} retry={retry} />
      </body>
    </html>
  );
}
