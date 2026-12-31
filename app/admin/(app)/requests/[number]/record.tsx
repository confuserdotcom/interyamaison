import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { REQUEST_NUMBER } from "@/lib/admin/split";
import { CalendarCheck, ExternalLink, FileText, Flag, Mail, MessageCircle, Phone, Plus, StickyNote, UserRound, UserRoundCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import AdminNotFound from "@/app/admin/(app)/not-found";
import { formatPhone, waDigits } from "@/lib/admin/phone";
import { formatDateTime, todayLocal, utcToLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { whatsappSender } from "@/lib/integrations/whatsapp";
import type { MirrorSpec } from "@/lib/mirror";
import { toAddress } from "@/lib/design/document";
import { parseDocument } from "@/lib/design/parseDocument";
import { itemName, itemRows, mirrorOf } from "@/lib/design/words";
import { designLink, designPicture, designRows } from "@/lib/requests/design";
import { sentDesign } from "@/lib/requests/sentDesign";
import { OUTCOME, SOURCE, STATUS, type Outcome, type Source, type Status, briefRows, isLate, waitedFor } from "@/lib/requests/labels";
import { fill } from "@/lib/requests/templates";
import { RecordFact } from "@/components/admin/ui";
import { formatMAD } from "@/lib/money";
import { CHANNEL, QUOTE_STATUS, type Channel, type QuoteStatus, quotePill } from "@/lib/quotes/labels";
import { newQuote } from "../../quotes/actions";
import { supabaseServer } from "@/lib/supabase/server";
import { whenText } from "@/lib/visits/messages";
import { KIND_LABEL, type Kind, addDays } from "@/lib/visits/plan";
import { loadVisits } from "../../visits/load";
import { VisitCard } from "../../visits/VisitCard";
import { NoteForm, RequestRecord } from "./RequestActions";
import { WhatsAppReply } from "./WhatsAppReply";
import { DraftReply } from "./DraftReply";
import { textAI } from "@/lib/ai/index";
import { FilesCard } from "./FilesCard";

type QuoteMeta = { action?: string; number?: string; channel?: string; order?: string; by?: string };

const KIND_ICON = { whatsapp: MessageCircle, whatsapp_in: MessageCircle, call: Phone, email: Mail, auto_reply: Mail, note: StickyNote, status: Flag, assign: UserRoundCheck, quote: FileText, visit: CalendarCheck } as const;
const VISIT_DID: Record<string, string> = { planned: fr("a pris rendez-vous"), moved: fr("a changé l'heure du rendez-vous"), done: fr("a noté le rendez-vous fait"), missed: fr("a noté que le client n'était pas là"), cancelled: fr("a annulé le rendez-vous") };
type VisitMeta = { action?: string; kind?: string; starts_at?: string };
const QUOTE_DID: Record<string, string> = { draft: fr("a commencé le devis"), sent: fr("a envoyé le devis"), resent: fr("a renvoyé le devis"), revised: fr("a fait une nouvelle version du devis"), accepted: fr("a noté que le client accepte le devis"), declined: fr("a noté que le client refuse le devis") };

/** the mirror's outline at its real proportions, without 3D */
function MirrorPicture({ spec, label }: { spec: MirrorSpec; label: string }) {
  const pic = designPicture(spec);
  return (
    <svg viewBox={pic.viewBox} className="design-pic" role="img" aria-label={label}>
      {pic.glow && <path d={pic.outer} fill="none" stroke={pic.glow} strokeWidth={16} opacity={0.8} />}
      <path d={pic.outer} fill={pic.framed ? pic.frame : "none"} stroke={pic.framed ? "none" : pic.frame} strokeWidth={1.5} />
      <path d={pic.glass} fill={pic.fill} style={{ stroke: "var(--a-glass-stroke)" }} strokeWidth={1} />
    </svg>
  );
}

/** one request: its own page, or the pane beside the Boîte (CON-185) */
export async function RequestRecordPage({ number, erreur, missing }: { number: string; erreur?: string; /** shown instead of the 404 page, in the pane */ missing?: ReactNode }) {
  const t = await adminT();
  const me = await requireCan("sales.read");
  if (!REQUEST_NUMBER.test(number)) return <AdminNotFound />;
  const sb = await supabaseServer();
  const { data: r } = await sb.from("requests").select("*, clients(*)").eq("number", number).maybeSingle();
  if (!r || !r.clients) {
    if (missing) return missing;
    return <AdminNotFound />;
  }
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
  const by = (id: string | null) => (id ? names.get(id) ?? t("Ancien membre") : t("Le site"));

  const now = new Date();
  const visits = await loadVisits({ request: r.id }, c, b, names, now);
  const unanswered = !r.first_reply_at;
  const vars = { name: c.name, number: r.number, atelier: b.name };
  const design = r.design as { v: number; query: string; spec: MirrorSpec } | null;
  // what the client designed, as it was when they sent it (CON-21); a request from before holds one mirror
  const [wall, { data: kept }] = await Promise.all([
    sentDesign(sb, r),
    r.design_id ? sb.from("design_versions").select("version, document, created_at").eq("design_id", r.design_id).order("version", { ascending: false }).limit(100) : Promise.resolve({ data: null }),
  ]);
  const pieces: { name: string; rows: [string, string][]; spec: MirrorSpec | null }[] = wall
    ? wall.items.map((i) => ({ name: itemName(i, t.lang), rows: itemRows(wall, i, t.lang), spec: mirrorOf(wall, i) }))
    : design ? [{ name: "", rows: designRows(design.spec, t.lang), spec: design.spec }] : [];
  // every version the client saved, the newest first (CON-215)
  const saved = (kept ?? []).map((v) => {
    const doc = parseDocument(v.document);
    return { version: v.version, created_at: v.created_at, address: doc && toAddress(doc) };
  });
  const brief = briefRows(r.brief as Parameters<typeof briefRows>[0]);
  const canQuote = !orders?.length && !quotes?.some((q) => q.status === "draft" || q.status === "sent");
  const firstReply = events?.find((e) => e.kind === "whatsapp" || e.kind === "call" || e.kind === "email");

  // the next call the team promised, if it is still to come: the follow-up in the facts
  const remind = (events ?? []).filter((e) => e.remind_at && Date.parse(e.remind_at) > now.getTime()).map((e) => e.remind_at!).sort()[0] ?? null;

  return (
    <div data-request-page>
      <RequestRecord
        id={r.id}
        title={c.name}
        status={r.status as Status}
        assigned={r.assigned_to ?? ""}
        me={me.id}
        team={(team ?? []).filter((p) => p.active || p.id === r.assigned_to).map((p) => ({ id: p.id, name: p.full_name }))}
        whatsapp={c.phone ? `https://wa.me/${waDigits(c.phone)}?text=${encodeURIComponent(fill("whatsapp", r.lang, vars))}` : null}
        tel={c.phone ? `tel:${c.phone}` : null}
        email={c.email}
        emailOn={!!emailSender()}
        subject={fill("emailSubject", r.lang, vars)}
        body={fill("emailBody", r.lang, vars)}
        callBack={`${utcToLocal(new Date(now.getTime() + 86_400_000).toISOString()).slice(0, 10)}T10:00`}
        canQuote={canQuote}
        replyState={
          <>
          <p className="meta">{t("{number}, reçue le {date}", { number: r.number, date: formatDateTime(r.created_at) })} · {t(SOURCE[r.source as Source])}</p>
          <p className={unanswered && isLate(r.created_at, now) ? "meta late" : "meta"} data-reply-state={unanswered ? "none" : "done"}>
            {unanswered
              ? t("Sans réponse depuis {time}", { time: waitedFor(r.created_at, now, t) })
              : !firstReply ? t("Première réponse {time} après la demande", { time: waitedFor(r.created_at, new Date(r.first_reply_at!), t) })
              : firstReply.kind === "whatsapp" ? t("Première réponse par WhatsApp, {time} après la demande", { time: waitedFor(r.created_at, new Date(r.first_reply_at!), t) })
              : firstReply.kind === "call" ? t("Première réponse par téléphone, {time} après la demande", { time: waitedFor(r.created_at, new Date(r.first_reply_at!), t) })
              : t("Première réponse par e-mail, {time} après la demande", { time: waitedFor(r.created_at, new Date(r.first_reply_at!), t) })}
            {r.reply_by && ` · ${r.reply_by === "email" ? t("Le client préfère l'e-mail") : t("Le client préfère le téléphone")}`}
          </p>
          </>
        }
        facts={
          <>
            <RecordFact label={t("Rappeler le")}>{remind ? <span data-follow-up>{formatDateTime(remind)}</span> : <span className="muted">{t("Aucun rappel prévu")}</span>}</RecordFact>
            <RecordFact label={t("Client")}>
              <Link className="link" href={`/admin/clients/${c.id}`} data-client-card>{c.name}</Link>
              {" "}<span className="meta">{c.kind === "pro" ? t("Professionnel") : t("Particulier")}</span>
              {c.blocked && <> <span className="pill pill-bad">{t("Bloqué")}</span></>}
            </RecordFact>
            {c.phone && <RecordFact label={t("Téléphone")}><a className="link" href={`tel:${c.phone}`}>{formatPhone(c.phone)}</a></RecordFact>}
            {c.email && <RecordFact label="E-mail"><a className="link" href={`mailto:${c.email}`}>{c.email}</a></RecordFact>}
            {(r.city || c.city) && <RecordFact label={t("Ville")}>{r.city ?? c.city}</RecordFact>}
            {c.notes && <RecordFact label={t("Notes sur le client")}><span className="muted">{c.notes}</span></RecordFact>}
            {others && others.length > 0 && (
              <RecordFact label={t("Autres demandes")}>
                <ul className="mini-list">
                  {others.map((o) => (
                    <li key={o.number}><Link className="link" href={`/admin/requests/${o.number}`}>{o.number}</Link> <span className="meta">{formatDateTime(o.created_at)}, {t(STATUS[o.status])}</span></li>
                  ))}
                </ul>
              </RecordFact>
            )}
          </>
        }
      >

      {dup.data && (
        <p className="alert alert-bad" role="note">
          <span>{t("Ce client a déjà envoyé")} <Link className="link" href={`/admin/requests/${dup.data.number}`}>{dup.data.number}</Link> {t("le {date}. Répondez aux deux d'un coup, puis classez celle-ci « Perdue ».", { date: formatDateTime(dup.data.created_at) })}</span>
        </p>
      )}

      {erreur === "devis" && <p className="alert alert-bad" role="alert">{t("Le devis n'a pas été créé. Réessayez.")}</p>}

      {closes > now.getTime() && (
        <WhatsAppReply request={r.id} until={new Date(closes).toISOString()} hours={Math.max(1, Math.floor((closes - now.getTime()) / 3_600_000))} />
      )}

      {/* the conversation first: the client's own words, every reply, then the next one */}
          <section className="card" aria-labelledby="h-time">
            <h2 id="h-time">{t("Conversation")}</h2>
            {/* oldest first, like a chat: the client's own words open it */}
            <ol className="timeline">
              <li data-event="received">
                <span className="t-icon"><UserRound aria-hidden="true" strokeWidth={1.75} /></span>
                <span className="t-body">
                  <strong>{c.name}</strong>{" "}
                  {/* a request the team wrote down says how the client asked (CON-313) */}
                  {r.source === "phone" ? t("a demandé au téléphone") : r.source === "showroom" ? t("a demandé au showroom") : r.source === "other"
                    ? t("a demandé, noté par l'équipe")
                    : <>{t("a écrit")} {r.source === "whatsapp" ? t("sur WhatsApp") : r.source === "configurator" ? t("depuis le configurateur") : r.source === "pro" ? t("depuis la page Professionnels") : t("depuis la page contact")}</>}
                  {/* a topic made from the message's first words (CON-313) is not said twice */}
                  {r.topic && !r.message?.startsWith(r.topic.replace(/…$/, "")) ? ` : ${r.topic}` : ""}
                  {r.message && <span className="message">{r.message}</span>}
                </span>
                <time className="meta" dateTime={r.created_at}>{formatDateTime(r.created_at)}</time>
              </li>
              {(events ?? []).map((e) => {
                const Icon = KIND_ICON[e.kind as keyof typeof KIND_ICON] ?? StickyNote;
                const meta = (e.meta ?? {}) as { from?: string; to?: string | null };
                const quoteDid = (m: QuoteMeta) => (
                  <>
                    {m.action === "accepted" && m.by === "client" ? t("a accepté sur son lien de suivi le devis") : QUOTE_DID[m.action ?? ""] ? t(QUOTE_DID[m.action ?? ""]) : t("a changé le devis")}{" "}
                    <Link className="link" href={`/admin/quotes/${m.number}`}>{m.number}</Link>
                    {m.channel ? ` (${t(CHANNEL[m.channel as Channel])})` : ""}
                    {m.order ? <>, <Link className="link" href={`/admin/orders/${m.order}`}>{t("commande {n}", { n: m.order })}</Link></> : null}
                  </>
                );
                const visitDid = (m: VisitMeta) => (
                  <>
                    {VISIT_DID[m.action ?? ""] ? t(VISIT_DID[m.action ?? ""]) : t("a changé le rendez-vous")}
                    {m.kind ? ` (${t(KIND_LABEL[m.kind as Kind]).toLowerCase()}${m.starts_at && (m.action === "planned" || m.action === "moved") ? `, ${whenText(m.starts_at, t.lang)}` : ""})` : ""}
                  </>
                );
                const what =
                  e.kind === "whatsapp" ? t("a répondu sur WhatsApp")
                  : e.kind === "whatsapp_in" ? t("a écrit sur WhatsApp")
                  : e.kind === "auto_reply" && (e.meta as { channel?: string } | null)?.channel === "whatsapp" ? t("a envoyé un message WhatsApp automatique")
                  : e.kind === "call" ? t("a appelé : {outcome}", { outcome: t(OUTCOME[e.outcome as Outcome]) })
                  : e.kind === "email" ? t("a envoyé un e-mail")
                  : e.kind === "note" ? t("a ajouté une note")
                  : e.kind === "auto_reply" ? t("a envoyé la confirmation automatique")
                  : e.kind === "status" ? t("a classé la demande « {status} »", { status: STATUS[meta.to as keyof typeof STATUS] ? t(STATUS[meta.to as keyof typeof STATUS]) : meta.to ?? "" })
                  : e.kind === "assign" ? (meta.to ? t("l'a confiée à {who}", { who: by(meta.to) }) : t("l'a retirée de la personne qui s'en occupait"))
                  : e.kind === "quote" ? quoteDid(e.meta as QuoteMeta)
                  : e.kind === "visit" ? visitDid(e.meta as VisitMeta)
                  : e.kind;
                return (
                  <li key={e.id} data-event={e.kind}>
                    <span className="t-icon"><Icon aria-hidden="true" strokeWidth={1.75} /></span>
                    <span className="t-body">
                      <strong>{(e.kind === "quote" && (e.meta as QuoteMeta)?.by === "client") || e.kind === "whatsapp_in" ? c.name : by(e.actor)}</strong> {what}
                      {e.remind_at && <span className="pill pill-brass">{t("Rappeler le {date}", { date: formatDateTime(e.remind_at) })}</span>
}
                      {e.body && (e.kind !== "auto_reply" || (e.meta as { channel?: string } | null)?.channel === "whatsapp") && <span className="message">{e.body}</span>}
                    </span>
                    <time className="meta" dateTime={e.at}>{formatDateTime(e.at)}</time>
                  </li>
                );
              })}
            </ol>
            {(c.phone || c.email) && <DraftReply id={r.id} wa={c.phone ? waDigits(c.phone) : null} email={c.email} subject={fill("emailSubject", r.lang, vars)} ai={!!textAI()} />}
            <NoteForm id={r.id} />
          </section>
          <section className="card stack" aria-labelledby="h-quotes" data-quotes>
            <div className="card-head">
              <h2 id="h-quotes">{t("Devis")}</h2>
              {orders?.map((o) => <Link key={o.number} className="link" href={`/admin/orders/${o.number}`}>{t("Commande {n}", { n: o.number })}</Link>)}
            </div>
            {quotes && quotes.length > 0 ? (
              <ul className="mini-list">
                {quotes.map((q) => (
                  <li key={q.id}>
                    <Link className="link" href={`/admin/quotes/${q.number}`}>{q.number}</Link>{" "}
                    <span className={quotePill(q.status as QuoteStatus)}>{t(QUOTE_STATUS[q.status as QuoteStatus])}</span>{" "}
                    <span className="meta">{formatMAD(q.total_c)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="muted">{pieces.length > 0 ? t("Le devis part de ce que le client a dessiné : il ne reste qu'à mettre les prix.")
              : visits.some((v) => v.measures?.length) ? t("Le devis part des mesures prises chez le client : il ne reste qu'à mettre les prix.")
              : t("Pas encore de devis.")}</p>}
            {canQuote && (
              <form action={newQuote}>
                <input type="hidden" name="request" value={r.id} />
                <button className="btn btn-quiet" data-new-quote data-agent-confirm><Plus aria-hidden="true" strokeWidth={1.75} />{t("Faire un devis")}</button>
              </form>
            )}
          </section>

          <VisitCard
            requestId={r.id} clientId={c.id} visits={visits} address={null} city={r.city ?? c.city}
            team={(team ?? []).filter((p) => p.active).map((p) => ({ id: p.id, name: p.full_name }))}
            tomorrow={addDays(todayLocal(now), 1)} locked={r.status === "lost" || r.status === "spam"}
          />

          {pieces.length > 0 && (
            <section className="card stack" aria-labelledby="h-design" data-request-design={pieces.length}>
              <div className="card-head">
                <h2 id="h-design">{pieces.length > 1 ? t("Le mur demandé : {n} pièces", { n: pieces.length }) : pieces[0].spec ? t("Le miroir demandé") : t("La pièce demandée")}</h2>
                <a className="link" href={designLink(wall ? toAddress(wall) : design!.query)} target="_blank" rel="noopener" style={{ whiteSpace: "nowrap" }} data-open-3d>{t("Ouvrir en 3D")}<ExternalLink aria-hidden="true" className="inline-icon" /></a>
              </div>
              {pieces.map((p, i) => (
                <div key={i} className="stack" data-design-piece>
                  {pieces.length > 1 && <h3>{p.name}</h3>}
                  <div className={p.spec ? "design" : undefined}>
                    {p.spec && <MirrorPicture spec={p.spec} label={t("Dessin du miroir demandé, à ses proportions")} />}
                    <dl className="facts">
                      {p.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                    </dl>
                  </div>
                </div>
              ))}
              {saved.length > 1 && (
                <div className="stack" data-design-versions={saved.length}>
                  <h3>{t("Les versions de cette composition")}</h3>
                  {saved[0].version > (r.design_version ?? 0) && <p className="help">{t("Le client a changé sa composition depuis la demande. Le devis part de la version envoyée avec la demande.")}</p>}
                  <ul className="mini-list">
                    {saved.map((v) => (
                      <li key={v.version} data-design-version={v.version}>
                        <span>{t("Version {n}, {date}", { n: v.version, date: formatDateTime(v.created_at) })}</span>{" "}
                        {v.version === r.design_version && <span className="pill">{t("Envoyée avec la demande")}</span>}{" "}
                        {v.address && <a className="link" href={designLink(v.address)} target="_blank" rel="noopener" aria-label={t("Ouvrir la version {n} en 3D", { n: v.version })}>{t("Ouvrir en 3D")}</a>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {brief.length > 0 && (
            <section className="card" aria-labelledby="h-brief" data-brief>
              <h2 id="h-brief">{t("Le projet")}</h2>
              <dl className="facts">
                {brief.map(([k, v]) => <div key={k}><dt>{t(k)}</dt><dd>{t(v)}</dd></div>)}

              </dl>
            </section>
          )}

          <FilesCard files={files ?? []} />

      </RequestRecord>
    </div>
  );
}
