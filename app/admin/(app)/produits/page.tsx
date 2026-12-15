import { adminT } from "@/lib/admin/lang-server";
import { Package, Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { DataList, type ListTab, cardLook, chipLook, chipRowLook, primaryLook, quietLook } from "@/components/admin/ui";
import { can } from "@/lib/admin/permissions/matrix";
import { type T } from "@/lib/admin/i18n";
import { listHref } from "@/lib/admin/ui/listQuery";
import { requireCan } from "@/lib/auth/session";
import { CATEGORIES, type CategoryId, type Product, minPrice } from "@/lib/shop/catalog";
import { mad } from "@/lib/shop/order";
import { supabaseServer } from "@/lib/supabase/server";
import { importSeed } from "./actions";
import { OnlineButton } from "./OnlineButton";
import { ShopNav } from "../boutique/ShopNav";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Produits") };
}

const TABS = ["online", "hidden"] as const;
type Tab = (typeof TABS)[number];
type Row = { id: string; slug: string; category: CategoryId; active: boolean; featured: boolean; data: Product; position: number };
const CAT_IDS = CATEGORIES.map((c) => c.id) as string[];
const catName = (id: CategoryId, t: T) => CATEGORIES.find((c) => c.id === id)!.name[t.lang];

/** search is accent- and case-blind: "neon" finds "Néon" */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * The site's catalogue: what is online and what is hidden, by category, with search (CON-75).
 * The catalogue is tens of products, not thousands, so the page reads it whole and filters here;
 * paging would only add clicks.
 */
export default async function Products({ searchParams }: { searchParams: Promise<{ tab?: string; cat?: string; q?: string }> }) {
  const t = await adminT();
  const me = await requireCan("sales.read");
  const sp = await searchParams;
  const tab: Tab = sp.tab === "hidden" ? "hidden" : "online";
  const cat = CAT_IDS.includes(sp.cat ?? "") ? (sp.cat as CategoryId) : "";
  const term = (sp.q ?? "").trim().slice(0, 60);
  const writer = can(me.role, "catalogue.write");
  const sb = await supabaseServer();
  const { data, error } = await sb.from("products").select("id, slug, category, active, featured, data, position").order("position");
  const all = ((data ?? []) as unknown as Row[]).sort((a, b) => CAT_IDS.indexOf(a.category) - CAT_IDS.indexOf(b.category) || a.position - b.position);

  const header = (
    <header className="flex flex-wrap items-end justify-between gap-3 pb-4 sm:pb-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{t("Produits")}</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">{t("Le catalogue du site : prix, tailles, finitions, photos.")}</p>
      </div>
      {writer && (
        <div className="flex flex-wrap gap-2">
          <Link className={quietLook} href="/admin/produits/studio"><Sparkles aria-hidden="true" size={16} strokeWidth={1.75} />{t("Studio photo")}</Link>
          <Link className={primaryLook} href="/admin/produits/nouveau"><Plus aria-hidden="true" size={16} strokeWidth={1.75} />{t("Nouveau produit")}</Link>
        </div>
      )}
    </header>
  );

  // nothing in the database yet: the site shows the built-in test catalogue
  if (!error && !all.length) {
    return (
      <>
        {header}
        <ShopNav here="/admin/produits" />
        <section className={`${cardLook} mt-4 items-start`} data-catalogue-empty>
          <Package aria-hidden="true" size={24} strokeWidth={1.75} className="text-[var(--color-icon-secondary)]" />
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold">{t("Le site montre le catalogue de test")}</h2>
            <p className="text-sm text-[var(--color-text-secondary)]">{t("Importez-le pour le modifier, puis remplacez les prix, photos et textes par les vrais, ou masquez les produits qui n’existent pas.")}</p>
          </div>
          {writer && <form action={importSeed}><button className={primaryLook}>{t("Importer le catalogue de test")}</button></form>}
        </section>
      </>
    );
  }

  const inTab = all.filter((r) => r.active === (tab === "online"));
  const needle = fold(term);
  const rows = inTab.filter((r) => (!cat || r.category === cat) && (!needle || fold(`${r.data.name} ${r.data.kind.fr} ${r.slug}`).includes(needle)));
  const hidden = all.filter((r) => !r.active).length;

  const query = { q: term, tab, filters: (cat ? { cat } : {}) as Record<string, string> };
  const tabs: ListTab<Tab>[] = [
    { key: "online", label: t("En ligne"), count: all.length - hidden },
    { key: "hidden", label: t("Masqués"), count: hidden },
  ];
  const href = (change: Parameters<typeof listHref>[3]) => listHref("/admin/produits", query, TABS, change);

  return (
    <>
      {header}
      <ShopNav here="/admin/produits" />
      {error && <p className="alert alert-bad mb-3" role="alert">{t("Le catalogue n'a pas pu être lu. Rechargez la page.")}</p>}

      <div className="pt-4">
        <DataList
          path="/admin/produits"
          query={query}
          tabs={tabs}
          searchLabel={t("Nom ou type de produit")}
          filters={<Categories cat={cat} href={href} t={t} />}
          empty={tab === "hidden"
            ? { title: t("Aucun produit masqué."), description: t("Un produit masqué disparaît du site mais garde sa fiche. Vous le remettez en ligne d’un clic.") }
            : { title: cat ? t("Aucun produit en ligne dans {category}.", { category: catName(cat, t).toLowerCase() }) : t("Aucun produit en ligne.") }}
        >
          {rows.map((r, i) => (
            <ProductRow key={r.id} r={r} writer={writer} t={t} head={!cat && r.category !== rows[i - 1]?.category ? catName(r.category, t) : undefined} />
          ))}
        </DataList>
      </div>
    </>
  );
}

/** category chips: Tout plus one per category; one sideways row on phone, like the stock types */
function Categories({ cat, href, t }: { cat: string; href: (c: { filters: Record<string, string | null> }) => string; t: T }) {
  return (
    <nav aria-label={t("Catégorie")} className={chipRowLook} data-category-chips>
      <Link className={chipLook(!cat)} href={href({ filters: { cat: null } })} aria-current={!cat ? "page" : undefined}>{t("Tout")}</Link>
      {CATEGORIES.map((c) => (
        <Link key={c.id} className={chipLook(cat === c.id)} href={href({ filters: { cat: c.id } })} aria-current={cat === c.id ? "page" : undefined}>{c.name[t.lang]}</Link>
      ))}
    </nav>
  );
}

function ProductRow({ r, writer, head, t }: { r: Row; writer: boolean; head?: string; t: T }) {
  const p = r.data;
  const photo = p.images?.[0];
  const sizes = p.variants.length;
  return (
    <div className="flex flex-col" data-product={r.slug}>
      {head && <h2 className="px-3 pt-4 pb-1 text-xs font-semibold tracking-wide text-[var(--color-text-secondary)] uppercase" data-catalogue-group>{head}</h2>}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3">
        <Link href={`/admin/produits/${r.slug}`} className="flex min-h-11 min-w-0 flex-1 basis-56 items-center gap-3 rounded-lg no-underline hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">
          <span className="size-12 shrink-0 overflow-hidden rounded-[var(--radius-element)] bg-[var(--color-background-muted)]">
            {/* a 48 px thumbnail on a staff page: next/image would add a resize round trip for nothing */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo && <img src={photo.src} alt="" width={48} height={48} loading="lazy" className="size-full object-cover" />}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="flex items-center gap-2">
              <strong className="truncate font-semibold">{p.name}</strong>
              {r.featured && <span className="shrink-0 rounded-full border border-[var(--color-border)] px-2 text-xs text-[var(--color-text-secondary)]">{t("En avant")}</span>}
            </span>
            <span className="truncate text-sm text-[var(--color-text-secondary)]">
              {t.n(sizes, "{kind}, {n} taille", "{kind}, {n} tailles", { kind: p.kind[t.lang] })}

            </span>
          </span>
        </Link>
        <span className="min-w-24 text-end text-sm tabular-nums max-sm:flex-1 max-sm:text-start">{t("dès")} <strong className="font-semibold">{mad(minPrice(p))}</strong></span>
        {writer && <OnlineButton id={r.id} name={p.name} active={r.active} />}
      </div>
    </div>
  );
}
