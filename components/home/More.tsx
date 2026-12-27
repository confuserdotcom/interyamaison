import Link from "@/components/site/Link";
import { category } from "@/lib/shop/catalog";
import type { Locale } from "@/lib/site";

const families = ["bois", "tableaux", "papier-peint"].map(category).filter(c => c !== null);

export function More({ lang, label }: { lang: Locale; label: string }) {
  return (
    <section className="home-more" aria-label={label}>
      <ul className="wrap">
        {families.map((c) => (
          <li key={c.id}><Link href={`/${lang}/catalogue/${c.id}`}><b>{c.name[lang]}</b><span>{c.line[lang]}</span></Link></li>
        ))}
      </ul>
    </section>
  );
}
