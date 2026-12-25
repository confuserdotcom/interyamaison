import { adminT } from "@/lib/admin/lang-server";
import Link from "next/link";
import AdminNotFound from "@/app/admin/(app)/not-found";
import { formatDateTime } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { toInput } from "@/lib/money";
import { KIND_LABEL, type MaterialKind, type Unit, qtyLabel } from "@/lib/stock/bom";
import { MOVE_LABEL, variantLabel } from "@/lib/stock/form";
import { supabaseServer } from "@/lib/supabase/server";
import { Alert } from "../../../Alert";
import { PencilLine, ShoppingCart } from "lucide-react";
import { ActionMenu, type ActionMenuItem } from "@/components/admin/ui/ActionMenu";
import { PageHeader } from "@/components/admin/ui/PageHeader";
import { StickyAction } from "@/components/admin/ui/StickyAction";
import { MaterialForm } from "../MaterialForm";
import { MoveForm } from "../MoveForm";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Matériau") };
}

/** one material: its numbers, the orders holding it, every move; the manager edits it here */
export default async function Material({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  const t = await adminT();
  const me = await requireCan("stock.read");
  const { id } = await params;
  const { ok } = await searchParams;
  if (!UUID.test(id)) return <AdminNotFound />;
  const sb = await supabaseServer();
  const { data: m } = await sb.from("material_list").select("*").eq("id", id).maybeSingle();
  if (!m) return <AdminNotFound />;
  const unit = m.unit as Unit, kind = m.kind as MaterialKind;
  const [{ data: moves }, { data: held }, { data: suppliers }, costs] = await Promise.all([
    sb.from("move_list").select("id, kind, qty, reason, created_at, by_name, number").eq("material_id", id).order("created_at", { ascending: false }).limit(60),
    sb.from("reservation_list").select("id, qty, number, item_label").eq("material_id", id).eq("state", "reserved").order("created_at"),
    can(me.role, "purchasing.write") ? sb.from("suppliers").select("id, name").eq("active", true).order("name") : Promise.resolve({ data: [] }),
    can(me.role, "purchasing.write") ? sb.rpc("material_costs") : Promise.resolve({ data: null }),
  ]);
  const cost = ((costs.data ?? []) as { id: string; cost_c: number }[]).find((c) => c.id === id)?.cost_c ?? 0;

  const buys = can(me.role, "purchasing.write");
  const icon = (I: typeof PencilLine) => <I aria-hidden="true" strokeWidth={1.75} />;

  // the one next step (CON-253, spec D13): say what came in or went out; nothing moves once archived
  const primary = m.active && can(me.role, "stock.move") ? <MoveForm id={m.id!} version={m.version!} unit={unit} name={m.name!} role={me.role} main /> : null;
  const items: ActionMenuItem[] = [];
  if (buys && m.active && m.supplier_id) items.push({ id: "buy", label: t("Commander"), icon: icon(ShoppingCart), href: `/admin/stock/commandes/new?fournisseur=${m.supplier_id}` });
  if (buys) items.push({ id: "edit", label: t("Modifier"), icon: icon(PencilLine), href: "#modifier" });
  const more = items.length ? <ActionMenu items={items} /> : null;
  const bar = !!(primary || more);

  return (
    <>
      <PageHeader
        crumbs={[{ label: t("Stock"), href: "/admin/stock" }]} title={m.name!}
        subtitle={<>{t(KIND_LABEL[kind])}{m.variant ? `, ${variantLabel(kind, m.variant, t)}` : ""}{m.supplier_name ? `, ${m.supplier_name}` : ""}{!m.active ? t(", archivé") : ""}</>}
        primary={primary} more={more} stickyOnPhone={bar}
      />
      {bar && <StickyAction>{primary}{more}</StickyAction>}
      {ok && <Alert kind="ok">{ok === "ajoute" ? t("Matériau ajouté.") : t("Matériau modifié.")}</Alert>}

      <section className="card stack" aria-labelledby="h-now">
        <h2 id="h-now">{t("En stock")}</h2>
        <dl className="facts">
          <div><dt>{t("Libre")}</dt><dd data-available>{qtyLabel(Number(m.available), unit, t)}</dd></div>
          <div><dt>{t("Réservé par des commandes")}</dt><dd data-reserved>{qtyLabel(Number(m.reserved), unit, t)}</dd></div>
          <div><dt>{t("Sur l'étagère")}</dt><dd data-on-hand>{qtyLabel(Number(m.on_hand), unit, t)}</dd></div>
          <div><dt>{t("Minimum")}</dt><dd>{qtyLabel(Number(m.min_qty), unit, t)}</dd></div>
          {m.lead_days != null && <div><dt>{t("Délai fournisseur")}</dt><dd>{t.n(m.lead_days, "{n} jour", "{n} jours")}</dd></div>}
        </dl>
        {m.low && <p className="pill pill-bad" data-low-pill>{t("Sous le minimum : à commander")}</p>}
      </section>

      {/* whoever may not open an order is not sent to one */}
      {can(me.role, "sales.read") && (held ?? []).length > 0 && (
        <section className="card stack" aria-labelledby="h-held">
          <h2 id="h-held">{t("Réservé pour")}</h2>
          <ul className="mini-list" data-held>
            {held!.map((r) => (
              <li key={r.id}><Link className="link" href={`/admin/orders/${r.number}?tab=fabrication#materiaux`}>{r.number}</Link>{r.item_label ? `, ${r.item_label}` : ""} : {qtyLabel(Number(r.qty), unit, t)}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="card stack" aria-labelledby="h-moves">
        <h2 id="h-moves">{t("Mouvements")}</h2>
        {(moves ?? []).length === 0 ? <p className="meta">{t("Aucun mouvement.")}</p> : (
          <ul className="mini-list" data-moves>
            {moves!.map((v) => (
              <li key={v.id} data-move-row={v.kind}>
                <strong>{MOVE_LABEL[v.kind!] ? t(MOVE_LABEL[v.kind!]) : v.kind}
 {Number(v.qty) > 0 ? "+" : ""}{qtyLabel(Number(v.qty), unit, t)}</strong>
                <span className="meta">
                  {formatDateTime(v.created_at!)}{v.by_name ? `, ${v.by_name}` : ""}{v.number ? `, ${v.number}` : ""}{v.reason ? `, ${v.reason}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {buys && (
        <section className="stack" aria-labelledby="h-edit" id="modifier">
          <h2 id="h-edit">{t("Modifier")}</h2>
          <MaterialForm suppliers={suppliers ?? []} v={{
            id: m.id!, version: m.version!, name: m.name!, kind, variant: m.variant ?? "", unit, cost: cost ? toInput(cost) : "",
            min: Number(m.min_qty) ? String(m.min_qty).replace(".", ",") : "", supplier: m.supplier_id ?? "", note: m.note ?? "",
            active: !!m.active, locked: (moves ?? []).length > 0,
          }} />
        </section>
      )}
    </>
  );
}
