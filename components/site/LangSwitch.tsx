"use client";
import Link from "@/components/site/Link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { type Locale, locales } from "@/lib/locales";
import { pagePath } from "@/lib/pagePath";

// The query and the hash only exist in the browser, so they are read from the address bar
// the same way the studio reads them (useStudioState.ts): nothing on the server, the real
// one in the browser right after hydration. Without this the studio's design, which lives
// in the query, would be thrown away on a language switch (CON-125).
const noSubscribe = () => () => {};
const readTail = () => window.location.search + window.location.hash;
const serverTail = () => "";

// The locale layout remounts. Only animate a deliberate language change.
let switchingTo: Locale | undefined;

/** FR / EN, keeping the current path, query and hash. In a frame shared by several pages the address says which one is open (pagePath, CON-425). */
export function LangSwitch({ lang, label, path = "", className = "lang" }: { lang: Locale; label: string; path?: string; className?: string }) {
  const here = pagePath(lang, path, usePathname());
  const tail = useSyncExternalStore(noSubscribe, readTail, serverTail);
  useLayoutEffect(() => {
    if (switchingTo !== lang) return;
    switchingTo = undefined;
    document.documentElement.dataset.nav = "";
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      document.querySelector("main")?.animate([{ opacity: 0.62 }, { opacity: 1 }], {
        duration: 480, easing: "cubic-bezier(.22,.61,.36,1)",
      });
    }
  }, [lang]);

  return (
    <nav className={className} aria-label={label}>
      {locales.map((l) => (
        <Link
          key={l}
          scroll={false}
          data-keep-scroll=""
          onNavigate={() => { switchingTo = l === lang ? undefined : l; }}
          href={`/${l}${here}${tail}`}
          hrefLang={l}
          lang={l}
          aria-current={l === lang ? "true" : undefined}
        >
          {l.toUpperCase()}
        </Link>
      ))}
    </nav>
  );
}