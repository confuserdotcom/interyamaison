import { Phone } from "lucide-react";
import Link from "next/link";
import { formatPhone } from "@/lib/admin/phone";
import { requireTeam } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { SalesNav } from "../../quotes/SalesNav";
import { StockNav } from "../StockNav";
import { SupplierForm } from "./SupplierForm";

export const metadata = { title: "Fournisseurs" };

export default async function Suppliers() {
  const me = await requireTeam();
  const sb = await supabaseServer();
  const { data, error } = await sb.from("suppliers").select("*").order("active", { ascending: false }).order("name");
  const rows = data ?? [];
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Fournisseurs</h1>
          <p className="meta">{rows.length ? `${rows.length} fournisseur${rows.length > 1 ? "s" : ""}` : "Aucun fournisseur"}</p>
        </div>
      </header>
      <SalesNav here="stock" />
      <StockNav here="suppliers" />
      {error && <p className="alert alert-bad" role="alert">Les fournisseurs n&apos;ont pas pu être lus. Rechargez la page.</p>}
      {rows.length > 0 && (
        <ul className="list" data-suppliers>
          {rows.map((s) => (
            <li key={s.id} data-supplier={s.name}>
              {me.role === "manager" ? (
                <details>
                  <summary className="list-main">
                    <span className="who"><strong>{s.name}</strong><span className="meta">{[s.lead_days != null ? `${s.lead_days} jours` : null, s.active ? null : "inactif"].filter(Boolean).join(", ") || "Modifier"}</span></span>
                  </summary>
                  <SupplierForm v={{ id: s.id, version: s.version, name: s.name, phone: s.phone ?? "", email: s.email ?? "", lead: s.lead_days?.toString() ?? "", note: s.note ?? "", active: s.active }} />
                </details>
              ) : (
                <div className="list-main">
                  <span className="who"><strong>{s.name}</strong><span className="meta">{s.lead_days != null ? `${s.lead_days} jours de délai` : ""}</span></span>
                </div>
              )}
              {me.role === "manager" && s.active && <Link className="link" href={`/admin/stock/commandes/new?fournisseur=${s.id}`} data-supplier-order>Préparer un bon</Link>}
              {s.phone && <a className="link" href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}><Phone aria-hidden="true" className="inline-icon" />{formatPhone(s.phone)}</a>}
            </li>
          ))}
        </ul>
      )}
      {me.role === "manager" && (
        <section className="card stack" aria-labelledby="h-new-supplier">
          <h2 id="h-new-supplier">Nouveau fournisseur</h2>
          <SupplierForm key={rows.length} v={{ name: "", phone: "", email: "", lead: "", note: "", active: true }} />
        </section>
      )}
    </>
  );
}
