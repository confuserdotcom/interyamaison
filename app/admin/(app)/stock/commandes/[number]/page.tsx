import { adminT } from "@/lib/admin/lang-server";
import { fr } from "@/lib/admin/i18n/core";
import { Ban, FileText, PackageCheck, Phone, Send } from "lucide-react";
import Link from "next/link";
import AdminNotFound from "@/app/admin/(app)/not-found";
import { formatPhone, waDigits } from "@/lib/admin/phone";
import { formatDateTime, formatDay } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { getBusiness } from "@/lib/businessFacts";
import { formatMAD } from "@/lib/money";
import { purchasePdfName } from "@/lib/pdf/purchase";
import { type Unit, qtyLabel } from "@/lib/stock/bom";
import { PURCHASE_NUMBER, PURCHASE_STATUS, type PurchaseStatus, purchaseMessage, purchasePill, purchaseTotal, remaining } from "@/lib/stock/purchase";
import { supabaseServer } from "@/lib/supabase/server";
import { ActionMenu, type ActionMenuItem } from "@/components/admin/ui/ActionMenu";
import { PageHeader } from "@/components/admin/ui/PageHeader";
import { StickyAction } from "@/components/admin/ui/StickyAction";
import { PurchaseForm } from "../PurchaseForm";
import { formOptions } from "../data";
import { CancelPurchase, SendPanel } from "./PurchaseActions";
import { ReceiveForm } from "./ReceiveForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Bon de commande") };
}

const OK: Record<string, string> = {
  cree: fr("Bon créé. Envoyez-le au fournisseur."), modifie: fr("Bon enregistré."),
  partiel: fr("Réception enregistrée. Le reste est attendu."), recu: fr("Tout est reçu : le stock est à jour."),
};

export default async function Purchase({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ ok?: string }> }) {
  const t = await adminT();
  const me = await requireCan("purchasing.read", "stock.move");
  const manager = can(me.role, "purchasing.write");
  const seeCost = can(me.role, "purchasing.read");
  const { number } = await params;
  const { ok } = await searchParams;
  if (!PURCHASE_NUMBER.test(number)) return <AdminNotFound />;
  const sb = await supabaseServer();
  const { data: p } = await sb.from("purchase_list").select("*").eq("number", number).maybeSingle();
  if (!p?.id) return <AdminNotFound />;
  const [{ data: rows }, costs, b] = await Promise.all([
    sb.from("purchase_line_list").select("id, material_id, material_name, qty, received_qty, unit").eq("purchase_id", p.id).order("position"),
    seeCost ? sb.rpc("purchase_costs", { p_id: p.id }).then((r) => r.data ?? []) : Promise.resolve([]),
    getBusiness(),
  ]);
  const cost = new Map(costs.map((c) => [c.id, c.unit_cost_c]));
  const lines = (rows ?? []).map((l) => ({
    id: l.id!, material: l.material_id!, name: l.material_name!, unit: l.unit as Unit,
    qty: Number(l.qty), received_qty: Number(l.received_qty), unit_cost_c: cost.get(l.id!) ?? null,
  }));
  const status = p.status as PurchaseStatus;
  const open = status === "draft" || status === "sent" || status === "partial";
  const sum = purchaseTotal(lines);
  const msg = purchaseMessage({
    number, supplier: p.supplier_name!, atelier: b.name, expectedOn: p.expected_on, note: p.note,
    lines: lines.map((l) => ({ name: l.name, qty: l.qty, unit: l.unit })),
  });
  const toReceive = lines.filter((l) => remaining(l) > 0).map((l) => ({ id: l.id, name: l.name, unit: l.unit, left: remaining(l) }));
  const form = manager && status === "draft" ? await formOptions() : null;

  const sends = manager && open, receives = open && toReceive.length > 0 && can(me.role, "stock.move");
  const tel = p.supplier_phone ? `tel:${p.supplier_phone.replace(/[^\d+]/g, "")}` : null;
  const icon = (I: typeof Phone) => <I aria-hidden="true" strokeWidth={1.75} />;

  // the one next step (CON-254, spec D13): a draft goes to the supplier; once sent, what arrives is received
  const next = status === "draft" && sends ? "send" : receives ? "receive" : null;
  const primary = next === "send" ? <a className="btn" href="#envoyer" data-next="send">{icon(Send)}{t("Envoyer au fournisseur")}</a>
    : next === "receive" ? <a className="btn" href="#reception" data-next="receive">{icon(PackageCheck)}{t("Recevoir")}</a>
    : null;
  const items: ActionMenuItem[] = [];
  if (receives && next !== "receive") items.push({ id: "receive", label: t("Recevoir"), icon: icon(PackageCheck), href: "#reception" });
  if (sends && next !== "send") items.push({ id: "send", label: t("Renvoyer au fournisseur"), icon: icon(Send), href: "#envoyer" });
  if (tel) items.push({ id: "tel", label: t("Appeler le fournisseur"), icon: icon(Phone), href: tel });
  if (seeCost) items.push({ id: "pdf", label: t("Voir le PDF"), icon: icon(FileText), href: `/admin/stock/commandes/${number}/pdf`, target: "_blank", rel: "noopener" });
  if (sends) items.push({ type: "divider" }, { id: "cancel", label: t("Annuler le bon"), icon: icon(Ban), variant: "destructive", href: "#annuler" });
  const more = items.length ? <ActionMenu items={items} /> : null;
  const bar = !!(primary || more);

  return (
    <>
      <PageHeader
        crumbs={[{ label: t("Bons de commande"), href: "/admin/stock/commandes" }]} title={t("Bon {number}", { number })}
        status={<span className={purchasePill(status)} data-purchase-status={status}>{t(PURCHASE_STATUS[status])}</span>}
        subtitle={<>
          {p.supplier_name}, {t("créé le {date}", { date: formatDateTime(p.created_at!) })}
          {p.sent_at && <>, {t("envoyé le {date}", { date: formatDateTime(p.sent_at) })}</>}
          {p.received_at && <>, {t("reçu le {date}", { date: formatDateTime(p.received_at) })}</>}
        </>}
        primary={primary} more={more} stickyOnPhone={bar}
      />
      {bar && <StickyAction>{primary}{more}</StickyAction>}
      {ok && OK[ok] && <p className="alert alert-ok" role="status">{t(OK[ok])}</p>}

      <div className="detail-grid">
        <div className="stack">
          {form ? (
            <PurchaseForm suppliers={form.suppliers} materials={form.materials}
              v={{ id: p.id, version: p.version!, supplier: p.supplier_id!, expected: p.expected_on ?? "", note: p.note ?? "",
                   lines: lines.map((l) => ({ material: l.material, qty: String(l.qty).replace(".", ","), cost: l.unit_cost_c != null ? String(l.unit_cost_c / 100).replace(".", ",") : "" })) }} />
          ) : (
            <section className="card stack" aria-labelledby="h-lines">
              <h2 id="h-lines">{t("Lignes")}</h2>
              <ul className="po-lines" data-po-lines>
                {lines.map((l) => (
                  <li key={l.id} data-po-line={l.id}>
                    <span>
                      <strong>{l.name}</strong>
                      <span className="meta"> {l.received_qty > 0 ? t("reçu {got} sur {qty}", { got: qtyLabel(l.received_qty, l.unit, t), qty: qtyLabel(l.qty, l.unit, t) }) : qtyLabel(l.qty, l.unit, t)}</span>
                    </span>
                    {seeCost && <span className="num">{l.unit_cost_c != null ? formatMAD(Math.round(l.qty * l.unit_cost_c)) : t("prix à confirmer")}</span>}
                  </li>
                ))}
              </ul>
              {seeCost && sum.total_c > 0 && <p className="num" data-po-total><strong>{t("Total {amount}", { amount: formatMAD(sum.total_c) })}</strong>{sum.unpriced ? <span className="meta"> ({t.n(sum.unpriced, "{n} ligne sans prix", "{n} lignes sans prix")})</span> : null}</p>}
              <dl className="facts">
                {p.expected_on && <div><dt>{t("Livraison souhaitée")}</dt><dd>{formatDay(p.expected_on)}</dd></div>}
                {p.note && <div><dt>{t("Note")}</dt><dd className="message">{p.note}</dd></div>}
              </dl>
            </section>
          )}
          {receives && <ReceiveForm key={toReceive.map((l) => `${l.id}:${l.left}`).join()} number={number} lines={toReceive} />}
        </div>

        <div className="stack">
          {sends && (
            <SendPanel number={number} draft={status === "draft"}
              pdf={{ href: `/admin/stock/commandes/${number}/pdf`, name: purchasePdfName(number) }}
              whatsapp={p.supplier_phone ? `https://wa.me/${waDigits(p.supplier_phone)}?text=${encodeURIComponent(msg.text)}` : null}
              mail={p.supplier_email ? `mailto:${p.supplier_email}?subject=${encodeURIComponent(msg.subject)}&body=${encodeURIComponent(msg.text)}` : null} />
          )}
          <section className="card stack-s" aria-labelledby="h-supplier">
            <div className="card-head">
              <h2 id="h-supplier">{t("Fournisseur")}</h2>
              <Link className="link" href="/admin/stock/suppliers">{t("Fournisseurs")}</Link>
            </div>
            <p>{p.supplier_name}</p>
            {p.lead_days != null && <p className="meta">{t.n(p.lead_days, "Délai habituel : {n} jour", "Délai habituel : {n} jours")}</p>}

            {p.supplier_phone && <a className="link" href={tel!}><Phone aria-hidden="true" className="inline-icon" />{formatPhone(p.supplier_phone)}</a>}
          </section>
          {sends && <CancelPurchase number={number} />}
        </div>
      </div>
    </>
  );
}
