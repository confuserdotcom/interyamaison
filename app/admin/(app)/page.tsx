import { Inbox, LogOut, Truck } from "lucide-react";
import Link from "next/link";
import { ORDER_STATUS } from "@/lib/admin/orders";
import { TZ, formatDateTime } from "@/lib/admin/time";
import { mad } from "@/lib/shop/order";
import { supabaseServer } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth/session";
import { Alert } from "../Alert";
import { signOut } from "./signout/actions";

export const metadata = { title: "Aujourd'hui" };

const today = () => {
  const s = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return s[0].toUpperCase() + s.slice(1);
};

export default async function Today({ searchParams }: { searchParams: Promise<{ refuse?: string }> }) {
  const me = await requireStaff();
  const { refuse } = await searchParams;
  const sb = await supabaseServer();
  const [{ data: orders }, { count: leads }, { data: soon }] = await Promise.all([
    sb.from("shop_orders").select("ref, created_at, customer_name, total, status, has_estimate").in("status", ["new", "confirmed"]).order("created_at", { ascending: false }).limit(8),
    sb.from("leads").select("id", { count: "exact", head: true }).eq("handled", false),
    sb.from("shop_orders").select("ref, customer_name, city, status").in("status", ["ready"]).order("updated_at", { ascending: false }).limit(8),
  ]);
  return (
    <>
      {refuse && <Alert kind="bad">Cette page est réservée au gérant.</Alert>}
      <header className="page-head">
        <div>
          <h1>Bonjour {me.name.split(" ")[0]}</h1>
          <p className="meta" data-today>{today()}</p>
        </div>
      </header>
      <section className="card stack" aria-labelledby="t-req">
        <h2 id="t-req">Commandes à confirmer</h2>
        {!orders?.length ? (
          <p className="empty"><Inbox aria-hidden="true" strokeWidth={1.75} /><span>Aucune commande en attente. Les commandes du site arrivent ici.</span></p>
        ) : (
          <ul className="list">
            {orders.map((o) => (
              <li key={o.ref}>
                <div className="list-main">
                  <span className="who"><strong><Link className="link" href={`/admin/commandes/${o.ref}`}>{o.ref}</Link> — {o.customer_name}</strong><span className="meta">{formatDateTime(o.created_at)}</span></span>
                  <span className="row"><span className={`pill ${ORDER_STATUS[o.status].pill}`}>{ORDER_STATUS[o.status].label}</span>{o.has_estimate && <span className="pill">Prix à confirmer</span>}<strong>{mad(o.total)}</strong></span>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p><Link className="link" href="/admin/demandes">{leads ? `${leads} demande${leads > 1 ? "s" : ""} à traiter (photos, messages, commandes non terminées)` : "Aucune demande à traiter"}</Link></p>
      </section>
      <section className="card stack" aria-labelledby="t-del">
        <h2 id="t-del">Prêtes à livrer</h2>
        {!soon?.length ? (
          <p className="empty"><Truck aria-hidden="true" strokeWidth={1.75} /><span>Aucune pièce prête pour l’instant.</span></p>
        ) : (
          <ul className="list">{soon.map((o) => <li key={o.ref}><div className="list-main"><span className="who"><strong><Link className="link" href={`/admin/commandes/${o.ref}`}>{o.ref}</Link> — {o.customer_name}</strong><span className="meta">{o.city}</span></span></div></li>)}</ul>
        )}
      </section>
      <form action={signOut} className="only-phone">
        <button className="btn btn-quiet btn-block">
          <LogOut aria-hidden="true" strokeWidth={1.75} />
          Se déconnecter
        </button>
      </form>
    </>
  );
}
