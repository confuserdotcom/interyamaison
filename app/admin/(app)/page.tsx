import { ChevronRight, Inbox, LogOut, PhoneCall, Truck } from "lucide-react";
import Link from "next/link";
import { TZ, formatDateTime } from "@/lib/admin/time";
import { requireTeam } from "@/lib/auth/session";
import { SOURCE, type Source, isLate, waited } from "@/lib/requests/labels";
import { supabaseServer } from "@/lib/supabase/server";
import { Alert } from "../Alert";
import { signOut } from "./signout/actions";

export const metadata = { title: "Aujourd'hui" };

const today = () => {
  const s = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return s[0].toUpperCase() + s.slice(1);
};

const SHOWN = 8;

export default async function Today({ searchParams }: { searchParams: Promise<{ refuse?: string }> }) {
  const me = await requireTeam();
  const { refuse } = await searchParams;
  const sb = await supabaseServer();
  const now = new Date();
  const soon = new Date(now.getTime() + 36 * 3_600_000).toISOString();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();

  const [{ data: waiting, count }, { data: reminders }] = await Promise.all([
    sb.from("request_list").select("number, client_name, source, created_at, city", { count: "exact" })
      .eq("status", "new").is("first_reply_at", null).order("created_at").limit(SHOWN),
    sb.from("request_events").select("id, at, remind_at, body, request_id, requests(number, status, clients(name))")
      .not("remind_at", "is", null).gte("remind_at", weekAgo).lte("remind_at", soon).order("remind_at").limit(40),
  ]);
  // a call back is done once someone answered the client again after it was set
  const ids = [...new Set((reminders ?? []).map((r) => r.request_id))];
  const { data: later } = ids.length
    ? await sb.from("request_events").select("request_id, at").in("request_id", ids).in("kind", ["whatsapp", "call", "email"])
    : { data: [] };
  const due = (reminders ?? []).filter((r) =>
    r.requests && !["lost", "spam", "quoted"].includes(r.requests.status) &&
    !(later ?? []).some((l) => l.request_id === r.request_id && l.at > r.at));

  return (
    <>
      {refuse && <Alert kind="bad">Cette page est réservée au gérant.</Alert>}
      <header className="page-head">
        <div>
          <h1>Bonjour {me.name.split(" ")[0]}</h1>
          <p className="meta" data-today>{today()}</p>
        </div>
      </header>

      <section className="card" aria-labelledby="t-req" data-unanswered-card={count ?? 0}>
        <div className="card-head">
          <h2 id="t-req">Demandes sans réponse{count ? <span className="count">{count}</span> : null}</h2>
          {!!count && <Link className="link" href="/admin/requests?tab=new">Tout voir</Link>}
        </div>
        {waiting?.length ? (
          <ul className="today-list">
            {waiting.map((r) => (
              <li key={r.number}>
                <Link href={`/admin/requests/${r.number}`} className="today-row" data-today-request={r.number}>
                  <span className="who">
                    <strong>{r.client_name}</strong>
                    <span className="meta">{r.number}, {SOURCE[r.source as Source]}{r.city ? `, ${r.city}` : ""}</span>
                  </span>
                  <span className={isLate(r.created_at!, now) ? "age late" : "age"}>{waited(r.created_at!, now)}</span>
                  <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">
            <Inbox aria-hidden="true" strokeWidth={1.75} />
            <span>Toutes les demandes ont une réponse.</span>
          </p>
        )}
      </section>

      {due.length > 0 && (
        <section className="card" aria-labelledby="t-calls">
          <h2 id="t-calls">À rappeler</h2>
          <ul className="today-list">
            {due.map((r) => (
              <li key={r.id}>
                <Link href={`/admin/requests/${r.requests!.number}`} className="today-row" data-callback={r.requests!.number}>
                  <span className="who">
                    <strong>{r.requests!.clients?.name}</strong>
                    <span className="meta">{r.body ?? r.requests!.number}</span>
                  </span>
                  <span className={r.remind_at! < now.toISOString() ? "age late" : "age"}>
                    <PhoneCall aria-hidden="true" className="inline-icon" />{formatDateTime(r.remind_at!).slice(0, 16)}
                  </span>
                  <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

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
