import { CalendarCheck, ChevronLeft, ExternalLink, FileText, Flag, Mail, MessageCircle, Phone, Plus, StickyNote, UserRound, UserRoundCheck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatPhone, waDigits } from "@/lib/admin/phone";
import { formatDateTime, todayLocal, utcToLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { whatsappSender } from "@/lib/integrations/whatsapp";
import type { MirrorSpec } from "@/lib/mirror";
import { designLink, designPicture, designRows } from "@/lib/requests/design";
import { OUTCOME, SOURCE, STATUS, type Outcome, type Source, briefRows, isLate, waitedFor } from "@/lib/requests/labels";
import { fill } from "@/lib/requests/templates";
import { formatMAD } from "@/lib/money";
import { CHANNEL, QUOTE_STATUS, type Channel, type QuoteStatus, quotePill } from "@/lib/quotes/labels";
import { newQuote } from "../../quotes/actions";
import { supabaseServer } from "@/lib/supabase/server";
import { whenText } from "@/lib/visits/messages";
import { KIND_LABEL, type Kind, addDays } from "@/lib/visits/plan";
import { loadVisits } from "../../visits/load";
import { VisitCard } from "../../visits/VisitCard";
import { NoteForm, ReplyBar, StatusForm } from "./RequestActions";
import { WhatsAppReply } from "./WhatsAppReply";
import { DraftReply } from "./DraftReply";
import { textAI } from "@/lib/ai/index";
import { FilesCard } from "./FilesCard";

export const metadata = { title: "Demande" };

type QuoteMeta = { action?: string; number?: string; channel?: string; order?: string; by?: string };

const KIND_ICON = { whatsapp: MessageCircle, whatsapp_in: MessageCircle, call: Phone, email: Mail, auto_reply: Mail, note: StickyNote, status: Flag, assign: UserRoundCheck, quote: FileText, visit: CalendarCheck } as const;
const VISIT_DID = { planned: "a pris rendez-vous", moved: "a changé l'heure du rendez-vous", done: "a noté le rendez-vous fait", missed: "a noté que le client n'était pas là", cancelled: "a annulé le rendez-vous" } as const;
type VisitMeta = { action?: string; kind?: string; starts_at?: string };
const QUOTE_DID = { draft: "a commencé le devis", sent: "a envoyé le devis", resent: "a renvoyé le devis", revised: "a fait une nouvelle version du devis", accepted: "a noté que le client accepte le devis", declined: "a noté que le client refuse le devis" } as const;

export default async function RequestPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ erreur?: string }> }) {
  const me = await requireCan("sales.read");
  const { number } = await params;
  const { erreur } = await searchParams;
  if (!/^D-\d{4}-\d{4,}$/.test(number)) notFound();
  const sb = await supabaseServer();
  const { data: r } = await sb.from("requests").select("*, clients(*)").eq("number", number).maybeSingle();
  if (!r || !r.clients) notFound();
  const c = r.clients;

  const [{ data: events }, { data: team }, { data: others }, dup, b, { data: quotes }, { data: orders }, { data: files }] = await Promise.all([
    sb.from("request_events").select("id, at, actor, kind, outcome, body, remind_at, meta").eq("request_id", r.id).order("at").order("id"),
    sb.from("profiles").select("id, full_name, active").order("full_name"),
    sb.from("requests").select("number, created_at, status").eq("client_id", c.id).neq("id", r.id).order("created_at", { ascending: false }).limit(5),
    r.duplicate_of ? sb.from("requests").select("number, created_at").eq("id", r.duplicate_of).maybeSingle() : Promise.resolve({ data: null }),
    getBusiness(),
    sb.from("quotes").select("id, number, status, total_c, created_at").eq("request_id", r.id).order("created_at"),
    sb.from("orders").select("number").eq("request_id", r.id),
    sb.from("request_files").select("id, path, name, kind, size, checks").eq("request_id", r.id).order("path"),
  ]);
  // the free WhatsApp window: 24 h after the client's last message, when this deployment has the keys
  const { data: wc } = c.phone && whatsappSender() ? await sb.from("whatsapp_contacts").select("last_in_at").eq("phone", c.phone).maybeSingle() : { data: null };
  const closes = wc?.last_in_at ? Date.parse(wc.last_in_at) + 86_400_000 : 0;
  const names = new Map((team ?? []).map((p) => [p.id, p.full_name]));
  const by = (id: string | null) => (id ? names.get(id) ?? "Ancien membre" : "Le site");

  const now = new Date();
  const visits = await loadVisits({ request: r.id }, c, b, names, now);
  const unanswered = !r.first_reply_at;
  const vars = { name: c.name, number: r.number, atelier: b.name };
  const design = r.design as { v: number; query: string; spec: MirrorSpec } | null;
  const pic = design ? designPicture(design.spec) : null;
  const brief = briefRows(r.brief as Parameters<typeof briefRows>[0]);
  const firstReply = events?.find((e) => e.kind === "whatsapp" || e.kind === "call" || e.kind === "email");

  return (
    <>
      <Link href="/admin/requests" className="back link-quiet"><ChevronLeft aria-hidden="true" strokeWidth={1.75} />Demandes</Link>
      <header className="page-head">
        <div>
          <h1>{c.name}</h1>
          <p className="meta">
            {r.number}, reçue le {formatDateTime(r.created_at)}
          </p>
        </div>
        <p className="row">
          <span className={r.status === "new" ? "pill pill-brass" : r.status === "won" ? "pill pill-ok" : r.status === "lost" || r.status === "spam" ? "pill pill-bad" : "pill"} data-status={r.status}>{STATUS[r.status]}</span>
          <span className="pill">{SOURCE[r.source as Source]}</span>
        </p>
      </header>

      {dup.data && (
        <p className="alert alert-bad" role="note">
          <span>Ce client a déjà envoyé <Link className="link" href={`/admin/requests/${dup.data.number}`}>{dup.data.number}</Link> le {formatDateTime(dup.data.created_at)}. Répondez aux deux d&apos;un coup, puis classez celle-ci « Perdue ».</span>
        </p>
      )}

      {erreur === "devis" && <p className="alert alert-bad" role="alert">Le devis n&apos;a pas été créé. Réessayez.</p>}

      <section className="card reply" aria-labelledby="h-reply">
        <div className="card-head">
          <h2 id="h-reply">Répondre</h2>
          <p className={unanswered && isLate(r.created_at, now) ? "meta late" : "meta"} data-reply-state={unanswered ? "none" : "done"}>
            {unanswered
              ? `Sans réponse depuis ${waitedFor(r.created_at, now)}`
              : `Première réponse ${firstReply ? `par ${firstReply.kind === "whatsapp" ? "WhatsApp" : firstReply.kind === "call" ? "téléphone" : "e-mail"}, ` : ""}${waitedFor(r.created_at, new Date(r.first_reply_at!))} après la demande`}
          </p>
        </div>
        {r.reply_by && <p className="muted">Le client préfère une réponse par {r.reply_by === "email" ? "e-mail" : "téléphone"}.</p>}
        <ReplyBar
          id={r.id}
          whatsapp={c.phone ? `https://wa.me/${waDigits(c.phone)}?text=${encodeURIComponent(fill("whatsapp", r.lang, vars))}` : null}
          tel={c.phone ? `tel:${c.phone}` : null}
          email={c.email}
          emailOn={!!emailSender()}
          subject={fill("emailSubject", r.lang, vars)}
          body={fill("emailBody", r.lang, vars)}
          callBack={`${utcToLocal(new Date(now.getTime() + 86_400_000).toISOString()).slice(0, 10)}T10:00`}
        />
        {(c.phone || c.email) && <DraftReply id={r.id} wa={c.phone ? waDigits(c.phone) : null} email={c.email} subject={fill("emailSubject", r.lang, vars)} ai={!!textAI()} />}
      </section>

      {closes > now.getTime() && (
        <WhatsAppReply request={r.id} until={new Date(closes).toISOString()} hours={Math.max(1, Math.floor((closes - now.getTime()) / 3_600_000))} />
      )}

      <div className="detail-grid">
        <div className="stack">
          <section className="card stack" aria-labelledby="h-quotes" data-quotes>
            <div className="card-head">
              <h2 id="h-quotes">Devis</h2>
              {orders?.map((o) => <Link key={o.number} className="link" href={`/admin/orders/${o.number}`}>Commande {o.number}</Link>)}
            </div>
            {quotes && quotes.length > 0 ? (
              <ul className="mini-list">
                {quotes.map((q) => (
                  <li key={q.id}>
                    <Link className="link" href={`/admin/quotes/${q.number}`}>{q.number}</Link>{" "}
                    <span className={quotePill(q.status as QuoteStatus)}>{QUOTE_STATUS[q.status as QuoteStatus]}</span>{" "}
                    <span className="meta">{formatMAD(q.total_c)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="muted">{design ? "Le devis part du miroir dessiné par le client : il ne reste qu'à mettre les prix."
              : visits.some((v) => v.measures?.length) ? "Le devis part des mesures prises chez le client : il ne reste qu'à mettre les prix."
              : "Pas encore de devis."}</p>}
            {!orders?.length && !quotes?.some((q) => q.status === "draft" || q.status === "sent") && (
              <form action={newQuote}>
                <input type="hidden" name="request" value={r.id} />
                <button className="btn btn-quiet" data-new-quote><Plus aria-hidden="true" strokeWidth={1.75} />Faire un devis</button>
              </form>
            )}
          </section>

          <VisitCard
            requestId={r.id} clientId={c.id} visits={visits} address={null} city={r.city ?? c.city}
            team={(team ?? []).filter((p) => p.active).map((p) => ({ id: p.id, name: p.full_name }))}
            tomorrow={addDays(todayLocal(now), 1)} locked={r.status === "lost" || r.status === "spam"}
          />

          {design && pic && (
            <section className="card" aria-labelledby="h-design">
              <div className="card-head">
                <h2 id="h-design">Le miroir demandé</h2>
                <a className="link" href={designLink(design.query)} target="_blank" rel="noopener">Ouvrir en 3D<ExternalLink aria-hidden="true" className="inline-icon" /></a>
              </div>
              <div className="design">
                <svg viewBox={pic.viewBox} className="design-pic" role="img" aria-label="Dessin du miroir demandé, à ses proportions">
                  {pic.glow && <path d={pic.outer} fill="none" stroke={pic.glow} strokeWidth={16} opacity={0.8} />}
                  <path d={pic.outer} fill={pic.framed ? pic.frame : "none"} stroke={pic.framed ? "none" : pic.frame} strokeWidth={1.5} />
                  <path d={pic.glass} fill={pic.fill} style={{ stroke: "var(--a-glass-stroke)" }} strokeWidth={1} />
                </svg>
                <dl className="facts">
                  {designRows(design.spec).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                </dl>
              </div>
            </section>
          )}

          {brief.length > 0 && (
            <section className="card" aria-labelledby="h-brief" data-brief>
              <h2 id="h-brief">Le projet</h2>
              <dl className="facts">
                {brief.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
            </section>
          )}

          {(r.message || r.topic) && (
            <section className="card" aria-labelledby="h-msg">
              <h2 id="h-msg">{r.topic ?? "Message"}</h2>
              {r.message && <p className="message">{r.message}</p>}
            </section>
          )}

          <FilesCard files={files ?? []} />

          <section className="card" aria-labelledby="h-time">
            <h2 id="h-time">Historique</h2>
            <ol className="timeline">
              <li>
                <span className="t-icon"><UserRound aria-hidden="true" strokeWidth={1.75} /></span>
                <span className="t-body"><strong>Demande reçue</strong> {r.source === "whatsapp" ? "sur WhatsApp" : r.source === "configurator" ? "depuis le configurateur" : r.source === "pro" ? "depuis la page Professionnels" : "depuis la page contact"}</span>
                <time className="meta" dateTime={r.created_at}>{formatDateTime(r.created_at)}</time>
              </li>
              {(events ?? []).map((e) => {
                const Icon = KIND_ICON[e.kind as keyof typeof KIND_ICON] ?? StickyNote;
                const meta = (e.meta ?? {}) as { from?: string; to?: string | null };
                const quoteDid = (m: QuoteMeta) => (
                  <>
                    {m.action === "accepted" && m.by === "client" ? "a accepté sur son lien de suivi le devis" : QUOTE_DID[m.action as keyof typeof QUOTE_DID] ?? "a changé le devis"}{" "}
                    <Link className="link" href={`/admin/quotes/${m.number}`}>{m.number}</Link>
                    {m.channel ? ` (${CHANNEL[m.channel as Channel]})` : ""}
                    {m.order ? <>, <Link className="link" href={`/admin/orders/${m.order}`}>commande {m.order}</Link></> : null}
                  </>
                );
                const visitDid = (m: VisitMeta) => (
                  <>
                    {VISIT_DID[m.action as keyof typeof VISIT_DID] ?? "a changé le rendez-vous"}
                    {m.kind ? ` (${KIND_LABEL[m.kind as Kind].toLowerCase()}${m.starts_at && (m.action === "planned" || m.action === "moved") ? `, ${whenText(m.starts_at, "fr")}` : ""})` : ""}
                  </>
                );
                const what =
                  e.kind === "whatsapp" ? "a répondu sur WhatsApp"
                  : e.kind === "whatsapp_in" ? "a écrit sur WhatsApp"
                  : e.kind === "auto_reply" && (e.meta as { channel?: string } | null)?.channel === "whatsapp" ? "a envoyé un message WhatsApp automatique"
                  : e.kind === "call" ? `a appelé : ${OUTCOME[e.outcome as Outcome]}`
                  : e.kind === "email" ? "a envoyé un e-mail"
                  : e.kind === "note" ? "a ajouté une note"
                  : e.kind === "auto_reply" ? "a envoyé la confirmation automatique"
                  : e.kind === "status" ? `a classé la demande « ${STATUS[meta.to as keyof typeof STATUS] ?? meta.to} »`
                  : e.kind === "assign" ? (meta.to ? `l'a confiée à ${by(meta.to)}` : "l'a retirée de la personne qui s'en occupait")
                  : e.kind === "quote" ? quoteDid(e.meta as QuoteMeta)
                  : e.kind === "visit" ? visitDid(e.meta as VisitMeta)
                  : e.kind;
                return (
                  <li key={e.id} data-event={e.kind}>
                    <span className="t-icon"><Icon aria-hidden="true" strokeWidth={1.75} /></span>
                    <span className="t-body">
                      <strong>{(e.kind === "quote" && (e.meta as QuoteMeta)?.by === "client") || e.kind === "whatsapp_in" ? c.name : by(e.actor)}</strong> {what}
                      {e.remind_at && <span className="pill pill-brass">Rappeler le {formatDateTime(e.remind_at)}</span>}
                      {e.body && (e.kind !== "auto_reply" || (e.meta as { channel?: string } | null)?.channel === "whatsapp") && <span className="message">{e.body}</span>}
                    </span>
                    <time className="meta" dateTime={e.at}>{formatDateTime(e.at)}</time>
                  </li>
                );
              })}
            </ol>
            <NoteForm id={r.id} />
          </section>
        </div>

        <div className="stack">
          <section className="card stack" aria-labelledby="h-client">
            <div className="card-head">
              <h2 id="h-client">Client</h2>
              <Link className="link" href={`/admin/clients/${c.id}`}>Fiche</Link>
            </div>
            <dl className="facts facts-side">
              {c.phone && <div><dt>Téléphone</dt><dd><a className="link" href={`tel:${c.phone}`}>{formatPhone(c.phone)}</a></dd></div>}
              {c.email && <div><dt>E-mail</dt><dd><a className="link" href={`mailto:${c.email}`}>{c.email}</a></dd></div>}
              {(r.city || c.city) && <div><dt>Ville</dt><dd>{r.city ?? c.city}</dd></div>}
              <div><dt>Type</dt><dd>{c.kind === "pro" ? "Professionnel" : "Particulier"}{c.blocked && <span className="pill pill-bad">Bloqué</span>}</dd></div>
            </dl>
            {c.notes && <p className="message muted">{c.notes}</p>}
            {others && others.length > 0 && (
              <div className="stack-s">
                <h3>Autres demandes</h3>
                <ul className="mini-list">
                  {others.map((o) => (
                    <li key={o.number}><Link className="link" href={`/admin/requests/${o.number}`}>{o.number}</Link> <span className="meta">{formatDateTime(o.created_at)}, {STATUS[o.status]}</span></li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="card" aria-labelledby="h-status">
            <h2 id="h-status">Suivi</h2>
            <StatusForm
              id={r.id} status={r.status} assigned={r.assigned_to ?? ""} me={me.id}
              team={(team ?? []).filter((p) => p.active || p.id === r.assigned_to).map((p) => ({ id: p.id, name: p.full_name }))}
            />
          </section>
        </div>
      </div>
    </>
  );
}
