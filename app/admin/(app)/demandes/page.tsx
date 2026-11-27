import { Inbox, MessageCircle } from "lucide-react";
import Link from "next/link";
import { customerWhatsApp } from "@/lib/admin/orders";
import { formatDateTime } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { markLead } from "./actions";
import { ShopNav } from "../boutique/ShopNav";

export const metadata = { title: "Demandes boutique" };

const KIND: Record<string, string> = { photo: "Photo à fabriquer", contact: "Message", abandoned: "Commande non terminée", assistant: "Conseiller" };

export default async function Leads({ searchParams }: { searchParams: Promise<{ vu?: string }> }) {
  await requireCan("sales.read");
  const { vu } = await searchParams;
  const sb = await supabaseServer();
  const { data: leads } = await sb.from("leads").select("*").eq("handled", vu === "1").order("created_at", { ascending: false }).limit(200);
  return (
    <>
      <header className="page-head"><div><h1>Demandes boutique</h1><p className="meta">Photos à chiffrer, messages du conseiller, et clients partis avant la fin de leur commande en ligne.</p></div></header>
      <ShopNav here="/admin/demandes" />
      <nav aria-label="Filtrer"><ul className="subnav">
        <li><Link href="/admin/demandes" aria-current={vu !== "1" ? "page" : undefined}>À traiter</Link></li>
        <li><Link href="/admin/demandes?vu=1" aria-current={vu === "1" ? "page" : undefined}>Traitées</Link></li>
      </ul></nav>
      {!leads?.length ? (
        <p className="empty"><Inbox aria-hidden="true" strokeWidth={1.75} /><span>Rien à traiter.</span></p>
      ) : (
        <ul className="list">
          {leads.map((l) => {
            const a = l.analysis as { summary_fr?: string; type?: string; confidence?: number } | null;
            return (
              <li key={l.id}>
                <div className="list-main">
                  <span className="who">
                    <strong>{l.name ?? "Sans nom"} — {l.phone ?? "pas de numéro"}</strong>
                    <span className="meta">{formatDateTime(l.created_at)} · {KIND[l.kind] ?? l.kind}</span>
                    {l.message && <span>{l.message}</span>}
                    {a?.summary_fr && <span className="meta">L’IA a vu : {a.summary_fr} ({Math.round((a.confidence ?? 0) * 100)} %)</span>}
                    {l.upload && <a className="link" href={l.upload} target="_blank" rel="noopener">Voir l’image</a>}
                  </span>
                  <span className="list-actions">
                    {l.phone && <a className="btn btn-small" href={customerWhatsApp(l.phone, `Bonjour${l.name ? ` ${l.name.split(" ")[0]}` : ""}, c’est Interya.`)}><MessageCircle aria-hidden="true" strokeWidth={1.75} /> WhatsApp</a>}
                    <form action={markLead}>
                      <input type="hidden" name="id" value={l.id} />
                      <input type="hidden" name="handled" value={l.handled ? "0" : "1"} />
                      <button className="btn btn-quiet btn-small">{l.handled ? "Remettre à traiter" : "Marquer traitée"}</button>
                    </form>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
