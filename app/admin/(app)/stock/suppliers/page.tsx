import { adminT } from "@/lib/admin/lang-server";
import { Phone } from "lucide-react";
import Link from "next/link";
import { DataList, type ListTab } from "@/components/admin/ui";
import { afterFilter, decodeCursor, pageOf } from "@/lib/admin/paging/cursor";
import { formatPhone } from "@/lib/admin/phone";
import { listHref } from "@/lib/admin/ui/listQuery";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { supabaseServer } from "@/lib/supabase/server";
import { StockNav } from "../StockNav";
import { quiet } from "../ui";
import { SupplierButton } from "./SupplierForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Fournisseurs") };
}

const PAGE = 30;
const TABS = ["active", "inactive"] as const;
type Tab = (typeof TABS)[number];
type Row = { id: string; version: number; name: string; phone: string | null; email: string | null; lead_days: number | null; note: string | null; active: boolean };

/** suppliers: search, active or not, 30 a page; adding and editing happen in a sheet (CON-75) */
export default async function Suppliers({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; after?: string }> }) {
  const t = await adminT();
  const me = await requireCan("purchasing.read");
  const sp = await searchParams;
  const tab: Tab = sp.tab === "inactive" ? "inactive" : "active";
  const term = (sp.q ?? "").trim().slice(0, 60).replace(/[%_,()]/g, " ").trim();
  const cur = decodeCursor(sp.after);
  const writer = can(me.role, "purchasing.write");
  const sb = await supabaseServer();

  let list = sb.from("suppliers").select("id, version, name, phone, email, lead_days, note, active").eq("active", tab === "active");
  // one `or` tree: the search and the page cursor must both hold (term has no quote, comma or bracket)
  const like = term ? `name.ilike."%${term.replace(/"/g, "")}%",phone.ilike."%${term.replace(/"/g, "")}%"` : "";
  const after = cur ? afterFilter("name", cur, "asc") : "";
  if (like && after) list = list.or(`and(or(${like}),or(${after}))`);
  else if (like || after) list = list.or(like || after);
  const [{ data, error }, counts] = await Promise.all([
    list.order("name").order("id").limit(PAGE + 1),
    sb.from("suppliers").select("id", { count: "exact", head: true }).eq("active", false),
  ]);
  const page = pageOf((data ?? []) as Row[], PAGE, (r) => ({ v: r.name, id: r.id }));

  const query = { q: term, tab, filters: {} };
  const tabs: ListTab<Tab>[] = [
    { key: "active", label: "Actifs" },
    { key: "inactive", label: "Inactifs", count: counts.count ?? 0 },
  ];
  const first = listHref("/admin/stock/suppliers", query, TABS);
  const next = page.next ? `${first}${first.includes("?") ? "&" : "?"}after=${encodeURIComponent(page.next)}` : null;

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3 pb-4 sm:pb-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">{t("Fournisseurs")}</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">{t("Qui livre quoi, et en combien de jours.")}</p>
        </div>
        {writer && <SupplierButton label={t("Nouveau fournisseur")} primaryLook />}
      </header>
      <StockNav here="suppliers" />
      {error && <p className="alert alert-bad mb-3" role="alert">{t("Les fournisseurs n'ont pas pu être lus. Rechargez la page.")}</p>}

      <DataList
        path="/admin/stock/suppliers"
        query={query}
        tabs={tabs}
        searchLabel={t("Nom ou téléphone")}
        empty={tab === "inactive"
          ? { title: "Aucun fournisseur inactif." }
          : { title: "Aucun fournisseur.", description: writer ? "Ajoutez vos fournisseurs : un bon de commande part toujours chez l'un d'eux." : "Le gérant n'a pas encore ajouté de fournisseurs." }}
      >
        {page.rows.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3" data-supplier={s.name}>
            <span className="flex min-h-11 min-w-0 flex-1 basis-48 flex-col justify-center">
              <strong className="truncate font-semibold">{s.name}</strong>
              <span className="truncate text-sm text-[var(--color-text-secondary)]">
                {[s.lead_days != null ? t.n(s.lead_days, "{n} jour de délai", "{n} jours de délai") : t("Délai non renseigné"), s.email]
.filter(Boolean).join(", ")}
              </span>
            </span>
            {s.phone && (
              <a className="inline-flex min-h-11 items-center gap-1.5 text-sm tabular-nums hover:underline" href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}>
                <Phone aria-hidden="true" size={16} strokeWidth={1.75} />{formatPhone(s.phone)}
              </a>
            )}
            {writer && (
              <span className="flex shrink-0 items-center gap-2">
                {s.active && <Link className={quiet} href={`/admin/stock/commandes/new?fournisseur=${s.id}`} data-supplier-order>{t("Préparer un bon")}</Link>}
                <SupplierButton label={t("Modifier")}
                  v={{ id: s.id, version: s.version, name: s.name, phone: s.phone ?? "", email: s.email ?? "", lead: s.lead_days?.toString() ?? "", note: s.note ?? "", active: s.active }} />
              </span>
            )}
          </div>
        ))}
      </DataList>

      {(cur || next) && (
        <nav className="flex gap-2 pt-4" aria-label={t("Pages")}>
          {cur && <Link className="btn btn-quiet btn-small" href={first}>{t("Début de la liste")}</Link>}
          {next && <Link className="btn btn-quiet btn-small" href={next} data-suppliers-next>{t("Suivants")}</Link>}
        </nav>
      )}
    </>
  );
}
