import { Inbox, LogOut, Truck } from "lucide-react";
import { TZ } from "@/lib/admin/time";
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
  return (
    <>
      {refuse && <Alert kind="bad">Cette page est réservée au gérant.</Alert>}
      <header className="page-head">
        <div>
          <h1>Bonjour {me.name.split(" ")[0]}</h1>
          <p className="meta" data-today>{today()}</p>
        </div>
      </header>
      <section className="card" aria-labelledby="t-req">
        <h2 id="t-req">Demandes sans réponse</h2>
        <p className="empty">
          <Inbox aria-hidden="true" strokeWidth={1.75} />
          <span>Aucune demande pour l&apos;instant. Les demandes envoyées depuis le site arriveront ici.</span>
        </p>
      </section>
      <section className="card" aria-labelledby="t-del">
        <h2 id="t-del">Livraisons d&apos;aujourd&apos;hui et de demain</h2>
        <p className="empty">
          <Truck aria-hidden="true" strokeWidth={1.75} />
          <span>Aucune livraison prévue.</span>
        </p>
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
