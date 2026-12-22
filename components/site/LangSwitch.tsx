"use client";
import Link from "@/components/site/Link";
import { useSyncExternalStore } from "react";
import { type Locale, locales } from "@/lib/locales";

// The query and the hash only exist in the browser, so they are read from the address bar
// the same way the studio reads them (useStudioState.ts): nothing on the server, the real
// one in the browser right after hydration. Without this the studio's design, which lives
// in the query, would be thrown away on a language switch (CON-125).
const noSubscribe = () => () => {};
const readTail = () => window.location.search + window.location.hash;
const serverTail = () => "";

/** FR / EN, keeping the current path, query and hash. */
export function LangSwitch({ lang, label, path = "", className = "lang", onNavigate }: { lang: Locale; label: string; path?: string; className?: string; onNavigate?: () => void }) {
  const tail = useSyncExternalStore(noSubscribe, readTail, serverTail);
  return (
    <nav className={className} aria-label={label}>
      {locales.map((l) => (
        <Link key={l} href={`/${l}${path}${tail}`} onClick={onNavigate} hrefLang={l} lang={l} aria-current={l === lang ? "true" : undefined}>
          {l.toUpperCase()}
        </Link>
      ))}
    </nav>
  );
}