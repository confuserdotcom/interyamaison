import Link from "next/link";
import { type Locale, locales } from "@/lib/locales";

/** FR / EN, keeping the current path */
export function LangSwitch({ lang, label, path = "", className = "lang" }: { lang: Locale; label: string; path?: string; className?: string }) {
  return (
    <nav className={className} aria-label={label}>
      {locales.map((l) => (
        <Link key={l} href={`/${l}${path}`} hrefLang={l} lang={l} aria-current={l === lang ? "true" : undefined}>
          {l.toUpperCase()}
        </Link>
      ))}
    </nav>
  );
}
