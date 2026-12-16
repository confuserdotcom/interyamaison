import { type T } from "@/lib/admin/i18n";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { CheckCheck, Image as ImageIcon, Inbox, LifeBuoy, MessageCircle, Phone, ShoppingBag, Sparkles, Star, Undo2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { DataList, type ListTab, chipLook } from "@/components/admin/ui";
import { type InboxItem, type InboxKind, type InboxQuery, type InboxTab, inboxHref, pageOf, readInbox, sortInbox } from "@/lib/admin/inbox";
import { formatPhone, toE164, waDigits } from "@/lib/admin/phone";
import { requireCan } from "@/lib/auth/session";
import { STATUS, type Status, waited } from "@/lib/requests/labels";
import { TableKeys } from "../TableKeys";
import { markLead } from "../demandes/actions";
import { type LeadExtra, countInbox, kindsFor, loadInbox } from "./load";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Boîte de réception") };
}

// The one Inbox (CON-41): atelier requests, shop messages, web orders to confirm, reviews and
// after-sales in one list. What waits on the team is in À traiter, late on top; source is a
// chip, not a separate page. The list's state lives in the address (bookmarks, push links).

const PAGE = 30;

const KINDS: Record<InboxKind, { label: string; icon: LucideIcon }> = {
  request: { label: fr("Demandes atelier"), icon: Inbox },
  lead: { label: fr("Messages boutique"), icon: Sparkles },
  shop: { label: fr("Commandes web"), icon: ShoppingBag },
  review: { label: fr("Avis"), icon: Star },
  sav: { label: fr("SAV"), icon: LifeBuoy },
};
const TAB_LABEL: Record<InboxTab, string> = { todo: fr("À traiter"), doing: fr("En cours"), all: fr("Tout") };
const EMPTY: Record<InboxTab, { title: string; description: string }> = {
  todo: { title: fr("Rien à traiter."), description: fr("Les demandes du site, les messages de la boutique et les commandes web à confirmer arrivent ici.") },
  doing: { title: fr("Rien en cours."), description: fr("Les devis envoyés, les commandes web confirmées et les dossiers SAV ouverts s'affichent ici.") },
  all: { title: fr("La boîte est vide."), description: fr("Tout ce que les clients envoient arrive ici.") },
};

type Search = Record<string, string | string[] | undefined>;

export default async function InboxPage({ searchParams }: { searchParams: Promise<Search> }) {
  const t = await adminT();
  const me = await requireCan("sales.read");
  const q = readInbox(await searchParams);
  const now = new Date();
  const [rows, counts] = await Promise.all([loadInbox(q, me.id, now).catch(() => null), countInbox()]);
  const { items, more } = pageOf(sortInbox(rows ?? []), q.page, PAGE);

  const kinds = kindsFor(q);
  const sum = (state: "todo" | "doing") => kinds.reduce((n, k) => n + counts.byKind[k][state], 0);
  const tabs: ListTab<InboxTab>[] = [
    { key: "todo", label: t(TAB_LABEL.todo), count: sum("todo") },
    { key: "doing", label: t(TAB_LABEL.doing), count: sum("doing") },
    { key: "all", label: t(TAB_LABEL.all) },
  ];
  const todo = Object.values(counts.byKind).reduce((n, c) => n + c.todo, 0);
  const listQuery = {
    q: q.q,
    tab: q.tab,
    filters: Object.fromEntries(Object.entries({ kind: q.kind, source: q.source, who: q.who }).filter(([, v]) => v)) as Record<string, string>,
  };

  return (
    <>
      <header className="flex flex-col gap-1 pb-4 sm:pb-6">
        <h1 className="text-2xl font-semibold">{t("Boîte de réception")}</h1>
        <p className="text-sm text-[var(--color-text-secondary)]" data-todo-count={todo}>
          {todo === 0 ? t("Tout est traité.") : counts.unanswered ? t.n(counts.unanswered, "{n} demande sans réponse, {todo} à traiter", "{n} demandes sans réponse, {todo} à traiter", { todo }) : t("{todo} à traiter", { todo })}
        </p>
      </header>

      {rows === null && <p className="alert alert-bad mb-3" role="alert">{t("Une partie de la boîte n'a pas pu être lue. Rechargez la page.")}</p>}

      <DataList
        path="/admin/requests"
        query={listQuery}
        tabs={tabs}
        searchLabel={t("Nom, téléphone ou numéro")}
        filters={<Chips q={q} counts={counts.byKind} t={t} />}
        empty={{ title: t(EMPTY[q.tab].title), description: t(EMPTY[q.tab].description) }}
      >
        {items.map((it) => <Row key={it.key} it={it} now={now} t={t} />)}
      </DataList>

      {(q.page > 1 || more) && (
        <nav className="flex gap-2 pt-4" aria-label={t("Pages")}>
          {q.page > 1 && <Link className="btn btn-quiet btn-small" href={inboxHref(q, { page: q.page - 1 })}>{t("Page précédente")}</Link>}
          {more && <Link className="btn btn-quiet btn-small" href={inboxHref(q, { page: q.page + 1 })}>{t("Page suivante")}</Link>}
        </nav>
      )}
      <TableKeys />
    </>
  );
}

/** source chips: Tout plus one per kind, with how many wait in the current tab */
function Chips({ q, counts, t }: { q: InboxQuery; counts: Record<InboxKind, { todo: number; doing: number }>; t: T }) {
  const n = (k: InboxKind) => (q.tab === "all" ? 0 : counts[k][q.tab]);
  const only = q.status ? t(STATUS[q.status as Status]) : q.source || q.who ? t("Filtre de demandes") : null;
  return (
    <>
      <nav aria-label={t("Origine")} className="contents" data-inbox-chips>
        <Link className={chipLook(!q.kind)} href={inboxHref(q, { kind: null, source: null, who: null })} aria-current={!q.kind ? "page" : undefined}>{t("Tout")}</Link>
        {(Object.keys(KINDS) as InboxKind[]).map((k) => (
          <Link key={k} className={chipLook(q.kind === k)} href={inboxHref(q, { kind: k, source: null, who: null })} aria-current={q.kind === k ? "page" : undefined} data-kind-chip={k}>
            {t(KINDS[k].label)}
            {n(k) > 0 && <span className="rounded-full bg-[var(--color-background-card)] px-2 text-xs leading-5 tabular-nums">{n(k)}</span>}
          </Link>
        ))}
      </nav>
      {only && (
        <p className="flex w-full items-center gap-2 text-sm text-[var(--color-text-secondary)]">
          {t("Seulement : {only}", { only })}
          <Link className="link inline-flex min-h-11 items-center" href={inboxHref({ ...q, status: null }, { source: null, who: null })}>{t("Retirer")}</Link>
        </p>
      )}
    </>
  );
}

const act = "flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--color-icon-secondary)] transition hover:bg-[var(--color-overlay-hover)] hover:text-[var(--color-icon-primary)] active:scale-95";
const pill = "rounded-full border border-[var(--color-border)] px-2 text-xs leading-5";
const tone = { bad: "border-[var(--color-error-muted)] bg-[var(--color-error-muted)] text-[var(--color-text-error)]", brass: "bg-[var(--color-background-muted)]" };

function Row({ it, now, t }: { it: InboxItem & { lead?: LeadExtra }; now: Date; t: T }) {
  const I = KINDS[it.kind].icon;
  const e164 = it.phone ? toE164(it.phone) : null;
  const unanswered = it.kind === "request" && it.status === "new" && !it.late;
  // the e2e scripts and Today's links find a request by its number
  const hook = it.kind === "request" ? { "data-request": it.ref! } : { "data-inbox-item": it.key };
  const body = (
    <>
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${it.late ? "bg-[var(--color-error-muted)] text-[var(--color-icon-error)]" : "bg-[var(--color-background-muted)] text-[var(--color-icon-secondary)]"}`}>
        <I aria-hidden="true" strokeWidth={1.75} size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          {(unanswered || it.late) && <span className="size-2 shrink-0 rounded-full bg-[var(--color-icon-error)]" role="img" aria-label={t("Sans réponse")} />}
          <span className="truncate font-semibold">{it.who}</span>
          <span className="sr-only">, {t(KINDS[it.kind].label)}</span>
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[var(--color-text-secondary)]">
          {it.ref && <span className="tabular-nums">{it.ref}</span>}
          {it.tags.map((tag) => (
            <span key={tag.label} className={`${pill} ${tag.tone ? tone[tag.tone] : ""}`} {...(tag.label === "Doublon possible" ? { "data-duplicate": "" } : {})}>{t(tag.label)}</span>
          ))}
          {e164 && <span className="max-sm:hidden">{formatPhone(e164)}</span>}
        </span>
        {it.summary && <span className="line-clamp-2 text-sm">{it.summary}</span>}
        {it.lead?.ai && <span className="text-sm text-[var(--color-text-secondary)]">{t("L'IA a vu : {ai}", { ai: it.lead.ai })}</span>}
      </span>
      <span className={`shrink-0 self-start pt-1 text-sm tabular-nums ${it.late ? "font-semibold text-[var(--color-text-error)]" : "text-[var(--color-text-secondary)]"}`} title={it.late ? t("Attend depuis plus de 24 h") : undefined}>
        {waited(it.at, now, t)}
      </span>
    </>
  );
  const main = "flex min-h-16 min-w-0 flex-1 items-start gap-3 rounded-xl px-3 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2";
  return (
    <div className="flex items-center gap-1 pe-2" data-inbox-row={it.kind} data-late={it.late || undefined}>
      {it.href ? (
        <Link href={it.href} className={`${main} dt-main transition-colors hover:bg-[var(--color-overlay-hover)]`} {...hook}>{body}</Link>
      ) : (
        <div className={main} {...hook}>{body}</div>
      )}
      {it.lead?.upload && (
        <a className={act} href={it.lead.upload} target="_blank" rel="noopener noreferrer" aria-label={t("Voir l'image de {who}", { who: it.who })}>
          <ImageIcon aria-hidden="true" strokeWidth={1.75} size={18} />
        </a>
      )}
      {e164 && (
        <>
          <a className={`${act} max-sm:hidden`} href={`tel:${e164}`} aria-label={t("Appeler {who}", { who: it.who })} data-quick="call">
            <Phone aria-hidden="true" strokeWidth={1.75} size={18} />
          </a>
          <a className={act} href={`https://wa.me/${waDigits(e164)}`} target="_blank" rel="noopener" aria-label={t("WhatsApp à {who}", { who: it.who })} data-quick="wa">
            <MessageCircle aria-hidden="true" strokeWidth={1.75} size={18} />
          </a>
        </>
      )}
      {it.lead && (
        <form action={markLead}>
          <input type="hidden" name="id" value={it.key.slice("lead:".length)} />
          <input type="hidden" name="handled" value={it.lead.handled ? "0" : "1"} />
          {/* writes data: an agent asks before pressing it */}
          <button className={act} aria-label={it.lead.handled ? t("Remettre {who} à traiter", { who: it.who }) : t("Marquer {who} traité", { who: it.who })}
 data-agent-confirm data-lead-done>
            {it.lead.handled ? <Undo2 aria-hidden="true" strokeWidth={1.75} size={18} /> : <CheckCheck aria-hidden="true" strokeWidth={1.75} size={18} />}
          </button>
        </form>
      )}
    </div>
  );
}
