import { adminT } from "@/lib/admin/lang-server";
import { Camera, Mail, MessageCircle, Package, Phone, UserRound } from "lucide-react";
import { ActionMenu, type ActionMenuItem } from "@/components/admin/ui/ActionMenu";
import { PageHeader } from "@/components/admin/ui/PageHeader";
import { StickyAction } from "@/components/admin/ui/StickyAction";
import Link from "next/link";
import AdminNotFound from "@/app/admin/(app)/not-found";
import { CASE_KIND, CASE_STATUS, type CaseKind, type CaseStatus, casePill, covered } from "@/lib/aftersales/labels";
import { formatPhone, waDigits } from "@/lib/admin/phone";
import { formatDateTime, formatDay, todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { formatMAD } from "@/lib/money";
import { viewLinks } from "@/lib/server/privileged/workFiles";
import { supabaseServer } from "@/lib/supabase/server";
import { CaseEdit, CasePhotoAdd } from "../CaseForms";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Dossier SAV") };
}

export default async function CasePage({ params }: { params: Promise<{ number: string }> }) {
  const t = await adminT();
  await requireCan("sales.read");
  const { number } = await params;
  if (!/^S-\d{4}-\d{4,}$/.test(number)) return <AdminNotFound />;
  const sb = await supabaseServer();
  const { data: c } = await sb.from("aftersales_cases")
    .select("*, orders(number, clients(id, name, phone, email, city))")
    .eq("number", number).maybeSingle();
  if (!c || !c.orders) return <AdminNotFound />;
  const client = c.orders.clients;
  const links = await viewLinks(c.photos);
  const today = todayLocal();
  const ok = covered(c.warranty_until, today);
  const status = c.status as CaseStatus;
  const icon = (I: typeof Phone) => <I aria-hidden="true" strokeWidth={1.75} />;
  const wa = client?.phone ? `https://wa.me/${waDigits(client.phone)}` : null;
  const tel = client?.phone ? `tel:${client.phone}` : null;

  // the one next step while the case is open (CON-252, spec D13): a word to the client
  const primary = status === "resolved" ? null
    : wa ? <a className="btn" href={wa} target="_blank" rel="noopener" data-next="whatsapp">{icon(MessageCircle)}{t("Écrire sur WhatsApp")}</a>
    : tel ? <a className="btn" href={tel} data-next="call">{icon(Phone)}{t("Appeler")}</a>
    : null;
  const items: ActionMenuItem[] = [];
  if (wa && status === "resolved") items.push({ id: "wa", label: t("Écrire sur WhatsApp"), icon: icon(MessageCircle), href: wa, target: "_blank", rel: "noopener" });
  if (tel && (wa || status === "resolved")) items.push({ id: "tel", label: t("Appeler"), icon: icon(Phone), href: tel });
  if (client?.email) items.push({ id: "mail", label: t("Envoyer un e-mail"), icon: icon(Mail), href: `mailto:${client.email}` });
  if (items.length) items.push({ type: "divider" });
  if (c.photos.length < 12) items.push({ id: "photo", label: t("Ajouter une photo"), icon: icon(Camera), href: "#photos" });
  items.push({ id: "order", label: t("Voir la commande {number}", { number: c.orders.number }), icon: icon(Package), href: `/admin/orders/${c.orders.number}` });
  if (client) items.push({ id: "client", label: t("Fiche du client"), icon: icon(UserRound), href: `/admin/clients/${client.id}` });
  const more = <ActionMenu items={items} />;

  return (
    <>
      <PageHeader
        crumbs={[{ label: t("Service après-vente"), href: "/admin/sav" }]} title={client?.name ?? t("Client")}
        status={<>
          <span className={casePill(status)} data-case-state={status}>{t(CASE_STATUS[status])}</span>
          <span className={ok ? "pill pill-ok" : "pill pill-bad"} data-warranty={ok ? "on" : "off"}>{ok ? t("Sous garantie") : t("Hors garantie")}</span>
        </>}
        subtitle={<>{t("{number}, ouvert le {date}, commande", { number: c.number, date: formatDateTime(c.created_at) })} <Link className="link" href={`/admin/orders/${c.orders.number}`}>{c.orders.number}</Link></>}
        primary={primary} more={more} stickyOnPhone
      />
      <StickyAction>{primary}{more}</StickyAction>

      <div className="detail-grid">
        <div className="stack">
          <section className="card stack" aria-labelledby="h-case">
            <h2 id="h-case">{t(CASE_KIND[c.kind as CaseKind])}</h2>
            <CaseEdit c={{ id: c.id, version: c.version, kind: c.kind as CaseKind, status, description: c.description, resolution: c.resolution, cost_c: c.cost_c }} />
          </section>
          <section className="card stack" aria-labelledby="h-case-photos" id="photos" data-case-photos={c.photos.length}>
            <div className="card-head">
              <h2 id="h-case-photos">{t("Photos")}</h2>
              <span className="meta">{c.photos.length || ""}</span>
            </div>
            <CasePhotoAdd caseId={c.id} full={c.photos.length >= 12} />
            {c.photos.length === 0 ? (
              <p className="meta">{t("Aucune photo. Les photos du dégât restent privées : le client ne les voit pas.")}</p>
            ) : (
              <ul className="photo-grid">
                {c.photos.map((p, i) => {
                  const url = links.get(p);
                  return (
                    <li key={p}>
                      {url ? (
                        <a href={url} target="_blank" rel="noopener noreferrer" className="photo-frame">
                          {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived private link, not a site image */}
                          <img src={url} alt={t("Photo {n} du dossier", { n: i + 1 })}
 width={300} height={300} loading="lazy" />
                        </a>
                      ) : <span className="photo-frame photo-missing">{t("Photo introuvable")}</span>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
        <div className="stack">
          <section className="card stack" aria-labelledby="h-warranty">
            <h2 id="h-warranty">{t("Garantie")}</h2>
            <dl className="facts facts-side">
              <div><dt>{t("Livrée le")}</dt><dd>{formatDay(c.delivered_on)}</dd></div>
              <div><dt>{t("Garantie jusqu'au")}</dt><dd data-warranty-until={c.warranty_until}>{formatDay(c.warranty_until)}</dd></div>
              {c.cost_c > 0 && <div><dt>{t("Coût")}</dt><dd>{formatMAD(c.cost_c)}</dd></div>}
              {c.resolved_at && <div><dt>{t("Réglé le")}</dt><dd>{formatDateTime(c.resolved_at)}</dd></div>}
            </dl>
          </section>
          {client && (
            <section className="card stack" aria-labelledby="h-client">
              <div className="card-head">
                <h2 id="h-client">{t("Client")}</h2>
                <Link className="link" href={`/admin/clients/${client.id}`}>{t("Fiche")}</Link>
              </div>
              <dl className="facts facts-side">
                {client.phone && <div><dt>{t("Téléphone")}</dt><dd><a className="link" href={`tel:${client.phone}`}>{formatPhone(client.phone)}</a></dd></div>}
                {client.email && <div><dt>E-mail</dt><dd><a className="link" href={`mailto:${client.email}`}>{client.email}</a></dd></div>}
                {client.city && <div><dt>{t("Ville")}</dt><dd>{client.city}</dd></div>}
              </dl>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
