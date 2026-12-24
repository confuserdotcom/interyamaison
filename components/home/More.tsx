import Link from "@/components/site/Link";
import { CATEGORIES } from "@/lib/shop/catalog";
import type { Locale } from "@/lib/site";

const FIRST = ["miroirs", "bois", "neons"];

/** What else the atelier makes, by name: the page's first screens belong to wood, mirrors and neon. */
export function More({ lang, label }: { lang: Locale; label: string }) {
  return (
    <section className="home-more" aria-label={label}>
      <ul className="wrap">
        {CATEGORIES.filter((c) => !FIRST.includes(c.id)).map((c) => (
          <li key={c.id}><Link href={`/${lang}/catalogue/${c.id}`}><b>{c.name[lang]}</b><span>{c.line[lang]}</span></Link></li>
        ))}
      </ul>
    </section>
  );
}
