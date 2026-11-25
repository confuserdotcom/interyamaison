import Link from "next/link";
import { roomSlugs } from "@/lib/roomPages";
import { CATEGORIES, type CategoryId, ROOM_LABELS, minPrice } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { getProducts } from "@/lib/shop/data";
import type { Locale } from "@/lib/site";
import { ArrowLink, Eyebrow, ProductCard } from "./ui";

export async function Catalogue({ lang, cat, room, budget }: { lang: Locale; cat: CategoryId | null; room?: string; budget?: string }) {
  const t = shopCopy[lang];
  const home = `/${lang}`;
  const all = await getProducts();
  const [lo, hi] = (budget ?? "").split("-").map((n) => (n ? Number(n) : null));
  const list = all.filter((p) =>
    (!cat || p.category === cat) &&
    (!room || p.rooms.includes(room as never)) &&
    (lo == null || minPrice(p) >= lo) && (hi == null || minPrice(p) < hi));
  const here = cat ? CATEGORIES.find((c) => c.id === cat)! : null;
  const base = cat ? `${home}/catalogue/${cat}` : `${home}/catalogue`;
  const qs = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const next = { room, budget, ...patch };
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v);
    const s = q.toString();
    return s ? `?${s}` : "";
  };

  return (
    <div className="shop">
      <header className="wrap shop-head">
        <Eyebrow>{t.shop.title}</Eyebrow>
        <h1 className="caps">{here ? here.name[lang] : t.shop.h1}</h1>
        <p className="lede">{here ? here.line[lang] : t.shop.lede}</p>
      </header>

      <nav className="wrap cat-tabs" aria-label={t.shop.title}>
        <Link href={`${home}/catalogue${qs({})}`} aria-current={!cat ? "page" : undefined}>{t.shop.all}</Link>
        {CATEGORIES.map((c) => (
          <Link key={c.id} href={`${home}/catalogue/${c.id}${qs({})}`} aria-current={cat === c.id ? "page" : undefined}>{c.name[lang]}</Link>
        ))}
      </nav>

      <form className="wrap filters" method="get" action={base}>
        <label>
          <span>{t.shop.room}</span>
          <select name="room" defaultValue={room ?? ""}>
            <option value="">—</option>
            {roomSlugs.map((r) => <option key={r} value={r}>{ROOM_LABELS[r][lang]}</option>)}
          </select>
        </label>
        <label>
          <span>{t.shop.budget}</span>
          <select name="budget" defaultValue={budget ?? ""}>
            {t.shop.budgets.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <button className="quiet-link as-button">OK</button>
        <p className="filters-count" aria-live="polite">{t.shop.count(list.length)}</p>
      </form>

      <section className="wrap">
        {list.length ? (
          <div className="pgrid">
            {list.map((p, i) => <ProductCard key={p.slug} p={p} lang={lang} priority={i < 4} />)}
          </div>
        ) : (
          <p className="empty-note">{t.shop.empty}</p>
        )}
      </section>

      <aside className="wrap shop-custom">
        <p className="caps-s">{t.shop.custom}</p>
        <div className="row-links">
          <ArrowLink href={`${home}/creer`}>{t.shop.customCta}</ArrowLink>
          <ArrowLink href={`${home}/photo`}>{t.shop.photoCta}</ArrowLink>
        </div>
      </aside>
    </div>
  );
}
