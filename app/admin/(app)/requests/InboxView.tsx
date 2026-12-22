"use client";

import { CheckCheck, Image as ImageIcon, Inbox, LifeBuoy, type LucideIcon, MessageCircle, Phone, Plus, ShoppingBag, Sparkles, Star, Undo2 } from "lucide-react";
import Link from "next/link";
import { FirstRun, PageHeader, primaryLook, useNarrowList } from "@/components/admin/ui";
import { ListToolbar, ViewEmpty, ViewTable, type ViewField, type ViewNav } from "@/components/admin/ui/views";
import type { InboxKind } from "@/lib/admin/inbox";
import { type T, translator } from "@/lib/admin/i18n";
import { fr } from "@/lib/admin/i18n/core";
import type { AdminLang } from "@/lib/admin/lang";
import { formatPhone, toE164, waDigits } from "@/lib/admin/phone";
import type { SavedTab, TabCounts } from "@/lib/admin/views/tabs";
import type { ViewQuery } from "@/lib/admin/views/query";
import { waited } from "@/lib/requests/labels";
import { type Channel, CHANNELS, FOLLOWERS, INBOX_LABEL, type InboxRow, type InboxSection, inboxView, REQUEST_STATUSES, VIEW_STATES, type ViewState } from "@/lib/requests/view";
import { markLead } from "../demandes/actions";
import type { LeadExtra } from "./load";

export type InboxRowItem = InboxRow & { lead?: LeadExtra };

const KINDS: Record<InboxKind, { label: string; icon: LucideIcon }> = {
  request: { label: fr("Demandes atelier"), icon: Inbox },
  lead: { label: fr("Messages boutique"), icon: Sparkles },
  shop: { label: fr("Commandes web"), icon: ShoppingBag },
  review: { label: fr("Avis"), icon: Star },
  sav: { label: fr("SAV"), icon: LifeBuoy },
};

function inboxFields(t: T): ViewField[] {
  const L = INBOX_LABEL;
  return [
    { key: "state", label: t(L.fields.state), options: VIEW_STATES.map((v) => ({ value: v, label: t(L.state[v]) })) },
    { key: "channel", label: t(L.fields.channel), options: CHANNELS.map((v) => ({ value: v, label: t(L.channel[v]) })) },
    // set by links only: their chips read and clear, the menu stays short
    { key: "status", label: t(L.fields.status), options: REQUEST_STATUSES.map((v) => ({ value: v, label: t(L.status[v]) })), menu: false },
    { key: "who", label: t(L.fields.who), options: FOLLOWERS.map((v) => ({ value: v, label: t(L.who[v]) })), menu: false },
  ];
}

export function InboxView({ query, counts, saved, items, sections, totals, any, capped, failed, now, lang, canWrite }: {
  query: ViewQuery;
  counts: TabCounts;
  saved: SavedTab[];
  items: InboxRowItem[];
  sections: InboxSection<InboxRowItem>[];
  /** over the whole inbox, filters aside */
  totals: { todo: number; unanswered: number };
  any: boolean;
  capped: boolean;
  failed: boolean;
  now: string;
  lang: AdminLang;
  /** may write a request down by hand (CON-313) */
  canWrite: boolean;
}) {
  const t = translator(lang);
  const nav: ViewNav = { spec: inboxView, query, path: "/admin/requests", page: "requests" };
  const { todo, unanswered } = totals;
  const at = new Date(now);

  const name = (key: string) => (query.group === "channel" ? INBOX_LABEL.channel[key as Channel] : INBOX_LABEL.state[key as ViewState]);
  const only = (state: string) => !query.q && Object.keys(query.f).join() === "state" && query.f.state.join() === state;

  return (
    <div className="flex flex-col gap-4" data-inbox>
      <PageHeader
        title={t("Boîte de réception")}
        subtitle={
          <span data-todo-count={todo}>
            {/* "all done" would be a guess when part of the inbox is missing */}
            {todo === 0 ? (failed ? null : t("Tout est traité.")) : unanswered ? t.n(unanswered, "{n} demande sans réponse, {todo} à traiter", "{n} demandes sans réponse, {todo} à traiter", { todo }) : t("{todo} à traiter", { todo })}
          </span>
        }
        primary={canWrite ? (
          <Link className={primaryLook} href="/admin/requests/nouvelle" data-enter-new>
            <Plus aria-hidden="true" size={16} strokeWidth={1.75} />{t("Nouvelle demande")}
          </Link>
        ) : undefined}
        lang={lang}
      />
      {failed && <p className="alert alert-bad" role="alert">{t("Une partie de la boîte n'a pas pu être lue. Rechargez la page.")}</p>}
      <ListToolbar
        nav={nav} counts={counts} saved={saved}
        fields={inboxFields(t)}
        sorts={[{ key: "at", label: t("Date d'arrivée") }, { key: "wait", label: t("Attente") }]}
        searchLabel={t("Nom, téléphone ou numéro")}
        groupInList
        lang={lang}
      />
      {capped && <p className="text-sm text-[var(--color-text-secondary)]" data-capped>{t("Les 10 000 lignes les plus récentes de chaque origine sont prises en compte.")}</p>}

      {items.length > 0 ? (
        <ViewTable
          nav={nav}
          caption={t("Boîte de réception")}
          rows={items}
          sections={query.group ? sections.map((s) => ({
            key: s.key,
            title: <span className="text-[13px] font-semibold">{t(name(s.key))}</span>,
            meta: [String(s.rows.length), s.late > 0 && t("{n} en retard", { n: s.late })].filter(Boolean).join(" · "),
            rows: s.rows,
          })) : undefined}
          rowKey={(i) => i.key}
          href={(i) => i.href || null}
          lang={lang}
          columns={[
            { key: "who", label: t("Client"), cell: (i) => <Who it={i} now={at} t={t} /> },
            { key: "at", label: t("Reçu"), sort: "at", numeric: true, hideOnPhone: true, cell: (i) => <Waited it={i} now={at} t={t} /> },
            { key: "actions", label: t("Actions"), numeric: true, cell: (i) => <Quick it={i} t={t} /> },
          ]}
        />
      ) : any || query.q || Object.keys(query.f).length > 0 ? (
        <ViewEmpty nav={nav} title={t(only("todo") ? "Rien à traiter." : only("doing") ? "Rien en cours." : "Rien ne correspond dans la boîte.")} lang={lang} />
      ) : failed ? null : (
        <FirstRun
          icon="inbox" help="demande-du-site" lang={lang}
          title={t("La boîte est vide.")}
          line={t("Les demandes du site, les messages et les commandes à confirmer arrivent ici, rangés par ce qu'il reste à faire.")}
          action={canWrite ? <Link className={primaryLook} href="/admin/requests/nouvelle" data-first-action>{t("Noter une demande")}</Link> : undefined}
        />
      )}
    </div>
  );
}

function Waited({ it, now, t }: { it: InboxRowItem; now: Date; t: T }) {
  return (
    <span className={`whitespace-nowrap tabular-nums ${it.late ? "font-semibold text-[var(--color-text-error)]" : "font-normal text-[var(--color-text-secondary)]"}`} title={it.late ? t("Attend depuis plus de 24 h") : undefined}>
      {waited(it.at, now, t)}
    </span>
  );
}

const pill = "rounded-full border border-[var(--color-border)] px-2 text-xs leading-5";
const tone = { bad: "border-[var(--color-error-muted)] bg-[var(--color-error-muted)] text-[var(--color-text-error)]", brass: "bg-[var(--color-background-muted)]" };

/** who wrote, what about, and how it stands */
function Who({ it, now, t }: { it: InboxRowItem; now: Date; t: T }) {
  const I = KINDS[it.kind].icon;
  const e164 = it.phone ? toE164(it.phone) : null;
  const unanswered = it.kind === "request" && it.status === "new" && !it.late;
  const narrow = useNarrowList();
  // the e2e scripts and Today's links find a request by its number
  const hook = it.kind === "request" ? { "data-request": it.ref! } : { "data-inbox-item": it.key };
  return (
    <span className="flex items-start gap-3" data-inbox-row={it.kind} data-state={it.state} data-late={it.late || undefined} {...hook}>
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-full max-sm:hidden ${it.late ? "bg-[var(--color-error-muted)] text-[var(--color-icon-error)]" : "bg-[var(--color-background-muted)] text-[var(--color-icon-secondary)]"}`}>
        <I aria-hidden="true" strokeWidth={1.75} size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-x-2">
          {(unanswered || it.late) && <span className="size-2 shrink-0 rounded-full bg-[var(--color-icon-error)]" role="img" aria-label={t("Sans réponse")} />}
          <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{it.who || t("Sans nom")}</span>
          <span className="sr-only">, {t(KINDS[it.kind].label)}</span>
          <span className={narrow ? undefined : "md:hidden"}><Waited it={it} now={now} t={t} /></span>
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-normal text-[var(--color-text-secondary)]">
          {it.ref && <span className="whitespace-nowrap tabular-nums">{it.ref}</span>}
          {it.tags.map((tag) => (
            <span key={tag.label} className={`${pill} ${tag.tone ? tone[tag.tone] : ""}`} {...(tag.label === "Doublon possible" ? { "data-duplicate": "" } : {})}>{t(tag.label)}</span>
          ))}
          {e164 && <span className="whitespace-nowrap tabular-nums max-sm:hidden">{formatPhone(e164)}</span>}
        </span>
        {it.summary && <span className="line-clamp-2 font-normal [overflow-wrap:anywhere]">{it.summary}</span>}
        {it.lead?.ai && <span className="font-normal text-[var(--color-text-secondary)] [overflow-wrap:anywhere]">{t("L'IA a vu : {ai}", { ai: it.lead.ai })}</span>}
      </span>
    </span>
  );
}

const act = "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--color-icon-secondary)] transition hover:bg-[var(--color-overlay-hover)] hover:text-[var(--color-icon-primary)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] active:scale-95";

/** the row's quick actions; above the row's own link, which covers the whole row */
function Quick({ it, t }: { it: InboxRowItem; t: T }) {
  const e164 = it.phone ? toE164(it.phone) : null;
  const who = it.who || t("Sans nom");
  return (
    <span className="relative z-[1] inline-flex items-center justify-end gap-1 max-sm:flex-col max-sm:gap-0">
      {it.lead?.upload && (
        <a className={act} href={it.lead.upload} target="_blank" rel="noopener noreferrer" aria-label={t("Voir l'image de {who}", { who })}>
          <ImageIcon aria-hidden="true" strokeWidth={1.75} size={18} />
        </a>
      )}
      {e164 && (
        <>
          <a className={`${act} max-sm:hidden`} href={`tel:${e164}`} aria-label={t("Appeler {who}", { who })} data-quick="call">
            <Phone aria-hidden="true" strokeWidth={1.75} size={18} />
          </a>
          <a className={act} href={`https://wa.me/${waDigits(e164)}`} target="_blank" rel="noopener" aria-label={t("WhatsApp à {who}", { who })} data-quick="wa">
            <MessageCircle aria-hidden="true" strokeWidth={1.75} size={18} />
          </a>
        </>
      )}
      {it.lead && (
        <form action={markLead}>
          <input type="hidden" name="id" value={it.key.slice("lead:".length)} />
          <input type="hidden" name="handled" value={it.lead.handled ? "0" : "1"} />
          {/* writes data: an agent asks before pressing it */}
          <button className={act} aria-label={it.lead.handled ? t("Remettre {who} à traiter", { who }) : t("Marquer {who} traité", { who })} data-agent-confirm data-lead-done>
            {it.lead.handled ? <Undo2 aria-hidden="true" strokeWidth={1.75} size={18} /> : <CheckCheck aria-hidden="true" strokeWidth={1.75} size={18} />}
          </button>
        </form>
      )}
    </span>
  );
}
